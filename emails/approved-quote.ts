// Approved quote: sent to the people who create the invoice (QUOTE_APPROVAL_TO).

import {
  C, FONT, MONO, esc, longDate, time12, packageName, orgTypeLabel, menuRows,
  kvTable, kvText, sectionHeading, shell, wordmark,
} from "./shared";
import type { Booking } from "../src/validate";
import { money } from "../src/pricing";
import { quoteTotals, type Quote } from "../src/quote";

export function approvedQuote(ref: string, b: Booking, q: Quote, approvedAt: string): { subject: string; html: string; text: string } {
  const t = quoteTotals(q);
  const subject = `Approved quote ${ref}: ${b.organization || b.name}, ${money(t.totalCents)}, please invoice`;
  const approvedPT = new Date(approvedAt).toLocaleString("en-US", { timeZone: "America/Los_Angeles", dateStyle: "medium", timeStyle: "short" }) + " PT";

  const billTo: [string, string][] = [
    ["Name", b.name],
    ["Organization", b.organization || "Not provided"],
    ["Email", b.email],
    ...(b.ccEmails?.length ? [["CC on invoice", b.ccEmails.join(", ")] as [string, string]] : []),
    ["Phone", b.phone || "Not provided"],
    ["Booking for", orgTypeLabel(b)],
  ];
  const event: [string, string][] = [
    ["Date", longDate(b.eventDate)],
    ["Arrival", time12(b.arrivalTime)],
    ["Guests", String(b.guests)],
    ["Address", b.zip ? `${b.address} ${b.zip}` : b.address],
    ["Occasion", b.occasion || "Not specified"],
  ];
  const menu = menuRows(b);

  const lineRows = q.lines.map((l) => `<tr>
<td style="padding:8px 0;font-family:${FONT};font-size:14px;border-bottom:1px solid ${C.alt};">${esc(l.label)}</td>
<td align="right" style="padding:8px 8px;font-family:${MONO};font-size:13px;border-bottom:1px solid ${C.alt};">${l.qty}</td>
<td align="right" style="padding:8px 8px;font-family:${MONO};font-size:13px;border-bottom:1px solid ${C.alt};">${money(l.unitCents)}</td>
<td align="right" style="padding:8px 0;font-family:${MONO};font-size:13px;border-bottom:1px solid ${C.alt};">${money(Math.round(l.qty * l.unitCents))}</td>
</tr>`).join("");

  const summary: [string, string][] = [["Subtotal", money(t.subtotalCents)]];
  if (t.discountCents) summary.push([q.discountLabel || "Discount", "−" + money(t.discountCents)]);
  summary.push(["Delivery", t.deliveryText]);

  const html = shell(`Approved quote ${ref}, total ${money(t.totalCents)}`, `
<tr><td style="background:${C.black};padding:24px 32px;">
${wordmark()}
<p style="margin:20px 0 6px;font-family:${MONO};font-size:12px;letter-spacing:3px;color:${C.gold};">APPROVED QUOTE · ${esc(ref)}</p>
<h1 style="margin:0;font-family:${FONT};font-size:24px;line-height:1.25;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${C.white};">Ready to invoice: ${esc(money(t.totalCents))}</h1>
</td></tr>
<tr><td style="padding:8px 32px 0;">
${sectionHeading("Bill to")}${kvTable(billTo)}
${sectionHeading("Event")}${kvTable(event)}
${sectionHeading("Flight and menu")}${kvTable(menu)}
${sectionHeading("Line items")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
<tr>
<td style="padding:6px 0;font-family:${MONO};font-size:11px;color:${C.muted};border-bottom:1.5px solid ${C.black};">ITEM</td>
<td align="right" style="padding:6px 8px;font-family:${MONO};font-size:11px;color:${C.muted};border-bottom:1.5px solid ${C.black};">QTY</td>
<td align="right" style="padding:6px 8px;font-family:${MONO};font-size:11px;color:${C.muted};border-bottom:1.5px solid ${C.black};">UNIT</td>
<td align="right" style="padding:6px 0;font-family:${MONO};font-size:11px;color:${C.muted};border-bottom:1.5px solid ${C.black};">AMOUNT</td>
</tr>
${lineRows}
</table>
${kvTable(summary)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="padding:12px 0;font-family:${FONT};font-size:16px;font-weight:700;text-transform:uppercase;">Total to invoice</td>
<td align="right" style="padding:12px 0;font-family:${MONO};font-size:20px;font-weight:700;color:${C.jade};">${esc(money(t.totalCents))}${t.deliveryText === "To be confirmed" ? " + delivery" : ""}</td>
</tr></table>
${q.notes ? `${sectionHeading("Notes for finance")}<div style="padding:12px 14px;background:${C.alt};border-radius:4px;font-family:${FONT};font-size:14px;line-height:1.5;white-space:pre-wrap;">${esc(q.notes)}</div>` : ""}
${b.notes ? `${sectionHeading("Notes from client")}<div style="padding:12px 14px;background:${C.alt};border-radius:4px;font-family:${FONT};font-size:14px;line-height:1.5;white-space:pre-wrap;">${esc(b.notes)}</div>` : ""}
</td></tr>
<tr><td style="padding:16px 32px 28px;">
<p style="margin:0;font-family:${FONT};font-size:12px;color:${C.muted};">Approved ${esc(approvedPT)}. Reply to this email to reach the client directly. Gratuity not included.</p>
</td></tr>`);

  const text = [
    `APPROVED QUOTE ${ref}`,
    `Ready to invoice: ${money(t.totalCents)}`,
    ``, `BILL TO`, kvText(billTo),
    ``, `EVENT`, kvText(event),
    ``, `FLIGHT AND MENU`, kvText(menu),
    ``, `LINE ITEMS`,
    ...q.lines.map((l) => `${l.label} | ${l.qty} x ${money(l.unitCents)} = ${money(Math.round(l.qty * l.unitCents))}`),
    kvText(summary),
    `Total to invoice: ${money(t.totalCents)}${t.deliveryText === "To be confirmed" ? " + delivery" : ""}`,
    q.notes ? `\nNOTES FOR FINANCE\n${q.notes}` : ``,
    b.notes ? `\nNOTES FROM CLIENT\n${b.notes}` : ``,
    ``, `Approved ${approvedPT}.`,
  ].join("\n");

  return { subject, html, text };
}
