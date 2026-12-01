// Client ready PDF of a quote, built with pdf-lib (pure JavaScript, runs in Cloudflare Functions).
// Shows the client, event, menu, line items, and totals. Team notes and notes for finance are never included.

import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type PDFImage } from "pdf-lib";
import type { Booking } from "./validate";
import { quoteTotals, type Quote } from "./quote";
import { PACKAGES, QTY_LABELS, ADDON_LABELS, HOTLINE } from "./catalog";
import { money } from "./pricing";
import { menuRows, longDate, time12, orgTypeLabel } from "../emails/shared";

const BLACK = rgb(0, 0, 0);
const GOLD = rgb(1, 0.729, 0);
const JADE = rgb(0, 0.467, 0.361);
const MUTED = rgb(0.333, 0.333, 0.333);
const LINE = rgb(0.816, 0.816, 0.816);
const ALT = rgb(0.957, 0.957, 0.965);
const WHITE = rgb(1, 1, 1);

const W = 612, H = 792, M = 48; // US Letter, 48 pt margins

/** Standard PDF fonts only cover Western characters; swap the few others we use. */
function clean(s: string): string {
  return String(s ?? "")
    .replace(/[−–—]/g, "-").replace(/×/g, "x").replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/…/g, "...").replace(/[^\x20-\x7e -ÿ]/g, "");
}

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of clean(text).split(/\n/)) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) { line = next; continue; }
      if (line) out.push(line);
      line = word;
    }
    out.push(line);
  }
  return out;
}

/**
 * Show a menu detail only when the quote's line items actually sell it, so a quote the team
 * edited by hand (for example, no bottles) does not list flavors the client is not getting.
 */
const SELLS: Record<string, RegExp> = {
  "Destinations": /carafe|dispenser|hot|drip|charter|holiday|coffee(?! ?bottle)/,
  "Cold brew flavors": /cold brew|bottle|favor|holiday/,
  "Loaf flavors": /loaf|pastr|bread|holiday/,
  "Cookie flavors": /cookie/,
};
export function sellsFor(key: string, q: Quote): boolean {
  const re = SELLS[key];
  if (!re) return true;
  return q.lines.some((l) => re.test(l.label.toLowerCase()));
}

export interface QuotePdfInput {
  ref: string;
  booking: Booking;
  quote: Quote;
  status: "draft" | "approved" | "reopened";
  issuedAt: Date;
  logoPng?: Uint8Array | null;
}

export async function buildQuotePdf(input: QuotePdfInput): Promise<Uint8Array> {
  const { ref, booking: b, quote: q } = input;
  const doc = await PDFDocument.create();
  doc.setTitle(`Quote ${ref} | Coffee Del Mundo`);
  doc.setAuthor("Coffee Del Mundo");
  doc.setCreator("fuelyourmundo.com");
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let logo: PDFImage | null = null;
  if (input.logoPng) { try { logo = await doc.embedPng(input.logoPng); } catch { logo = null; } }

  let page: PDFPage = doc.addPage([W, H]);
  let y = H;
  const text = (s: string, x: number, yy: number, size: number, font = reg, color = BLACK) =>
    page.drawText(clean(s), { x, y: yy, size, font, color });
  const right = (s: string, xr: number, yy: number, size: number, font = reg, color = BLACK) =>
    text(s, xr - font.widthOfTextAtSize(clean(s), size), yy, size, font, color);
  const ensure = (need: number) => {
    if (y - need >= M + 40) return;
    page = doc.addPage([W, H]);
    y = H - M;
  };

  // Header band
  const bandH = 104;
  page.drawRectangle({ x: 0, y: H - bandH, width: W, height: bandH, color: BLACK });
  let hx = M;
  if (logo) {
    const lh = 64, lw = (logo.width / logo.height) * lh;
    page.drawImage(logo, { x: M, y: H - bandH / 2 - lh / 2, width: lw, height: lh });
    hx = M + lw + 14;
  }
  text("COFFEE DEL MUNDO", hx, H - 46, 16, bold, WHITE);
  text("CATERING  |  EST. 2018  |  SOUTH CENTRAL LOS ANGELES", hx, H - 62, 7.5, reg, GOLD);
  text("hello@fuelyourmundo.com  |  " + HOTLINE + "  |  fuelyourmundo.com", hx, H - 76, 8, reg, rgb(0.85, 0.85, 0.87));
  const title = input.status === "approved" ? "QUOTE" : "QUOTE (DRAFT)";
  right(title, W - M, H - 48, 20, bold, WHITE);
  right(ref, W - M, H - 64, 10, bold, GOLD);
  right(`Issued ${input.issuedAt.toLocaleDateString("en-US", { timeZone: "America/Los_Angeles", month: "long", day: "numeric", year: "numeric" })}`, W - M, H - 78, 8, reg, rgb(0.85, 0.85, 0.87));
  y = H - bandH - 30;

  // Prepared for / Event, two columns
  const colW = (W - 2 * M - 24) / 2;
  const block = (x: number, heading: string, rows: string[]) => {
    let yy = y;
    text(heading, x, yy, 8, bold, JADE); yy -= 14;
    for (const r of rows.filter(Boolean)) for (const l of wrap(r, reg, 10, colW)) { text(l, x, yy, 10); yy -= 13; }
    return yy;
  };
  const left = block(M, "PREPARED FOR", [b.name, b.organization, b.email, b.ccEmails?.length ? `CC: ${b.ccEmails.join(", ")}` : "", b.phone, orgTypeLabel(b)]);
  const rightY = block(M + colW + 24, "EVENT", [
    `${longDate(b.eventDate)}${b.arrivalTime ? `, ${time12(b.arrivalTime)}` : ""}`,
    `${b.guests} guests`,
    b.zip ? `${b.address} ${b.zip}` : b.address,
    PACKAGES[b.package].name,
  ]);
  y = Math.min(left, rightY) - 12;

  // Menu (flavors, destinations, charter menu); quantities live in the line items
  const skip = new Set<string>(["Package", ...Object.values(QTY_LABELS), ...Object.values(ADDON_LABELS)]);
  const menu = menuRows(b).filter(([k, v]) => !skip.has(k) && v && sellsFor(k, q));
  if (menu.length) {
    page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.75, color: LINE, dashArray: [3, 3] });
    y -= 18;
    text("YOUR MENU", M, y, 8, bold, JADE); y -= 14;
    for (const [k, v] of menu) {
      const lines = wrap(v, reg, 9.5, W - 2 * M - 150);
      ensure(lines.length * 12 + 4);
      text(k, M, y, 9.5, bold, MUTED);
      lines.forEach((l, i) => text(l, M + 150, y - i * 12, 9.5));
      y -= lines.length * 12 + 4;
    }
    y -= 8;
  }

  // Line items
  const cQty = W - M - 200, cUnit = W - M - 90, cAmt = W - M;
  const header = () => {
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 22, color: BLACK });
    text("ITEM", M + 8, y, 8, bold, WHITE);
    right("QTY", cQty, y, 8, bold, WHITE);
    right("UNIT", cUnit, y, 8, bold, WHITE);
    right("AMOUNT", cAmt - 8, y, 8, bold, WHITE);
    y -= 26;
  };
  ensure(60);
  header();
  q.lines.forEach((l, i) => {
    const amount = Math.round(l.qty * l.unitCents);
    const lines = wrap(l.label, reg, 10, cQty - M - 60);
    const rowH = lines.length * 13 + 8;
    if (y - rowH < M + 40) { page = doc.addPage([W, H]); y = H - M; header(); }
    if (i % 2 === 1) page.drawRectangle({ x: M, y: y - rowH + 13, width: W - 2 * M, height: rowH, color: ALT });
    lines.forEach((t, j) => text(t, M + 8, y - j * 13, 10));
    right(String(l.qty), cQty, y, 10);
    right(l.unitCents ? money(l.unitCents) : "Included", cUnit, y, 10, reg, l.unitCents ? BLACK : JADE);
    right(amount ? money(amount) : "Included", cAmt - 8, y, 10, reg, amount ? BLACK : JADE);
    y -= rowH;
  });
  page.drawLine({ start: { x: M, y: y + 6 }, end: { x: W - M, y: y + 6 }, thickness: 0.75, color: LINE });
  y -= 12;

  // Totals
  const t = quoteTotals(q);
  const tl = W - M - 230;
  const row = (label: string, value: string, strong = false) => {
    ensure(20);
    text(label, tl, y, strong ? 12 : 10, strong ? bold : reg, strong ? BLACK : MUTED);
    right(value, cAmt - 8, y, strong ? 14 : 10, strong ? bold : reg, strong ? JADE : BLACK);
    y -= strong ? 22 : 15;
  };
  row("Subtotal", money(t.subtotalCents));
  if (t.discountCents) row(q.discountLabel || "Discount", "-" + money(t.discountCents));
  row("Delivery", t.deliveryText);
  page.drawLine({ start: { x: tl, y: y + 8 }, end: { x: W - M, y: y + 8 }, thickness: 1.2, color: BLACK });
  y -= 6;
  row(q.deliveryCents === null ? "Total (plus delivery)" : "Total", money(t.totalCents), true);

  // Fine print
  y -= 10;
  const fine = [
    input.status === "approved"
      ? "This quote has been approved. Your invoice will follow from our team."
      : "This is a draft quote. Final pricing is confirmed on your boarding pass and invoice.",
    "All prices subject to change. Gratuity not included. 48 hour minimum notice; 7 days for orders larger than our current inventory.",
    `Questions or changes? Reply to hello@fuelyourmundo.com or call ${HOTLINE} and mention ${ref}.`,
  ];
  for (const f of fine) for (const l of wrap(f, reg, 8.5, W - 2 * M)) { ensure(12); text(l, M, y, 8.5, reg, MUTED); y -= 12; }

  // Footer on every page
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M + 14 }, end: { x: W - M, y: M + 14 }, thickness: 0.5, color: LINE });
    p.drawText(clean("Coffee Del Mundo Inc.  |  Black & Latino owned  |  100% plant-based  |  Est. 2018"), { x: M, y: M, size: 7.5, font: reg, color: MUTED });
    const pn = `${ref}  |  Page ${i + 1} of ${pages.length}`;
    p.drawText(pn, { x: W - M - reg.widthOfTextAtSize(pn, 7.5), y: M, size: 7.5, font: reg, color: MUTED });
  });

  return doc.save();
}
