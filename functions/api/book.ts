// POST /api/book
// Order of work: validate → verify Turnstile → reprice → insert row → send both emails
// → save Resend IDs → return { ok: true, ref }.
// The browser's total is never trusted; everything is repriced from submitted quantities.

import { validateBooking, type Booking } from "../../src/validate";
import { loadAvailability } from "../../src/menu-store";
import { estimate, PACKAGES, type Estimate } from "../../src/pricing";
import { clientConfirmation } from "../../emails/client-confirmation";
import { teamNotification } from "../../emails/team-notification";
import type { EmailContext } from "../../emails/shared";
import { signRef, addressList } from "../../src/sign";

interface Env {
  DB: D1Database;
  RESEND_API_KEY: string;
  TURNSTILE_SECRET_KEY: string;
  FROM_EMAIL: string;
  /** Comma separated: who gets the new booking + draft quote email. */
  TEAM_INBOX: string;
  /** Signs the private quote review links. */
  QUOTE_SIGNING_SECRET?: string;
  /** Optional: sender name for the team notification. Defaults to "CDM Bookings <same address as FROM_EMAIL>". */
  TEAM_FROM_EMAIL?: string;
  /** Local testing only: point these at a mock server. Leave unset in production. */
  TURNSTILE_VERIFY_URL?: string;
  RESEND_API_URL?: string;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

async function verifyTurnstile(env: Env, token: string, ip: string | null): Promise<boolean> {
  const secret = env.TURNSTILE_SECRET_KEY;
  if (!token || !secret) return false;
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  try {
    const res = await fetch(env.TURNSTILE_VERIFY_URL || "https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    if (!res.ok) return false;
    const out = (await res.json()) as { success?: boolean };
    return out.success === true;
  } catch (err) {
    console.error("Turnstile verify failed", err);
    return false;
  }
}

async function sendEmail(
  env: Env,
  msg: { from: string; to: string | string[]; cc?: string[]; reply_to: string; subject: string; html: string; text: string },
): Promise<string | null> {
  try {
    const res = await fetch(env.RESEND_API_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(msg),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id) {
      console.error("Resend send failed", res.status, body.message ?? body);
      return null;
    }
    return body.id;
  } catch (err) {
    console.error("Resend send error", err);
    return null;
  }
}

/** "catering@coffeedelmundo.com" from "CDM Catering <catering@coffeedelmundo.com>". */
function bareAddress(from: string): string {
  const m = from.match(/<([^>]+)>/);
  return (m ? m[1] : from).trim();
}

async function insertBooking(env: Env, b: Booking, est: Estimate, createdAt: string): Promise<{ id: number; ref: string }> {
  const temp = "pending-" + crypto.randomUUID();
  const result = await env.DB.prepare(
    `INSERT INTO bookings (
      ref, created_at, status, source_page, name, organization, org_type, email, phone,
      event_date, arrival_time, address, guests, event_type, package,
      origins, cold_brew_flavors, loaf_flavors,
      qty_c96, qty_c25, qty_bottles, qty_loaf, qty_packs,
      addon_hours, addon_favors, addon_loaf, menu_board, notes,
      subtotal, discount, delivery, total_estimate, budget, addon_cookies, cookie_flavors, charter_menu, origin_roasts, addon_oat, addon_almond, addon_coconut, zip, service_area, cc_emails, addon_water8, addon_water16
    ) VALUES (?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      temp, createdAt, b.sourcePage || null, b.name, b.organization || null, b.orgType, b.email, b.phone || null,
      b.eventDate, b.arrivalTime || null, b.address, b.guests, b.occasion || null, b.package,
      JSON.stringify(b.origins), JSON.stringify(b.coldBrewFlavors), JSON.stringify(b.loafFlavors),
      b.qty.c96, b.qty.c25, b.qty.bottles, b.qty.loaf, b.qty.packs,
      b.addons.hours, b.addons.favors, b.addons.loaf, b.menuBoard ? 1 : 0, b.notes || null,
      est.customQuote ? null : est.subtotalCents / 100,
      est.customQuote ? null : est.discountCents / 100,
      est.deliveryStored, est.totalLabel, b.budget || null, b.addons.cookies, JSON.stringify(b.cookieFlavors), b.charterMenu ? JSON.stringify(b.charterMenu) : null,
      Object.keys(b.originRoasts).length ? JSON.stringify(b.originRoasts) : null,
      b.addons.oat, b.addons.almond, b.addons.coconut,
      b.zip, b.serviceArea, b.ccEmails.length ? JSON.stringify(b.ccEmails) : null, b.addons.water8, b.addons.water16,
    )
    .run();
  const id = Number(result.meta.last_row_id);
  // Reference numbers follow the record id: CDM-1001, CDM-1002, ...
  const ref = `CDM-${1000 + id}`;
  await env.DB.prepare("UPDATE bookings SET ref = ? WHERE id = ?").bind(ref, id).run();
  return { id, ref };
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, errors: ["Request body must be JSON."] }, 400);
  }

  // 1. Validate
  const v = validateBooking(body, new Date(), await loadAvailability(env.DB));
  if (!v.ok) return json({ ok: false, errors: v.errors }, 400);
  const b = v.data;
  if (!b.sourcePage) b.sourcePage = request.headers.get("referer") ?? "";

  // 2. Turnstile
  const human = await verifyTurnstile(env, b.turnstileToken, request.headers.get("cf-connecting-ip"));
  if (!human) return json({ ok: false, errors: ["We could not verify the security check. Please try again."] }, 403);

  // 3. Reprice (never trust the browser total)
  const est = estimate({
    package: b.package, guests: b.guests, orgType: b.orgType, qty: b.qty, addons: b.addons, menuBoard: b.menuBoard,
  });

  // 4. Insert
  const createdAt = new Date().toISOString();
  let id: number, ref: string;
  try {
    ({ id, ref } = await insertBooking(env, b, est, createdAt));
  } catch (err) {
    console.error("D1 insert failed", err);
    return json({ ok: false, errors: ["We could not save your request."] }, 500);
  }

  // 5. Emails (a failure here never loses the booking)
  const reviewUrl = env.QUOTE_SIGNING_SECRET
    ? `${new URL(request.url).origin}/quote?ref=${encodeURIComponent(ref)}&t=${await signRef(ref, env.QUOTE_SIGNING_SECRET)}`
    : undefined;
  const ctx: EmailContext = { ref, id, createdAt, booking: b, est, reviewUrl };
  const from = env.FROM_EMAIL || "Fuel Your Mundo Catering <hello@fuelyourmundo.com>";
  const sender = bareAddress(from);
  const teamFrom = env.TEAM_FROM_EMAIL || `CDM Bookings <${sender}>`;
  const client = clientConfirmation(ctx);
  const team = teamNotification(ctx);

  const sendAll = async () => {
    const [clientId, teamId] = await Promise.all([
      sendEmail(env, { from, to: b.email, ...(b.ccEmails.length ? { cc: b.ccEmails } : {}), reply_to: sender, ...client }),
      sendEmail(env, { from: teamFrom, to: addressList(env.TEAM_INBOX, [sender]), reply_to: b.email, ...team }),
    ]);
    // 6. Save Resend IDs
    try {
      await env.DB.prepare("UPDATE bookings SET resend_client_id = ?, resend_team_id = ? WHERE id = ?")
        .bind(clientId, teamId, id).run();
    } catch (err) {
      console.error("D1 update of Resend IDs failed", err);
    }
    return { clientId, teamId };
  };

  // Mark the early lead (captured after step 1) as converted.
  try {
    await env.DB.prepare("UPDATE leads SET booking_ref = ?, updated_at = ? WHERE email = ?").bind(ref, createdAt, b.email).run();
  } catch (err) {
    console.error("Lead update failed", err);
  }

  const sent = await sendAll();
  if (!sent.clientId || !sent.teamId) console.error(`Booking ${ref} saved but an email failed`, sent);

  // 7. Done
  return json({ ok: true, ref, package: PACKAGES[b.package].name, emailed: Boolean(sent.clientId) });
};
