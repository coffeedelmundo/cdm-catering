// Helpers shared by both emails: escaping, date formats, and the booking summary rows.

import { PACKAGES, ORIGINS, ORG_TYPES, QTY_LABELS, ADDON_LABELS, HOTLINE, budgetById, charterDrinkName, originLabel, charterExtras, roastLabel } from "../src/catalog";
import { money, type Estimate } from "../src/pricing";
import type { Booking } from "../src/validate";

export interface EmailContext {
  ref: string;
  id: number;
  createdAt: string; // ISO
  booking: Booking;
  est: Estimate;
  /** Private link to review, edit and approve the draft quote (team email only). */
  reviewUrl?: string;
}

export const C = {
  black: "#000000",
  white: "#f5f5f7",
  gold: "#ffba00",
  jade: "#00775c",
  jadeBorder: "#009473",
  red: "#C0392B",
  muted: "#555555",
  surface: "#ffffff",
  alt: "#ececec",
  border: "#d0d0d0",
};
export const FONT = "Helvetica, Arial, sans-serif";
export const MONO = "'JetBrains Mono', Menlo, Consolas, monospace";

export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** "Fri Dec 12" from "2026-12-12". */
export function dayMonD(isoDate: string): string {
  const d = new Date(isoDate + "T12:00:00Z");
  return d.toLocaleDateString("en-US", { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" }).replace(",", "");
}

/** "Friday, December 12, 2026" */
export function longDate(isoDate: string): string {
  return new Date(isoDate + "T12:00:00Z").toLocaleDateString("en-US", {
    timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric",
  });
}

/** "2:30 PM" from "14:30". */
export function time12(t: string): string {
  if (!t) return "Not specified";
  const [h, m] = t.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function packageName(b: Booking): string {
  return PACKAGES[b.package].name;
}

export function destinationsText(b: Booking): string {
  if (b.charterMenu) {
    const o = (id: string) => ORIGINS.find((x) => x.id === id)?.name ?? id;
    return `Hot: ${o(b.charterMenu.medium)} (medium), ${o(b.charterMenu.dark)} (dark). Cold brew keg: ${b.charterMenu.coldOrigins.map(o).join(", ")}`;
  }
  if (!b.origins.length) return "Not applicable";
  return b.origins.map((id) => {
    const o = ORIGINS.find((x) => x.id === id);
    const roast = b.originRoasts?.[id] ? `, ${roastLabel(b.originRoasts[id]).toLowerCase()} roast` : "";
    return o ? `${o.name} (${o.detail}${roast})` : id;
  }).join(", ");
}

export function budgetLabel(b: Booking): string {
  return budgetById(b.budget)?.label ?? "Not given";
}

export function orgTypeLabel(b: Booking): string {
  return ORG_TYPES[b.orgType];
}

/** Menu details as label/value pairs (used in both emails). */
export function menuRows(b: Booking): [string, string][] {
  const def = PACKAGES[b.package];
  const rows: [string, string][] = [["Package", def.name]];
  if (def.origins && (b.package !== "custom" || b.origins.length)) rows.push(["Destinations", destinationsText(b)]);
  if (def.setMenu && b.charterMenu) {
    const cm = b.charterMenu;
    rows.push(["Hot, medium roast", originLabel(cm.medium)]);
    rows.push(["Hot, dark roast", originLabel(cm.dark)]);
    rows.push(["Cold brew keg", cm.coldOrigins.map(originLabel).join(", ")]);
    rows.push(["Drink flavors", cm.coffees.map(charterDrinkName).join(", ")]);
    rows.push(["Tea", cm.teas.map(charterDrinkName).join(", ")]);
    const extra = charterExtras(cm);
    if (extra) rows.push(["Extra menu options", `${extra} beyond the included menu (additional cost, priced at confirmation)`]);
  }
  if (def.coldBrew && (b.package !== "custom" || b.coldBrewFlavors.length)) rows.push(["Cold brew flavors", b.coldBrewFlavors.join(", ")]);
  if (def.loafFlavors && (b.package !== "custom" || b.loafFlavors.length)) rows.push(["Loaf flavors", b.loafFlavors.join(", ")]);
  for (const k of def.quantities) if (b.qty[k]) rows.push([QTY_LABELS[k], String(b.qty[k])]);
  for (const k of def.addons) if (b.addons[k]) rows.push([ADDON_LABELS[k], String(b.addons[k])]);
  if (b.addons.cookies && b.cookieFlavors?.length) rows.push(["Cookie flavors", b.cookieFlavors.join(", ")]);
  if (def.menuBoardIncluded) rows.push(["Menu board", "Included"]);
  else if (b.menuBoard) rows.push(["Menu board", "Custom branded, $75"]);
  return rows;
}

/** Estimate rows: line items, then subtotal, discount, delivery. */
export function estimateRows(est: Estimate, orgLabel: string): [string, string][] {
  if (est.customQuote) return [["Pricing", "Custom quote for 200+ passengers"]];
  const rows: [string, string][] = est.lines.map((l) => [
    l.qty > 1 ? `${l.label} × ${l.qty}` : l.label,
    l.included ? "Included" : money(l.cents),
  ]);
  rows.push(["Subtotal", money(est.subtotalCents)]);
  if (est.discountApplies) rows.push([`Community discount (10%, ${orgLabel})`, "−" + money(est.discountCents)]);
  rows.push(["Delivery", est.delivery.label]);
  return rows;
}

export function totalText(est: Estimate): string {
  if (est.customQuote) return "Custom quote";
  return est.totalLabel + (est.delivery.kind === "Quoted" ? " plus delivery" : "");
}

export const FINE_PRINT =
  "Estimate only. Final pricing is confirmed on your boarding pass. All prices subject to change. Gratuity not included.";

export { HOTLINE };

// ---- HTML building blocks (table based, inline styles) ----

export function kvTable(rows: [string, string][], opts: { boldLast?: boolean } = {}): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${rows
    .map(([k, v], i) => {
      const last = opts.boldLast && i === rows.length - 1;
      return `<tr>
<td style="padding:6px 0;font-family:${FONT};font-size:14px;color:${C.muted};vertical-align:top;border-bottom:1px solid ${C.alt};">${esc(k)}</td>
<td align="right" style="padding:6px 0 6px 12px;font-family:${FONT};font-size:14px;color:${C.black};font-weight:${last ? 700 : 400};vertical-align:top;border-bottom:1px solid ${C.alt};">${esc(v)}</td>
</tr>`;
    })
    .join("")}</table>`;
}

export function sectionHeading(text: string): string {
  return `<p style="margin:24px 0 8px;font-family:${MONO};font-size:12px;letter-spacing:2px;text-transform:uppercase;color:${C.jade};">${esc(text)}</p>`;
}

export function button(href: string, label: string, variant: "gold" | "black" | "outline" = "gold"): string {
  const bg = variant === "gold" ? C.gold : variant === "black" ? C.black : C.surface;
  const fg = variant === "black" ? C.white : C.black;
  const border = variant === "outline" ? C.black : bg;
  return `<a href="${esc(href)}" style="display:inline-block;padding:12px 20px;margin:4px 8px 4px 0;background:${bg};color:${fg};border:2px solid ${border};border-radius:4px;font-family:${FONT};font-size:14px;font-weight:700;letter-spacing:1px;text-transform:uppercase;text-decoration:none;">${esc(label)}</a>`;
}

export function shell(preheader: string, inner: string): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(preheader)}</title></head>
<body style="margin:0;padding:0;background:${C.white};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.white};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background:${C.surface};border:1px solid ${C.border};border-radius:8px;overflow:hidden;">
${inner}
</table>
</td></tr></table>
</body></html>`;
}

export function wordmark(): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="width:44px;vertical-align:middle;"><img src="https://fuelyourmundo.com/images/brand/cdm-badge-white.png" width="44" height="41" alt="Coffee Del Mundo" style="display:block;border:0;width:44px;height:auto;"></td>
<td style="padding-left:10px;font-family:${FONT};font-size:14px;font-weight:700;letter-spacing:3px;color:${C.white};">COFFEE DEL MUNDO</td>
</tr></table>`;
}

/** Plain text key/value block. */
export function kvText(rows: [string, string][]): string {
  return rows.map(([k, v]) => `${k}: ${v}`).join("\n");
}
