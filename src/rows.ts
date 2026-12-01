// Convert a D1 bookings row back into the Booking shape used by pricing and emails.

import type { Booking } from "./validate";
import { normalizeCharterMenu, type OrgType, type PackageId } from "./catalog";

const list = (v: unknown): string[] => {
  try { const a = JSON.parse(String(v ?? "[]")); return Array.isArray(a) ? a.map(String) : []; } catch { return []; }
};

export function rowToBooking(r: Record<string, any>): Booking {
  return {
    name: r.name, organization: r.organization ?? "", orgType: r.org_type as OrgType,
    email: r.email, ccEmails: list(r.cc_emails), phone: r.phone ?? "", eventDate: r.event_date, arrivalTime: r.arrival_time ?? "",
    guests: Number(r.guests), address: r.address, zip: r.zip ?? "", serviceArea: (r.service_area ?? "la") as any, occasion: r.event_type ?? "", budget: r.budget ?? "",
    package: r.package as PackageId,
    origins: list(r.origins),
    originRoasts: (() => { try { const o = JSON.parse(r.origin_roasts ?? "{}"); return o && typeof o === "object" ? o : {}; } catch { return {}; } })(), coldBrewFlavors: list(r.cold_brew_flavors), loafFlavors: list(r.loaf_flavors), cookieFlavors: list(r.cookie_flavors),
    charterMenu: (() => { try { return r.charter_menu ? normalizeCharterMenu(JSON.parse(r.charter_menu)) : null; } catch { return null; } })(),
    qty: { c96: r.qty_c96 ?? 0, c25: r.qty_c25 ?? 0, bottles: r.qty_bottles ?? 0, loaf: r.qty_loaf ?? 0, packs: r.qty_packs ?? 0 },
    addons: { hours: r.addon_hours ?? 0, favors: r.addon_favors ?? 0, loaf: r.addon_loaf ?? 0, cookies: r.addon_cookies ?? 0, oat: r.addon_oat ?? 0, almond: r.addon_almond ?? 0, coconut: r.addon_coconut ?? 0, water8: r.addon_water8 ?? 0, water16: r.addon_water16 ?? 0 },
    menuBoard: Boolean(r.menu_board), notes: r.notes ?? "", sourcePage: r.source_page ?? "", turnstileToken: "",
  };
}
