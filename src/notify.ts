// Rebuild and send the booking emails for a saved booking (used by the admin "Resend emails" action).

import { estimate } from "./pricing";
import { rowToBooking } from "./rows";
import { signRef, addressList } from "./sign";
import { clientConfirmation } from "../emails/client-confirmation";
import { teamNotification } from "../emails/team-notification";
import type { EmailContext } from "../emails/shared";

export interface MailEnv {
  RESEND_API_KEY: string;
  FROM_EMAIL: string;
  TEAM_INBOX: string;
  QUOTE_SIGNING_SECRET?: string;
  RESEND_API_URL?: string;
}

export async function sendViaResend(
  env: MailEnv,
  msg: { from: string; to: string | string[]; cc?: string[]; reply_to: string; subject: string; html: string; text: string },
): Promise<{ id: string | null; error?: string }> {
  try {
    const res = await fetch(env.RESEND_API_URL || "https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(msg),
    });
    const body = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok || !body.id) return { id: null, error: body.message ?? `HTTP ${res.status}` };
    return { id: body.id };
  } catch (err) {
    return { id: null, error: String(err) };
  }
}

export async function reviewLink(env: MailEnv, origin: string, ref: string): Promise<string | undefined> {
  if (!env.QUOTE_SIGNING_SECRET) return undefined;
  return `${origin}/quote?ref=${encodeURIComponent(ref)}&t=${await signRef(ref, env.QUOTE_SIGNING_SECRET)}`;
}

/**
 * Send the client confirmation and the team notification for a saved booking row.
 * `overrideTo` sends both emails to these addresses instead of the client and the team inbox.
 */
export async function resendBookingEmails(env: MailEnv, origin: string, row: Record<string, any>, overrideTo?: string[]) {
  const b = rowToBooking(row);
  const est = estimate({ package: b.package, guests: b.guests, orgType: b.orgType, qty: b.qty, addons: b.addons, menuBoard: b.menuBoard });
  const ctx: EmailContext = { ref: row.ref, id: row.id, createdAt: row.created_at, booking: b, est, reviewUrl: await reviewLink(env, origin, row.ref) };
  const from = env.FROM_EMAIL || "Fuel Your Mundo Catering <hello@fuelyourmundo.com>";
  const sender = (from.match(/<([^>]+)>/)?.[1] ?? from).trim();
  const client = clientConfirmation(ctx);
  const team = teamNotification(ctx);
  const [c, t] = await Promise.all([
    sendViaResend(env, { from, to: overrideTo ?? b.email, ...(!overrideTo && b.ccEmails?.length ? { cc: b.ccEmails } : {}), reply_to: sender, ...client }),
    sendViaResend(env, { from: `CDM Bookings <${sender}>`, to: overrideTo ?? addressList(env.TEAM_INBOX, [sender]), reply_to: b.email, ...team }),
  ]);
  return { client: c, team: t };
}
