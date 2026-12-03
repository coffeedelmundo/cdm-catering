// Server side validation for a booking request. Returns clean, typed data or a list of errors.

import {
  PACKAGES, ORIGINS, COLD_BREW_FLAVORS, LOAF_FLAVORS, COOKIE_FLAVORS, CHARTER_DRINKS, CHARTER_INCLUDED, type CharterMenu, DEFAULT_AVAILABILITY, originsWithRoast, hotOrigins, kegOrigins, kegPicksRequired, type Availability, type Roast, OCCASIONS, ORG_TYPES, HOLIDAY_ENABLED, budgetById,
  type PackageId, type OrgType,
} from "./catalog";
import { normalize, flightNeeds, type Quantities, type Addons } from "./pricing";
import { ZIP_RE, serviceArea, type ServiceArea } from "./service-area";

export interface Booking {
  name: string;
  organization: string;
  orgType: OrgType;
  email: string;
  /** Extra people copied on client emails and the invoice (up to 5). */
  ccEmails: string[];
  phone: string;
  eventDate: string; // YYYY-MM-DD
  arrivalTime: string; // HH:MM or ""
  guests: number;
  address: string;
  /** 5 digit ZIP of the event address. */
  zip: string;
  /** Computed on the server from the ZIP: la, border, or outside. */
  serviceArea: ServiceArea;
  occasion: string;
  /** Budget range id from BUDGETS, or "". */
  budget: string;
  package: PackageId;
  origins: string[];
  /** Roast chosen for each origin (Economy and First Class). */
  originRoasts: Record<string, Roast>;
  coldBrewFlavors: string[];
  loafFlavors: string[];
  cookieFlavors: string[];
  /** Private Charter bar menu, or null for other flights. */
  charterMenu: CharterMenu | null;
  qty: Quantities;
  addons: Addons;
  menuBoard: boolean;
  notes: string;
  sourcePage: string;
  turnstileToken: string;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function pickList(v: unknown, allowed: readonly string[]): string[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x): x is string => typeof x === "string" && allowed.includes(x)))];
}

export const MAX_CC = 5;
/** Comma, semicolon, or space separated list (or an array) of extra emails to copy. */
export function parseCcEmails(v: unknown, primary = ""): { list: string[]; bad: string[] } {
  const raw = Array.isArray(v) ? v.map(String) : String(v ?? "").split(/[\s,;]+/);
  const list: string[] = [], bad: string[] = [];
  for (const item of raw) {
    const e = item.trim().toLowerCase();
    if (!e) continue;
    if (!EMAIL_RE.test(e) || e.length > 200) { bad.push(item.trim()); continue; }
    if (e !== primary && !list.includes(e)) list.push(e);
  }
  return { list, bad };
}

/** Today's date in Los Angeles as YYYY-MM-DD. */
export function todayPacific(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
}

export interface ValidateOptions {
  /** Team edits: only the essentials are required (name, email, date, guests, address, package). */
  relaxed?: boolean;
}

export function validateBooking(body: any, now = new Date(), av: Availability = DEFAULT_AVAILABILITY, opts: ValidateOptions = {}): { ok: true; data: Booking } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  /** Completeness checks the survey enforces but the team may skip. */
  const soft = (msg: string) => { if (!opts.relaxed) errors.push(msg); };
  if (!body || typeof body !== "object") return { ok: false, errors: ["Request body must be JSON."] };

  const name = str(body.name, 120);
  const email = str(body.email, 200).toLowerCase();
  const orgType = (Object.keys(ORG_TYPES).includes(body.orgType) ? body.orgType : "business") as OrgType;
  const eventDate = str(body.eventDate, 10);
  const arrivalTime = str(body.arrivalTime, 5);
  const guests = Math.floor(Number(body.guests));
  const address = str(body.address, 300);
  const zip = str(body.zip, 10).slice(0, 5);
  const occasion = OCCASIONS.includes(body.occasion) ? body.occasion : "";
  const pkg = body.package as PackageId;

  if (!name) errors.push("Full name is required.");
  if (!EMAIL_RE.test(email)) errors.push("A valid email is required.");
  const cc = parseCcEmails(body.ccEmails, email);
  for (const b of cc.bad.slice(0, 3)) errors.push(`CC email "${b.slice(0, 60)}" is not valid.`);
  if (cc.list.length > MAX_CC) errors.push(`Add up to ${MAX_CC} CC emails.`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate) || Number.isNaN(Date.parse(eventDate))) {
    errors.push("Event date is required.");
  } else if (eventDate < todayPacific(now)) {
    errors.push("Event date cannot be in the past.");
  }
  if (arrivalTime && !/^\d{2}:\d{2}$/.test(arrivalTime)) errors.push("Arrival time is not valid.");
  if (!Number.isFinite(guests) || guests < 1 || guests > 10000) errors.push("Number of guests must be at least 1.");
  if (!address) errors.push("Delivery or event address is required.");
  if (!ZIP_RE.test(zip) && (!opts.relaxed || zip)) errors.push(zip ? "ZIP code must be 5 digits." : "A 5 digit ZIP code is required.");

  const def = PACKAGES[pkg];
  if (!def || (def.holiday && !HOLIDAY_ENABLED)) {
    errors.push("Please choose a flight package.");
    return { ok: false, errors };
  }

  const { qty, addons, menuBoard } = normalize({
    package: pkg, guests, orgType, qty: body.qty ?? {}, addons: body.addons ?? {}, menuBoard: body.menuBoard,
  });
  // What this order asks for, given its quantities (Build Your Own only asks for what it includes).
  const needs = flightNeeds(pkg, qty);

  const origins = needs.origins ? pickList(body.origins, hotOrigins(av)) : [];
  const originRoasts: Record<string, Roast> = {};
  if (needs.origins) {
    const [min, max] = needs.origins;
    if (origins.length < min || origins.length > max) {
      soft(min === max ? `Choose exactly ${min} destinations.` : `Choose ${min} to ${max} destinations.`);
    }
    const asked = body.originRoasts && typeof body.originRoasts === "object" ? body.originRoasts : {};
    for (const id of origins) {
      const r = asked[id];
      if (av[id]?.roasts.includes(r)) originRoasts[id] = r;
      else soft(`Choose a roast for ${ORIGINS.find((o) => o.id === id)?.name ?? id}.`);
    }
  }
  const keepCold = pkg === "custom" ? needs.coldBrew : def.coldBrew;
  const coldBrewFlavors = keepCold ? pickList(body.coldBrewFlavors, COLD_BREW_FLAVORS) : [];
  if (needs.coldBrew && coldBrewFlavors.length === 0) soft("Choose at least one cold brew flavor.");
  const keepLoaf = pkg === "custom" ? needs.loafFlavors : def.loafFlavors;
  const loafFlavors = keepLoaf ? pickList(body.loafFlavors, LOAF_FLAVORS) : [];
  // First Class can skip loaf entirely (all cookies); then no loaf flavor is needed.
  if (needs.loafFlavors && loafFlavors.length === 0) soft("Choose at least one loaf flavor.");
  const cookieFlavors = addons.cookies > 0 ? pickList(body.cookieFlavors, COOKIE_FLAVORS) : [];
  if (addons.cookies > 0 && cookieFlavors.length === 0) soft("Choose at least one cookie flavor.");
  let charterMenu: CharterMenu | null = null;
  if (def.setMenu) {
    const cm = body.charterMenu ?? {};
    const medium = originsWithRoast(av, "medium").includes(cm.medium) ? String(cm.medium) : "";
    const dark = originsWithRoast(av, "dark").includes(cm.dark) ? String(cm.dark) : "";
    const coffeeIds = CHARTER_DRINKS.filter((d) => d.kind === "coffee").map((d) => d.id);
    const teaIds = CHARTER_DRINKS.filter((d) => d.kind === "tea").map((d) => d.id);
    const coldOrigins = pickList(cm.coldOrigins, kegOrigins(av));
    const coffees = pickList(cm.coffees, coffeeIds);
    const teas = pickList(cm.teas, teaIds);
    if (!medium) soft("Choose a destination for your medium roast.");
    if (!dark) soft("Choose a destination for your dark roast.");
    if (coldOrigins.length < kegPicksRequired(av)) soft(`Choose ${kegPicksRequired(av)} different destinations for your cold brew keg.`);
    if (coffees.length < CHARTER_INCLUDED.coffees) soft(`Choose ${CHARTER_INCLUDED.coffees} drink flavors.`);
    if (teas.length < CHARTER_INCLUDED.teas) soft("Choose a tea.");
    charterMenu = { medium, dark, coldOrigins, coffees, teas };
  }
  const cap = (n: number) => n > 5000;
  if (Object.values(qty).some(cap) || Object.values(addons).some(cap)) errors.push("A quantity is too large. Please call us for orders this size.");
  if (pkg === "economy" && qty.c96 + qty.c25 < 1) soft("Add at least one carafe.");
  if (pkg === "business" && qty.bottles < 1) soft("Add at least one bottle.");
  if (pkg === "first" && qty.c96 + qty.c25 + qty.bottles < 1) soft("Add at least one carafe or bottle.");
  if (pkg === "h1" && qty.packs < 1) soft("Add at least one holiday package.");
  if (pkg === "custom" && Object.values(qty).every((n) => !n) && Object.values(addons).every((n) => !n) && !menuBoard) soft("Add at least one item to your order.");

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name, email, ccEmails: cc.list, orgType, eventDate, arrivalTime, guests, address, zip, serviceArea: (zip ? serviceArea(zip) : "") as ServiceArea, occasion,
      budget: budgetById(body.budget) ? String(body.budget) : "",
      organization: str(body.organization, 160),
      phone: str(body.phone, 40),
      package: pkg, origins, originRoasts, coldBrewFlavors, loafFlavors, cookieFlavors, charterMenu, qty, addons, menuBoard,
      notes: str(body.notes, 4000),
      sourcePage: str(body.sourcePage, 300),
      turnstileToken: str(body.turnstileToken, 4096),
    },
  };
}
