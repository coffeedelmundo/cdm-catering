// Replies to the team member who emailed hello@fuelyourmundo.com asking for a quote.
// "Draft ready": the booking was created from their email; review and approve the quote.
// "Could not create": what was missing, so they can reply with it or book on the site.

import {
  C, FONT, MONO, esc, dayMonD, longDate, time12, packageName, orgTypeLabel, menuRows,
  estimateRows, totalText, kvTable, kvText, sectionHeading, button, shell, wordmark, type EmailContext,
} from "./shared";
import { HOTLINE } from "../src/catalog";

function bullets(items: string[]): string {
  return `<ul style="margin:0 0 8px;padding-left:20px;font-family:${FONT};font-size:14px;line-height:1.6;color:${C.black};">${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
}

export function intakeDraftReady(ctx: EmailContext, notes: { asked: string; assumptions: string[]; filled: string[]; attachments: string[] }) {
  const b = ctx.booking;
  const subject = `Draft quote ready ${ctx.ref}: ${packageName(b)}, ${b.guests} guests, ${dayMonD(b.eventDate)}`;
  const client: [string, string][] = [
    ["Client", b.organization ? `${b.name}, ${b.organization}` : b.name],
    ["Email", b.email],
    ...(b.ccEmails.length ? [["CC on emails", b.ccEmails.join(", ")] as [string, string]] : []),
    ["Phone", b.phone || "Not in the email"],
    ["Booking for", orgTypeLabel(b)],
    ["Event", `${longDate(b.eventDate)}, ${time12(b.arrivalTime)}`],
    ["Guests", String(b.guests)],
    ["Address", b.zip ? `${b.address} ${b.zip}` : b.address],
  ];
  const checks = [...notes.assumptions, ...notes.filled];
  const est = estimateRows(ctx.est, orgTypeLabel(b));
  const total = totalText(ctx.est);

  const html = shell(`Draft quote ${ctx.ref} is ready to review.`, `
<tr><td style="background:${C.black};padding:24px 32px;">
${wordmark()}
<p style="margin:20px 0 6px;font-family:${MONO};font-size:12px;letter-spacing:3px;color:${C.gold};">DRAFT QUOTE READY · ${esc(ctx.ref)}</p>
<h1 style="margin:0;font-family:${FONT};font-size:24px;line-height:1.25;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${C.white};">${esc(packageName(b))}, ${b.guests} guests, ${esc(dayMonD(b.eventDate))}</h1>
</td></tr>
<tr><td style="padding:24px 32px 4px;">
<p style="margin:0 0 12px;font-family:${FONT};font-size:15px;line-height:1.6;color:${C.black};">I filled out the booking survey from your email and saved it as <strong>${esc(ctx.ref)}</strong>. The client has <strong>not</strong> been emailed. Review the draft, fix anything I got wrong, then approve it to send the quote to finance.</p>
<p style="margin:0 0 12px;font-family:${FONT};font-size:13px;line-height:1.5;color:${C.muted};">You asked: ${esc(notes.asked)}</p>
${ctx.reviewUrl ? button(ctx.reviewUrl, "Review and approve quote", "gold") : ""}
</td></tr>
<tr><td style="padding:0 32px;">
${checks.length ? `${sectionHeading("Please check")}${bullets(checks)}` : ""}
${notes.attachments.length ? `${sectionHeading("Attachments not read")}${bullets(notes.attachments)}` : ""}
${sectionHeading("Client and event")}${kvTable(client)}
${sectionHeading("Flight and menu")}${kvTable(menuRows(b))}
${b.notes ? `${sectionHeading("Client requests")}<div style="padding:12px 14px;background:${C.alt};border-radius:4px;font-family:${FONT};font-size:14px;line-height:1.5;white-space:pre-wrap;">${esc(b.notes)}</div>` : ""}
${sectionHeading("Draft quote")}${kvTable(est)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding:12px 0 24px;font-family:${FONT};font-size:16px;font-weight:700;text-transform:uppercase;">Estimated total</td>
<td align="right" style="padding:12px 0 24px;font-family:${MONO};font-size:20px;font-weight:700;color:${C.jade};">${esc(total)}</td>
</tr></table>
<p style="margin:0 0 24px;font-family:${FONT};font-size:12px;line-height:1.5;color:${C.muted};">To send the client their confirmation email, use Resend emails on /admin. Replying to this email goes to the client.</p>
</td></tr>`);

  const text = [
    `DRAFT QUOTE READY ${ctx.ref}`,
    `${packageName(b)}, ${b.guests} guests, ${dayMonD(b.eventDate)}`,
    ``,
    `I filled out the booking survey from your email and saved it as ${ctx.ref}. The client has NOT been emailed.`,
    `You asked: ${notes.asked}`,
    ctx.reviewUrl ? `Review and approve: ${ctx.reviewUrl}` : ``,
    ``,
    checks.length ? `PLEASE CHECK\n${checks.map((c) => `- ${c}`).join("\n")}\n` : ``,
    notes.attachments.length ? `ATTACHMENTS NOT READ\n${notes.attachments.map((c) => `- ${c}`).join("\n")}\n` : ``,
    `CLIENT AND EVENT`, kvText(client), ``,
    `FLIGHT AND MENU`, kvText(menuRows(b)), ``,
    b.notes ? `CLIENT REQUESTS\n${b.notes}\n` : ``,
    `DRAFT QUOTE`, kvText(est), `Estimated total: ${total}`,
  ].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");
  return { subject, html, text };
}

export function intakeFailed(originalSubject: string, reason: string, details: string[]) {
  const subject = `Could not create a quote: ${originalSubject}`.slice(0, 200);
  const html = shell("I could not create a booking from your email.", `
<tr><td style="background:${C.black};padding:24px 32px;">
${wordmark()}
<p style="margin:20px 0 6px;font-family:${MONO};font-size:12px;letter-spacing:3px;color:${C.gold};">NO BOOKING CREATED</p>
<h1 style="margin:0;font-family:${FONT};font-size:24px;line-height:1.25;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${C.white};">I need a little more</h1>
</td></tr>
<tr><td style="padding:24px 32px 24px;">
<p style="margin:0 0 12px;font-family:${FONT};font-size:15px;line-height:1.6;color:${C.black};">${esc(reason)}</p>
${details.length ? bullets(details) : ""}
<p style="margin:12px 0 0;font-family:${FONT};font-size:14px;line-height:1.6;color:${C.black};">Forward the email again with the missing details in your note, or book it on fuelyourmundo.com. Questions: ${esc(HOTLINE)}.</p>
</td></tr>`);
  const text = [`NO BOOKING CREATED`, ``, reason, ...details.map((d) => `- ${d}`), ``,
    `Forward the email again with the missing details in your note, or book it on fuelyourmundo.com.`].join("\n");
  return { subject, html, text };
}
