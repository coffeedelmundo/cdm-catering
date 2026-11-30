// POST /admin/resend  (form or JSON: ref, optional "to" comma list)
// Resends the client confirmation and team notification for a booking.
// With "to", both emails go only to those addresses (handy for testing).

import { checkAdmin } from "../../src/admin-auth";
import { resendBookingEmails, type MailEnv } from "../../src/notify";
import { addressList } from "../../src/sign";

interface Env extends MailEnv {
  DB: D1Database;
  ADMIN_PASSWORD: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const denied = checkAdmin(request, env.ADMIN_PASSWORD);
  if (denied) return denied;

  const isJson = (request.headers.get("content-type") ?? "").includes("application/json");
  let ref = "", to = "";
  if (isJson) {
    const body = (await request.json().catch(() => ({}))) as { ref?: string; to?: string };
    ref = String(body.ref ?? ""); to = String(body.to ?? "");
  } else {
    const form = await request.formData();
    ref = String(form.get("ref") ?? ""); to = String(form.get("to") ?? "");
  }

  const row = await env.DB.prepare("SELECT * FROM bookings WHERE ref = ?").bind(ref).first<Record<string, any>>();
  if (!row) {
    return isJson ? Response.json({ ok: false, error: "Booking not found" }, { status: 404 }) : Response.redirect(new URL("/admin?msg=" + encodeURIComponent("Booking not found."), request.url).toString(), 303);
  }

  const override = to ? addressList(to) : undefined;
  const sent = await resendBookingEmails(env, new URL(request.url).origin, row, override);
  if (sent.client.id || sent.team.id) {
    await env.DB.prepare("UPDATE bookings SET resend_client_id = COALESCE(?, resend_client_id), resend_team_id = COALESCE(?, resend_team_id) WHERE id = ?")
      .bind(sent.client.id, sent.team.id, row.id).run();
  }
  const ok = Boolean(sent.client.id && sent.team.id);
  const message = ok
    ? `Emails for ${ref} sent${override ? ` to ${override.join(", ")}` : ""}.`
    : `Some emails for ${ref} failed: ${[sent.client.error, sent.team.error].filter(Boolean).join("; ")}`;

  if (isJson) return Response.json({ ok, message, client: sent.client, team: sent.team }, { status: ok ? 200 : 502 });
  return Response.redirect(new URL("/admin?msg=" + encodeURIComponent(message), request.url).toString(), 303);
};
