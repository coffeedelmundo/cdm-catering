// POST /admin/resend  (form or JSON: ref, optional "to" comma list)
// Resends the client confirmation and team notification for a booking.
// With "to", both emails go only to those addresses (handy for testing).
// With "to" and sampleQuote: true, only a sample of the approved-quote email is sent to them.

import { checkAdmin, isSameOriginPost, blockedPost } from "../../src/admin-auth";
import { resendBookingEmails, type MailEnv } from "../../src/notify";
import { addressList } from "../../src/sign";
import { sendViaResend } from "../../src/notify";
import { rowToBooking } from "../../src/rows";
import { estimate } from "../../src/pricing";
import { draftFromEstimate, type Quote } from "../../src/quote";
import { approvedQuote } from "../../emails/approved-quote";
import { orgTypeLabel } from "../../emails/shared";

interface Env extends MailEnv {
  DB: D1Database;
  ADMIN_PASSWORD: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const denied = checkAdmin(request, env.ADMIN_PASSWORD);
  if (denied) return denied;
  if (!isSameOriginPost(request)) return blockedPost("/admin");

  const isJson = (request.headers.get("content-type") ?? "").includes("application/json");
  let ref = "", to = "", sampleQuote = false;
  if (isJson) {
    const body = (await request.json().catch(() => ({}))) as { ref?: string; to?: string; sampleQuote?: boolean };
    ref = String(body.ref ?? ""); to = String(body.to ?? ""); sampleQuote = body.sampleQuote === true;
  } else {
    const form = await request.formData();
    ref = String(form.get("ref") ?? ""); to = String(form.get("to") ?? "");
  }

  const row = await env.DB.prepare("SELECT * FROM bookings WHERE ref = ?").bind(ref).first<Record<string, any>>();
  if (!row) {
    return isJson ? Response.json({ ok: false, error: "Booking not found" }, { status: 404 }) : Response.redirect(new URL("/admin?msg=" + encodeURIComponent("Booking not found."), request.url).toString(), 303);
  }

  const override = to ? addressList(to) : undefined;
  const onlyQuote = sampleQuote && Boolean(override);
  const sent = onlyQuote
    ? { client: { id: "skipped" as string | null, error: undefined as string | undefined }, team: { id: "skipped" as string | null, error: undefined as string | undefined } }
    : await resendBookingEmails(env, new URL(request.url).origin, row, override);
  if (!onlyQuote && (sent.client.id || sent.team.id)) {
    await env.DB.prepare("UPDATE bookings SET resend_client_id = COALESCE(?, resend_client_id), resend_team_id = COALESCE(?, resend_team_id) WHERE id = ?")
      .bind(sent.client.id, sent.team.id, row.id).run();
  }
  // Optional: a sample of the approved-quote email (to the override list only; nothing is marked approved).
  let quote: { id: string | null; error?: string } | undefined;
  if (onlyQuote && override) {
    const b = rowToBooking(row);
    let q: Quote;
    try { q = row.quote_json ? JSON.parse(row.quote_json) : draftFromEstimate(estimate({ package: b.package, guests: b.guests, orgType: b.orgType, qty: b.qty, addons: b.addons, menuBoard: b.menuBoard }), orgTypeLabel(b)); }
    catch { q = draftFromEstimate(estimate({ package: b.package, guests: b.guests, orgType: b.orgType, qty: b.qty, addons: b.addons, menuBoard: b.menuBoard }), orgTypeLabel(b)); }
    const mail = approvedQuote(ref, b, q, new Date().toISOString());
    const from = env.FROM_EMAIL || "Fuel Your Mundo Catering <hello@fuelyourmundo.com>";
    const sender = (from.match(/<([^>]+)>/)?.[1] ?? from).trim();
    quote = await sendViaResend(env, { from: `CDM Quotes <${sender}>`, to: override, reply_to: b.email, ...mail, subject: `[Sample] ${mail.subject}` });
  }

  const ok = Boolean(sent.client.id && sent.team.id && (!quote || quote.id));
  const message = ok
    ? `Emails for ${ref} sent${override ? ` to ${override.join(", ")}` : ""}.`
    : `Some emails for ${ref} failed: ${[sent.client.error, sent.team.error, quote?.error].filter(Boolean).join("; ")}`;

  if (isJson) return Response.json({ ok, message, client: sent.client, team: sent.team, quote }, { status: ok ? 200 : 502 });
  return Response.redirect(new URL("/admin?msg=" + encodeURIComponent(message), request.url).toString(), 303);
};
