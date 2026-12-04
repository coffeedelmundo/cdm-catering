// Email intake worker for hello@fuelyourmundo.com (Cloudflare Email Routing → this Worker).
//
// Every message is forwarded on to the real mailbox (FORWARD_TO) so nothing is lost.
// When an approved sender (INTAKE_SENDERS, Jon) emails or forwards a request AND their note asks
// for a quote, Claude fills out the booking survey from the email. The booking goes through the
// survey's own validation and pricing, is saved to D1 like any survey booking, and the sender gets
// a "Draft quote ready" email with the private review and approve link. The client is not emailed.

import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import PostalMime from "postal-mime";
import {
  IntakeSchema, buildDraft, dmarcPassed, senderAllowed, intakeSystemPrompt, intakeUserMessage, type Intake,
} from "../../src/intake";
import { insertBooking } from "../../src/booking-store";
import { loadAvailability } from "../../src/menu-store";
import { addressList } from "../../src/sign";
import { sendViaResend, reviewLink } from "../../src/notify";
import { intakeDraftReady, intakeFailed } from "../../emails/intake-reply";
import type { EmailContext } from "../../emails/shared";

interface Env {
  DB: D1Database;
  ANTHROPIC_API_KEY: string;
  RESEND_API_KEY: string;
  QUOTE_SIGNING_SECRET: string;
  /** Sends the reply, e.g. "Fuel Your Mundo Catering <hello@fuelyourmundo.com>". */
  FROM_EMAIL: string;
  /** Comma separated senders allowed to request quotes by email. */
  INTAKE_SENDERS: string;
  /** Comma separated verified Email Routing destinations that receive every message. Empty: no forward. */
  FORWARD_TO?: string;
  /** Site that serves /quote, e.g. https://fuelyourmundo.com */
  SITE_ORIGIN?: string;
  TEAM_INBOX: string;
  RESEND_API_URL?: string;
}

const MODEL = "claude-opus-5-5";
const MAX_BODY_CHARS = 100_000;

function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function extract(env: Env, meta: { from: string; date: string; subject: string }, body: string): Promise<{ ok: true; data: Intake } | { ok: false; reason: string }> {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  try {
    const res = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { format: betaZodOutputFormat(IntakeSchema) },
      system: intakeSystemPrompt(),
      messages: [{ role: "user", content: intakeUserMessage(meta, body) }],
    });
    if (res.stop_reason === "refusal") return { ok: false, reason: "The email could not be processed automatically." };
    if (res.stop_reason === "max_tokens" || !res.parsed_output) return { ok: false, reason: "I could not read the booking details from this email." };
    return { ok: true, data: res.parsed_output };
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) console.error("Claude rate limited", err.message);
    else if (err instanceof Anthropic.APIError) console.error(`Claude API error ${err.status}`, err.message);
    else console.error("Claude call failed", err);
    return { ok: false, reason: "The quote assistant is unavailable right now, so no booking was created." };
  }
}

async function handle(raw: ArrayBuffer, env: Env): Promise<void> {
  const email = await PostalMime.parse(raw);
  const sender = email.from?.address?.toLowerCase() ?? "";
  const ownAddress = (env.FROM_EMAIL.match(/<([^>]+)>/)?.[1] ?? env.FROM_EMAIL).trim().toLowerCase();
  const autoSubmitted = email.headers.find((h) => h.key === "auto-submitted")?.value.toLowerCase() ?? "no";

  // Only act on a real person on the allowlist whose mail passed DMARC at Cloudflare.
  if (sender === ownAddress || autoSubmitted !== "no") return;
  if (!senderAllowed(sender, addressList(env.INTAKE_SENDERS))) return;
  if (!dmarcPassed(email.headers)) {
    console.warn(`Intake: ${sender} did not pass DMARC; ignored`);
    return;
  }

  const messageId = (email.messageId ?? "").slice(0, 300) || `no-id-${crypto.randomUUID()}`;
  const seen = await env.DB.prepare("SELECT ref FROM bookings WHERE intake_message_id = ?").bind(messageId).first<{ ref: string }>();
  if (seen) return; // Already handled (Email Routing can retry delivery).

  const subject = email.subject ?? "(no subject)";
  const from = env.FROM_EMAIL;
  const replyFail = async (reason: string, details: string[] = []) => {
    const m = intakeFailed(subject, reason, details);
    await sendViaResend(env, { from, to: sender, reply_to: ownAddress, ...m });
  };

  const body = (email.text?.trim() || htmlToText(email.html ?? "")).trim();
  if (!body) return;
  if (body.length > MAX_BODY_CHARS) {
    await replyFail("This email is too long for me to read in one go.", [`It has ${body.length.toLocaleString()} characters; the limit is ${MAX_BODY_CHARS.toLocaleString()}. Forward just the client's request.`]);
    return;
  }

  const got = await extract(env, { from: sender, date: email.date ?? new Date().toISOString(), subject }, body);
  if (!got.ok) { await replyFail(got.reason); return; }
  const x = got.data;
  if (!x.instructed) return; // An FYI or other mail: it was forwarded to the mailbox, nothing else to do.

  const now = new Date();
  const draft = buildDraft(x, { sender, messageId }, now, await loadAvailability(env.DB));
  if (!draft.ok) {
    await replyFail("I could not fill out the booking survey because some required details are missing or invalid:", draft.errors);
    return;
  }

  const createdAt = now.toISOString();
  const { id, ref } = await insertBooking(env.DB, draft.booking, draft.est, createdAt);
  await env.DB.prepare("UPDATE bookings SET intake_message_id = ?, intake_from = ? WHERE id = ?").bind(messageId, sender, id).run();

  const origin = env.SITE_ORIGIN || "https://fuelyourmundo.com";
  const ctx: EmailContext = { ref, id, createdAt, booking: draft.booking, est: draft.est, reviewUrl: await reviewLink(env, origin, ref) };
  const attachments = email.attachments.filter((a) => a.disposition !== "inline").map((a) => a.filename || a.mimeType);
  const m = intakeDraftReady(ctx, { asked: x.instructionSummary, assumptions: x.assumptions, filled: draft.filled, attachments });
  const sent = await sendViaResend(env, { from, to: sender, reply_to: draft.booking.email, ...m });
  if (sent.id) await env.DB.prepare("UPDATE bookings SET resend_team_id = ? WHERE id = ?").bind(sent.id, id).run();
  else console.error(`Intake: booking ${ref} saved but the reply failed`, sent.error);
}

export default {
  async email(message: ForwardableEmailMessage, env: Env): Promise<void> {
    // The raw stream can be read once, so keep a copy before forwarding.
    const raw = await new Response(message.raw).arrayBuffer();
    // 1. Never lose mail: pass every message on to the real inbox first.
    for (const to of addressList(env.FORWARD_TO)) {
      try { await message.forward(to); } catch (err) { console.error(`Forward to ${to} failed`, err); }
    }
    // 2. Then look for a quote request.
    try {
      await handle(raw, env);
    } catch (err) {
      console.error("Intake failed", err);
    }
  },
} satisfies ExportedHandler<Env>;
