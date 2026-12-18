// Shared pricing rules. The browser uses this for the live estimate;
// functions/api/book.ts uses the same code to reprice every request.
// All math is done in whole cents to avoid floating point drift.

import {
  PACKAGES, ADDON_LABELS, QTY_LABELS, discountEligible,
  type PackageId, type OrgType, type QtyKey, type AddonKey,
} from "./catalog";

export * from "./catalog";
export * from "./service-area";

export const PRICES = {
  c96: 2700,
  c25: 8000,
  /** First Class and Business bottles use bottleRate() tiers. */
  loaf: 450,
  pack: 19200,
  h2PerGuest: 1000,
  charterPerGuest: 700,
  charterMinGuests: 75,
  charterServiceFee: 25000,
  charterCustomQuoteAt: 200,
  addonHour: 3000,
  /** Cold brew favors use bottleRate() tiers by favor count. */
  addonLoaf: 450,
  addonCookie: 400,
  addonMilk: 450,
  /** Purified drinking water, per 24 pack. */
  water8Pack: 1200,
  water16Pack: 2400,
  menuBoard: 7500,
  /** Drop-off delivery: $25 when the subtotal (before discount) is under $150, free at $150 or more. */
  smallOrderDelivery: 2500,
  freeDeliveryAt: 15000,
  communityDiscountRate: 0.1,
} as const;

/** Bottle price tiers in cents, lowest count first. The last tier has no upper bound. */
export const BOTTLE_TIERS: { min: number; max?: number; rate: number }[] = [
  { min: 1, max: 50, rate: 700 },
  { min: 51, max: 250, rate: 650 },
  { min: 251, rate: 625 },
];

/** Business Class bottle rate: the whole order is billed at one tier. */
export function bottleRate(bottles: number): number {
  let rate = BOTTLE_TIERS[0].rate;
  for (const t of BOTTLE_TIERS) if (bottles >= t.min) rate = t.rate;
  return rate;
}

export type Quantities = Record<QtyKey, number>;
export type Addons = Record<AddonKey, number>;
/** Free 32 oz oat milk cartons: one for every two 96 oz carafes, one for every 2.5 gallon dispenser. */
export function includedOatMilk(qty: Partial<Quantities>): number {
  return Math.floor((qty.c96 ?? 0) / 2) + (qty.c25 ?? 0);
}
export const emptyAddons = (): Addons => ({ hours: 0, favors: 0, loaf: 0, cookies: 0, oat: 0, almond: 0, coconut: 0, water8: 0, water16: 0 });

export interface EstimateInput {
  package: PackageId;
  guests: number;
  orgType: OrgType;
  qty: Partial<Quantities>;
  addons: Partial<Addons>;
  menuBoard: boolean;
}

export interface Line {
  label: string;
  qty: number;
  unitCents: number;
  cents: number;
  /** True for items that come free with the order (shown as "Included"). */
  included?: boolean;
}

export type DeliveryKind = "amount" | "Free" | "Included" | "Quoted";

export interface Estimate {
  customQuote: boolean;
  lines: Line[];
  subtotalCents: number;
  discountCents: number;
  discountApplies: boolean;
  delivery: { kind: DeliveryKind; cents: number; label: string };
  totalCents: number;
  /** Text stored in D1 and shown to people: "$1,234.00" or "Custom quote". */
  totalLabel: string;
  /** Text stored in D1: "$25.00", "Free", "Included", or "Quoted". */
  deliveryStored: string;
}

export const money = (cents: number): string =>
  "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const whole = (n: unknown): number => {
  const v = Math.floor(Number(n));
  return Number.isFinite(v) && v > 0 ? v : 0;
};

/**
 * Keep only the quantities and add-ons the chosen package allows, as whole non-negative numbers.
 * Loaf quantities for First Class snap up to a multiple of 6 (minimum 6).
 */
export function normalize(input: EstimateInput): { qty: Quantities; addons: Addons; menuBoard: boolean } {
  const def = PACKAGES[input.package];
  const qty: Quantities = { c96: 0, c25: 0, bottles: 0, loaf: 0, packs: 0 };
  for (const k of def.quantities) qty[k] = whole(input.qty?.[k]);
  // Loaf moves in sixes. It can be 0 when the order uses cookies instead.
  if (def.quantities.includes("loaf")) qty.loaf = Math.ceil(qty.loaf / 6) * 6;
  const addons: Addons = emptyAddons();
  for (const k of def.addons) addons[k] = whole(input.addons?.[k]);
  const menuBoard = !def.menuBoardIncluded && Boolean(input.menuBoard);
  return { qty, addons, menuBoard };
}

export function estimate(input: EstimateInput): Estimate {
  const def = PACKAGES[input.package];
  if (!def) throw new Error("Unknown package");
  const guests = Math.max(1, whole(input.guests));
  const { qty, addons, menuBoard } = normalize(input);
  const lines: Line[] = [];
  const add = (label: string, n: number, unitCents: number) => {
    if (n > 0) lines.push({ label, qty: n, unitCents, cents: n * unitCents });
  };
  const addIncludedOat = () => {
    const n = includedOatMilk(qty);
    if (n > 0) lines.push({ label: "Oat milk (32 oz carton), included with carafes", qty: n, unitCents: 0, cents: 0, included: true });
  };

  let delivery: Estimate["delivery"];
  const isCharter = input.package === "charter" || input.package === "h3";

  if (isCharter && guests >= PRICES.charterCustomQuoteAt) {
    return {
      customQuote: true, lines: [], subtotalCents: 0, discountCents: 0,
      discountApplies: discountEligible(input.orgType),
      delivery: { kind: "Included", cents: 0, label: "Included" },
      totalCents: 0, totalLabel: "Custom quote", deliveryStored: "Included",
    };
  }

  switch (input.package) {
    case "economy":
      add(QTY_LABELS.c96, qty.c96, PRICES.c96);
      add(QTY_LABELS.c25, qty.c25, PRICES.c25);
      addIncludedOat();
      break;
    case "business":
      add(QTY_LABELS.bottles, qty.bottles, bottleRate(qty.bottles));
      break;
    case "first":
    case "custom":
      add(QTY_LABELS.c96, qty.c96, PRICES.c96);
      add(QTY_LABELS.c25, qty.c25, PRICES.c25);
      addIncludedOat();
      add(QTY_LABELS.bottles, qty.bottles, bottleRate(qty.bottles));
      add(QTY_LABELS.loaf, qty.loaf, PRICES.loaf);
      break;
    case "charter":
    case "h3": {
      const billed = Math.max(guests, PRICES.charterMinGuests);
      add(`Charter passengers (${PRICES.charterMinGuests} minimum)`, billed, PRICES.charterPerGuest);
      add("Charter service fee", 1, PRICES.charterServiceFee);
      break;
    }
    case "h1":
      add(QTY_LABELS.packs, qty.packs, PRICES.pack);
      break;
    case "h2":
      add("Cold brew and pastry per guest", guests, PRICES.h2PerGuest);
      break;
  }

  add(ADDON_LABELS.hours, addons.hours, PRICES.addonHour);
  add(ADDON_LABELS.favors, addons.favors, bottleRate(addons.favors));
  add(ADDON_LABELS.loaf, addons.loaf, PRICES.addonLoaf);
  add(ADDON_LABELS.cookies, addons.cookies, PRICES.addonCookie);
  for (const k of ["oat", "almond", "coconut"] as const) add(ADDON_LABELS[k], addons[k], PRICES.addonMilk);
  add(ADDON_LABELS.water8, addons.water8, PRICES.water8Pack);
  add(ADDON_LABELS.water16, addons.water16, PRICES.water16Pack);
  if (menuBoard) add("Custom branded menu board", 1, PRICES.menuBoard);

  const subtotalCents = lines.reduce((s, l) => s + l.cents, 0);
  const discountApplies = discountEligible(input.orgType);
  const discountCents = discountApplies ? Math.round(subtotalCents * PRICES.communityDiscountRate) : 0;

  if (isCharter) {
    delivery = { kind: "Included", cents: 0, label: "Included" };
  } else if (subtotalCents < PRICES.freeDeliveryAt) {
    delivery = { kind: "amount", cents: PRICES.smallOrderDelivery, label: money(PRICES.smallOrderDelivery) };
  } else {
    delivery = { kind: "Free", cents: 0, label: "Free" };
  }

  const totalCents = subtotalCents - discountCents + delivery.cents;
  return {
    customQuote: false, lines, subtotalCents, discountCents, discountApplies, delivery, totalCents,
    totalLabel: money(totalCents),
    deliveryStored: delivery.kind === "amount" ? money(delivery.cents) : delivery.kind,
  };
}

/** Which package to mark "Recommended" in step 3. */
export function recommendedPackage(guests: number, occasion: string, holidayEnabled: boolean): PackageId {
  const g = whole(guests);
  if (occasion === "Holiday party" && holidayEnabled) {
    if (g >= 75) return "h3";
    if (g >= 25) return "h2";
    return "h1";
  }
  if (g >= 75) return "charter";
  if (g >= 25) return "first";
  return "economy";
}

/** Starting quantities filled in when a package is picked. */
export function startingQuantities(pkg: PackageId, guests: number, arrivalTime = ""): Quantities {
  const g = Math.max(1, whole(guests));
  const q: Quantities = { c96: 0, c25: 0, bottles: 0, loaf: 0, packs: 0 };
  switch (pkg) {
    case "economy":
      if (g >= 40) q.c25 = Math.ceil(g / 40);
      else q.c96 = Math.max(2, Math.ceil(g / 12));
      break;
    case "business":
      q.bottles = Math.max(g, 10);
      break;
    case "first":
      // 50/50 split: half the guests get hot coffee, half get cold brew bottles.
      q.c96 = Math.max(1, Math.ceil(Math.ceil(0.5 * g) / 12));
      q.bottles = Math.ceil(0.5 * g);
      // One treat per guest; pastries vs cookies follows the arrival time (cookies go in add-ons).
      q.loaf = splitTreats(g, arrivalTime).loaf;
      break;
    case "h1":
      q.packs = Math.max(1, Math.ceil(g / 24));
      break;
  }
  return q;
}

/**
 * What a flight asks the client to choose, given the quantities. Build Your Own only asks for
 * destinations and roasts with hot coffee, cold brew flavors with bottles, and loaf flavors with loaf.
 */
export function flightNeeds(pkg: PackageId, qty: Partial<Quantities>): { origins: [number, number] | null; coldBrew: boolean; loafFlavors: boolean } {
  const def = PACKAGES[pkg];
  if (pkg === "custom") {
    const hot = (qty.c96 ?? 0) + (qty.c25 ?? 0);
    return { origins: hot > 0 ? [1, 2] : null, coldBrew: (qty.bottles ?? 0) > 0, loafFlavors: (qty.loaf ?? 0) > 0 };
  }
  return { origins: def.origins, coldBrew: def.coldBrew, loafFlavors: def.loafFlavors && (pkg !== "first" || (qty.loaf ?? 0) > 0) };
}

/** Starting add-ons when a package is picked: First Class gets its cookie share of one treat per guest. */
export function startingAddons(pkg: PackageId, guests: number, arrivalTime = ""): Addons {
  const a: Addons = emptyAddons();
  if (pkg === "first") a.cookies = splitTreats(Math.max(1, whole(guests)), arrivalTime).cookies;
  return a;
}

/** Estimated cost of a package at its starting quantities for this guest count (what step 3 shows). */
export function packageStartEstimate(pkg: PackageId, guests: number, orgType: OrgType, arrivalTime = ""): Estimate {
  return estimate({ package: pkg, guests, orgType, qty: startingQuantities(pkg, guests, arrivalTime), addons: startingAddons(pkg, guests, arrivalTime), menuBoard: false });
}

/** Does an estimate fit under a budget ceiling? Custom quotes only fit an open budget. */
export function fitsBudget(est: Estimate, maxCents: number | null): boolean {
  if (maxCents === null) return true;
  if (est.customQuote) return false;
  return est.totalCents <= maxCents;
}

/** Fallback order when the ideal package is over budget: step down a tier at a time. */
const STEP_DOWN: Record<PackageId, PackageId[]> = {
  charter: ["charter", "first", "business", "economy"],
  first: ["first", "business", "economy"],
  business: ["business", "economy"],
  economy: ["economy"],
  custom: ["custom"],
  h3: ["h3", "h2", "h1", "economy"],
  h2: ["h2", "h1", "economy"],
  h1: ["h1", "economy"],
};

export interface BudgetAdvice {
  recommended: PackageId;
  /** The package we would pick with no budget limit. */
  ideal: PackageId;
  /** True when even the recommended package is over budget. */
  overBudget: boolean;
}

/**
 * Recommend the best package for the guest count and occasion that fits the budget.
 * With no budget ceiling this is the same as recommendedPackage().
 */
export function recommendForBudget(
  guests: number, occasion: string, holidayEnabled: boolean, orgType: OrgType, maxCents: number | null,
): BudgetAdvice {
  const ideal = recommendedPackage(guests, occasion, holidayEnabled);
  const g = Math.max(1, whole(guests));
  for (const pkg of STEP_DOWN[ideal]) {
    if (fitsBudget(packageStartEstimate(pkg, g, orgType), maxCents)) {
      return { recommended: pkg, ideal, overBudget: false };
    }
  }
  const cheapest = STEP_DOWN[ideal][STEP_DOWN[ideal].length - 1];
  return { recommended: cheapest, ideal, overBudget: true };
}


/** Which treats to suggest for the arrival time ("HH:MM"). */
export type TreatMix = "pastries" | "mixed" | "cookies";

export function treatMixFor(arrivalTime: string): TreatMix | null {
  const m = /^(\d{2}):(\d{2})$/.exec(arrivalTime || "");
  if (!m) return null;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  if (minutes < 11 * 60) return "pastries";
  if (minutes <= 15 * 60) return "mixed";
  return "cookies";
}

export const TREAT_MIX_LABEL: Record<TreatMix, string> = {
  pastries: "Before 11 AM we serve pastries only",
  mixed: "From 11 AM to 3 PM we serve half pastries, half cookies",
  cookies: "After 3 PM we serve cookies",
};

/**
 * Split a treat count by time of day. Pastries (loaf) move in sixes, so the pastry share is
 * rounded up to a multiple of 6 and cookies cover the rest. With no time, everything is pastries.
 */
export function splitTreats(count: number, arrivalTime: string): { loaf: number; cookies: number } {
  const n = Math.max(0, whole(count));
  const mix = treatMixFor(arrivalTime) ?? "pastries";
  if (n === 0) return { loaf: 0, cookies: 0 };
  if (mix === "cookies") return { loaf: 0, cookies: n };
  if (mix === "pastries") return { loaf: Math.max(6, Math.ceil(n / 6) * 6), cookies: 0 };
  const loaf = Math.ceil(Math.ceil(n / 2) / 6) * 6;
  return { loaf, cookies: Math.max(0, n - loaf) };
}
