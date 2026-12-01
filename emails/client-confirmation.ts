// Client confirmation email: "Request received", sent when the survey is submitted.

import {
  C, FONT, MONO, esc, dayMonD, longDate, time12, packageName, destinationsText, orgTypeLabel,
  estimateRows, totalText, kvTable, kvText, sectionHeading, button, shell, wordmark,
  FINE_PRINT, HOTLINE, type EmailContext,
} from "./shared";
import { HOTLINE_TEL } from "../src/catalog";

export function clientSubject(ctx: EmailContext): string {
  return `Request received: ${packageName(ctx.booking)}, ${dayMonD(ctx.booking.eventDate)} (${ctx.ref})`;
}

function passRows(ctx: EmailContext): [string, string][] {
  const b = ctx.booking;
  return [
    ["Flight", packageName(b)],
    ["Reference", ctx.ref],
    ["Date", longDate(b.eventDate)],
    ["Arrival", time12(b.arrivalTime)],
    ["Guests", String(b.guests)],
    ["Destinations", destinationsText(b)],
    ["Passenger", b.organization ? `${b.name}, ${b.organization}` : b.name],
    ...(b.ccEmails?.length ? [["Copies to", b.ccEmails.join(", ")] as [string, string]] : []),
    ["Address", b.zip ? `${b.address} ${b.zip}` : b.address],
  ];
}

export function clientConfirmation(ctx: EmailContext): { subject: string; html: string; text: string } {
  const b = ctx.booking;
  const first = b.name.split(/\s+/)[0] || b.name;
  const est = estimateRows(ctx.est, orgTypeLabel(b));
  const total = totalText(ctx.est);
  const subject = clientSubject(ctx);

  const steps = [
    ["We reach out", "A member of our team reviews your request, confirms availability for your date, and contacts you soon."],
    ["Your invoice", "Once the details are set, our team sends your final quote and invoice."],
    ["Takeoff", "Our flight attendants arrive and serve your passengers."],
  ];

  const html = shell(`Your request is complete. Reference ${ctx.ref}.`, `
<tr><td style="background:${C.black};padding:28px 32px;">
${wordmark()}
<p style="margin:24px 0 6px;font-family:${MONO};font-size:12px;letter-spacing:3px;color:${C.gold};">REQUEST RECEIVED</p>
<h1 style="margin:0;font-family:${FONT};font-size:28px;line-height:1.2;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${C.white};">Your request is complete, ${esc(first)}</h1>
</td></tr>
<tr><td style="padding:28px 32px 8px;">
<p style="margin:0 0 12px;font-family:${FONT};font-size:15px;line-height:1.6;color:${C.black};">Thank you for choosing Coffee Del Mundo. We received your catering request and there is nothing else you need to do right now. <strong>A member of our team will reach out soon</strong> to confirm the details and send your invoice. Your booking is confirmed once you receive it.</p>
</td></tr>
<tr><td style="padding:8px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1.5px dashed ${C.jadeBorder};border-radius:8px;">
<tr><td style="padding:16px 20px;">
<p style="margin:0 0 8px;font-family:${MONO};font-size:12px;letter-spacing:2px;color:${C.jade};">BOARDING PASS · ${esc(ctx.ref)}</p>
${kvTable(passRows(ctx))}
</td></tr></table>
</td></tr>
<tr><td style="padding:0 32px;">
${sectionHeading("Your estimate")}
${kvTable(est)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding:12px 0;font-family:${FONT};font-size:16px;font-weight:700;text-transform:uppercase;letter-spacing:1px;">Estimated total</td>
<td align="right" style="padding:12px 0;font-family:${MONO};font-size:20px;font-weight:700;color:${C.jade};">${esc(total)}</td>
</tr></table>
<p style="margin:0;font-family:${FONT};font-size:12px;line-height:1.5;color:${C.muted};">${esc(FINE_PRINT)}</p>
</td></tr>
<tr><td style="padding:0 32px;">
${sectionHeading("What happens next")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
${steps.map(([t, d], i) => `<tr>
<td style="width:36px;vertical-align:top;padding:6px 0;font-family:${MONO};font-size:18px;font-weight:700;color:${C.jade};">0${i + 1}</td>
<td style="padding:6px 0;font-family:${FONT};font-size:14px;line-height:1.5;color:${C.black};"><strong>${esc(t)}.</strong> ${esc(d)}</td>
</tr>`).join("")}
</table>
</td></tr>
<tr><td style="padding:16px 32px 28px;">
<p style="margin:16px 0 12px;font-family:${FONT};font-size:14px;line-height:1.6;color:${C.black};">Need to change something? Reply to this email or call ${esc(HOTLINE)} and mention reference <strong>${esc(ctx.ref)}</strong>.</p>
${button(`tel:${HOTLINE_TEL}`, `Call ${HOTLINE}`, "gold")}
</td></tr>
<tr><td style="background:${C.black};padding:20px 32px;">
<p style="margin:0 0 6px;font-family:${FONT};font-size:13px;font-weight:700;letter-spacing:2px;color:${C.white};">COFFEE DEL MUNDO</p>
<p style="margin:0 0 6px;font-family:${FONT};font-size:12px;line-height:1.5;color:${C.white};">Black &amp; Latino owned award winning coffee experience. 100% plant-based menu.<br>Roasted and brewed in South Central Los Angeles.</p>
<p style="margin:0;font-family:${FONT};font-size:11px;line-height:1.5;color:#bbbbbb;">${esc(FINE_PRINT)} 48-hour minimum notice. 7-day notice for orders exceeding current inventory.</p>
</td></tr>`);

  const text = [
    `REQUEST RECEIVED`,
    `Your request is complete, ${first}`,
    ``,
    `Thank you for choosing Coffee Del Mundo. We received your catering request and there is nothing else you need to do right now. A member of our team will reach out soon to confirm the details and send your invoice. Your booking is confirmed once you receive it.`,
    ``,
    `BOARDING PASS (${ctx.ref})`,
    kvText(passRows(ctx)),
    ``,
    `YOUR ESTIMATE`,
    kvText(est),
    `Estimated total: ${total}`,
    FINE_PRINT,
    ``,
    `WHAT HAPPENS NEXT`,
    ...steps.map(([t, d], i) => `${i + 1}. ${t}. ${d}`),
    ``,
    `Need to change something? Reply to this email or call ${HOTLINE} and mention reference ${ctx.ref}.`,
    ``,
    `Coffee Del Mundo`,
    `Black & Latino owned award winning coffee experience. 100% plant-based menu.`,
    `Roasted and brewed in South Central Los Angeles.`,
  ].join("\n");

  return { subject, html, text };
}
