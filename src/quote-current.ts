// The quote for a booking row: the saved quote, or a fresh draft from the repriced estimate.

import { estimate } from "./pricing";
import { draftFromEstimate, type Quote } from "./quote";
import { rowToBooking } from "./rows";
import { ORG_TYPES } from "./catalog";

export function currentQuote(row: Record<string, any>): Quote {
  if (row.quote_json) {
    try { return JSON.parse(row.quote_json) as Quote; } catch { /* fall through to a fresh draft */ }
  }
  const b = rowToBooking(row);
  const est = estimate({ package: b.package, guests: b.guests, orgType: b.orgType, qty: b.qty, addons: b.addons, menuBoard: b.menuBoard });
  return draftFromEstimate(est, ORG_TYPES[b.orgType] ?? b.orgType);
}
