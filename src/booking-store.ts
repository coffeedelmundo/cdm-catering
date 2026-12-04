// Save a validated, repriced booking to D1. Shared by the survey (functions/api/book.ts)
// and the email intake worker, so both create identical records.

import type { Booking } from "./validate";
import type { Estimate } from "./pricing";

export async function insertBooking(db: D1Database, b: Booking, est: Estimate, createdAt: string): Promise<{ id: number; ref: string }> {
  const temp = "pending-" + crypto.randomUUID();
  const result = await db.prepare(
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
  await db.prepare("UPDATE bookings SET ref = ? WHERE id = ?").bind(ref, id).run();
  return { id, ref };
}
