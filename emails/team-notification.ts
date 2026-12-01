// Team notification email: full booking details for the catering team.

import {
  C, FONT, MONO, esc, dayMonD, longDate, time12, packageName, orgTypeLabel, menuRows, budgetLabel,
  estimateRows, totalText, kvTable, kvText, sectionHeading, button, shell, wordmark, type EmailContext,
} from "./shared";
import { todayPacific } from "../src/validate";
import { charterExtras } from "../src/catalog";
import { serviceAreaFlag } from "../src/service-area";

export function teamSubject(ctx: EmailContext): string {
  const b = ctx.booking;
  return `New booking ${ctx.ref}: ${packageName(b)}, ${b.guests} guests, ${dayMonD(b.eventDate)} (draft quote ready)`;
}

export function leadDays(eventDate: string, now: Date): number {
  const today = Date.parse(todayPacific(now) + "T00:00:00Z");
  return Math.round((Date.parse(eventDate + "T00:00:00Z") - today) / 86400000);
}

function pacificTime(iso: string): string {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short",
  }) + " PT";
}

function telHref(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, "");
  return "tel:" + digits;
}

export function teamNotification(ctx: EmailContext): { subject: string; html: string; text: string } {
  const b = ctx.booking;
  const subject = teamSubject(ctx);
  const lead = leadDays(b.eventDate, new Date(ctx.createdAt));
  const org = orgTypeLabel(b);

  const passenger: [string, string][] = [
    ["Name", b.name],
    ["Organization", b.organization || "Not provided"],
    ["Booking for", org],
    ["Email", b.email],
    ...(b.ccEmails?.length ? [["CC on emails", b.ccEmails.join(", ")] as [string, string]] : []),
    ["Phone", b.phone || "Not provided"],
  ];
  const itinerary: [string, string][] = [
    ["Event date", longDate(b.eventDate)],
    ["Arrival", time12(b.arrivalTime)],
    ["Guests", String(b.guests)],
    ["Budget", budgetLabel(b)],
    ["Address", b.zip ? `${b.address} ${b.zip}` : b.address],
    ["Occasion", b.occasion || "Not specified"],
  ];
  const menu = menuRows(b);
  const est = estimateRows(ctx.est, org);
  const total = totalText(ctx.est);
  const footer: [string, string][] = [
    ["D1 record id", String(ctx.id)],
    ["Submitted", pacificTime(ctx.createdAt)],
    ["Source page", b.sourcePage || "Unknown"],
  ];

  const pill = (text: string, color: string, bg: string) =>
    `<span style="display:inline-block;margin:0 6px 6px 0;padding:4px 10px;border:1.5px solid ${color};border-radius:3px;background:${bg};font-family:${MONO};font-size:12px;color:${color};">${esc(text)}</span>`;
  const flags = [
    serviceAreaFlag(b.serviceArea) ? pill(serviceAreaFlag(b.serviceArea), C.red, "rgba(192,57,43,0.08)") : "",
    ctx.est.discountApplies ? pill(`Discount claimed: verify ${org.toLowerCase()}`, C.red, "rgba(192,57,43,0.08)") : "",
    pill(`Lead time: ${lead} ${lead === 1 ? "day" : "days"}`, lead < 2 ? C.red : C.black, C.surface),
    charterExtras(b.charterMenu) ? pill(`Extra menu options: ${charterExtras(b.charterMenu)}`, C.red, "rgba(192,57,43,0.08)") : "",
    pill("Status: new", C.jade, C.surface),
  ].join("");

  const replyHref = `mailto:${b.email}?${b.ccEmails?.length ? `cc=${encodeURIComponent(b.ccEmails.join(","))}&` : ""}subject=${encodeURIComponent(`Your CDM boarding pass (${ctx.ref})`)}`;

  const html = shell(`${b.name}, ${b.guests} guests, ${dayMonD(b.eventDate)}`, `
<tr><td style="background:${C.black};padding:24px 32px;">
${wordmark()}
<p style="margin:20px 0 6px;font-family:${MONO};font-size:12px;letter-spacing:3px;color:${C.gold};">NEW BOOKING · ${esc(ctx.ref)}</p>
<h1 style="margin:0;font-family:${FONT};font-size:24px;line-height:1.25;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${C.white};">${esc(packageName(b))}, ${b.guests} guests, ${esc(dayMonD(b.eventDate))}</h1>
</td></tr>
<tr><td style="padding:20px 32px 0;">${flags}</td></tr>
${ctx.reviewUrl ? `<tr><td style="padding:12px 32px 4px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:2px solid ${C.gold};border-radius:8px;"><tr><td style="padding:16px 18px;">
<p style="margin:0 0 6px;font-family:${MONO};font-size:12px;letter-spacing:2px;color:${C.jade};">DRAFT QUOTE READY</p>
<p style="margin:0 0 12px;font-family:${FONT};font-size:14px;line-height:1.5;color:${C.black};">Check the draft below. Adjust anything you need, then approve it to send the final quote to finance.</p>
${button(ctx.reviewUrl, "Review and approve quote", "gold")}
</td></tr></table>
</td></tr>` : ""}
<tr><td style="padding:8px 32px 0;">
${button(replyHref, "Reply to client", "black")}
${b.phone ? button(telHref(b.phone), "Call client", "outline") : ""}
</td></tr>
<tr><td style="padding:0 32px;">
${sectionHeading("Passenger")}${kvTable(passenger)}
${sectionHeading("Itinerary")}${kvTable(itinerary)}
${sectionHeading("Flight and menu")}${kvTable(menu)}
${sectionHeading("Notes from client")}
<div style="padding:12px 14px;background:${C.alt};border-radius:4px;font-family:${FONT};font-size:14px;line-height:1.5;color:${C.black};white-space:pre-wrap;">${b.notes ? esc(b.notes) : "<em>No notes.</em>"}</div>
${sectionHeading("Draft quote")}${kvTable(est)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding:12px 0;font-family:${FONT};font-size:16px;font-weight:700;text-transform:uppercase;">Estimated total</td>
<td align="right" style="padding:12px 0;font-family:${MONO};font-size:20px;font-weight:700;color:${C.jade};">${esc(total)}</td>
</tr></table>
</td></tr>
<tr><td style="padding:12px 32px 28px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.alt};border-radius:4px;"><tr><td style="padding:12px 16px;">
${kvTable(footer)}
</td></tr></table>
</td></tr>`);

  const text = [
    `NEW BOOKING ${ctx.ref}`,
    `${packageName(b)}, ${b.guests} guests, ${dayMonD(b.eventDate)}`,
    ``,
    serviceAreaFlag(b.serviceArea) ? `FLAG: ${serviceAreaFlag(b.serviceArea)}` : ``,
    ctx.est.discountApplies ? `FLAG: Discount claimed: verify ${org.toLowerCase()}` : ``,
    `Lead time: ${lead} days | Status: new`,
    `Reply to client: ${b.email}${b.phone ? ` | Call client: ${b.phone}` : ""}`,
    ``,
    `PASSENGER`, kvText(passenger), ``,
    `ITINERARY`, kvText(itinerary), ``,
    `FLIGHT AND MENU`, kvText(menu), ``,
    `NOTES FROM CLIENT`, b.notes || "No notes.", ``,
    `DRAFT QUOTE`, kvText(est), `Estimated total: ${total}`, ctx.reviewUrl ? `Review and approve: ${ctx.reviewUrl}` : ``, ``,
    kvText(footer),
  ].filter((l, i, a) => !(l === "" && a[i - 1] === "")).join("\n");

  return { subject, html, text };
}
