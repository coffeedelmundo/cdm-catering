// Shared catalog: packages, origins, flavors, and the seasonal flag.
// Imported by the survey (bundled to public/pricing.js) and by functions/api/book.ts.

/** Seasonal switch. Set to false after December to hide the holiday section and holiday packages everywhere. */
export const HOLIDAY_ENABLED = true;

export const HOTLINE = "(323) 366-4005";
export const HOTLINE_TEL = "+13233664005";

export type PackageId = "economy" | "business" | "first" | "charter" | "custom" | "h1" | "h2" | "h3";
export type OrgType = "business" | "private" | "wedding" | "nonprofit" | "school" | "government" | "service" | "other";
export type QtyKey = "c96" | "c25" | "bottles" | "loaf" | "packs";
export type AddonKey = "hours" | "favors" | "loaf" | "cookies" | "oat" | "almond" | "coconut" | "water8" | "water16";

export interface PackageDef {
  id: PackageId;
  name: string;
  short: string;
  holiday: boolean;
  /** Origins: [min, max]; null when the package has no origin choice. */
  origins: [number, number] | null;
  coldBrew: boolean;
  loafFlavors: boolean;
  setMenu: boolean;
  quantities: QtyKey[];
  addons: AddonKey[];
  menuBoardIncluded: boolean;
  recommendation: string;
  priceHint: string;
}

export const PACKAGES: Record<PackageId, PackageDef> = {
  economy: {
    id: "economy", name: "Economy Flight", short: "Hot coffee drop-off", holiday: false,
    origins: [1, 2], coldBrew: false, loafFlavors: false, setMenu: false,
    quantities: ["c96", "c25"], addons: ["loaf", "cookies", "oat", "almond", "coconut", "water8", "water16"], menuBoardIncluded: false,
    recommendation: "Go with one medium roast and one dark roast to give your team contrast. Two different origins, two different experiences.",
    priceHint: "96 oz $27 · 2.5 gal $80",
  },
  business: {
    id: "business", name: "Business Class Flight", short: "Bottled cold brew drop-off", holiday: false,
    origins: null, coldBrew: true, loafFlavors: false, setMenu: false,
    quantities: ["bottles"], addons: ["loaf", "cookies", "oat", "almond", "coconut", "water8", "water16"], menuBoardIncluded: false,
    recommendation: "Order a variety. Every destination has a place in our heart, and your team will find their favorite.",
    priceHint: "From $6.25 per bottle",
  },
  first: {
    id: "first", name: "First Class Flight", short: "Hot coffee, cold brew, and pastries", holiday: false,
    origins: [1, 2], coldBrew: true, loafFlavors: true, setMenu: false,
    quantities: ["c96", "c25", "bottles", "loaf"], addons: ["cookies", "oat", "almond", "coconut", "water8", "water16"], menuBoardIncluded: false,
    recommendation: "We have a reputation for converting non-coffee drinkers. Go 80/20 cold brew to hot for your group. For the hot option, our medium roast is the most balanced choice.",
    priceHint: "Built from carafes, bottles, and loaf",
  },
  charter: {
    id: "charter", name: "Private Charter Flight", short: "Full-service cold brew bar experience", holiday: false,
    origins: null, coldBrew: false, loafFlavors: false, setMenu: true,
    quantities: [], addons: ["hours", "favors", "loaf", "cookies", "water8", "water16"], menuBoardIncluded: true,
    recommendation: "Best for 75 or more passengers. Our flight attendants run the bar so your team can enjoy the event.",
    priceHint: "$7 per guest (75 min) + $250 service",
  },
  custom: {
    id: "custom", name: "Build Your Own", short: "A la carte: pick any items", holiday: false,
    origins: [0, 2], coldBrew: true, loafFlavors: true, setMenu: false,
    quantities: ["c96", "c25", "bottles", "loaf"], addons: ["cookies", "oat", "almond", "coconut", "water8", "water16"], menuBoardIncluded: false,
    recommendation: "Pick exactly what you need from our menu: hot coffee carafes, bottled cold brew, vegan loaf, cookies, plant milk, and water. Each item is priced on its own.",
    priceHint: "Priced per item",
  },
  h1: {
    id: "h1", name: "Holiday Hot Coffee and Pastries", short: "Serves 24 per package", holiday: true,
    origins: null, coldBrew: false, loafFlavors: true, setMenu: false,
    quantities: ["packs"], addons: ["cookies", "oat", "almond", "coconut", "water8", "water16"], menuBoardIncluded: false,
    recommendation: "One package for every 24 passengers. Great for office mornings and holiday open houses.",
    priceHint: "$192 per package",
  },
  h2: {
    id: "h2", name: "Holiday Cold Brew and Pastry", short: "One bottle and one pastry per guest", holiday: true,
    origins: null, coldBrew: true, loafFlavors: true, setMenu: false,
    quantities: [], addons: ["cookies", "oat", "almond", "coconut", "water8", "water16"], menuBoardIncluded: false,
    recommendation: "Every passenger gets a bottle of cold brew and a slice of vegan loaf. Simple, festive, and easy to hand out.",
    priceHint: "$10 per guest",
  },
  h3: {
    id: "h3", name: "Holiday Private Charter", short: "Full service holiday cold brew bar", holiday: true,
    origins: null, coldBrew: false, loafFlavors: false, setMenu: true,
    quantities: [], addons: ["hours", "favors", "cookies", "water8", "water16"], menuBoardIncluded: true,
    recommendation: "Best for holiday parties of 75 or more. Book before December 15 for priority scheduling.",
    priceHint: "$7 per guest (75 min) + $250 service",
  },
};

export const PACKAGE_ORDER: PackageId[] = ["economy", "business", "first", "charter", "custom", "h1", "h2", "h3"];

export function activePackages(): PackageId[] {
  return PACKAGE_ORDER.filter((id) => HOLIDAY_ENABLED || !PACKAGES[id].holiday);
}

/** Regions for grouping destinations on the landing page. Add an origin with region "asia" and the Asia group appears. */
export const REGIONS = [
  { id: "latin-america", name: "Latin America" },
  { id: "africa", name: "Africa" },
  { id: "asia", name: "Asia" },
] as const;
export type RegionId = (typeof REGIONS)[number]["id"];

export const ORIGINS = [
  { id: "ethiopia", region: "africa", name: "Ethiopia", detail: "Guji", notes: "Berries and tea" },
  { id: "el-salvador", region: "latin-america", name: "El Salvador", detail: "Bourbon", notes: "Blackberry, grape, caramel" },
  { id: "mexico", region: "latin-america", name: "Mexico", detail: "Catuai", notes: "Brown sugar, lime, dark chocolate" },
  { id: "colombia", region: "latin-america", name: "Colombia", detail: "Tabi", notes: "Floral, citrus, honey" },
  { id: "cameroon", region: "africa", name: "Cameroon", detail: "Longberry", notes: "Dark chocolate, spice, earthy finish" },
] as const;

export const COLD_BREW_FLAVORS = ["Black (no flavor)", "Cafe Da", "Cacao", "Cafe de Olla", "Cacao Blanco"] as const;
export const LOAF_FLAVORS = ["Sweet Plantain and Banana Nut", "Blueberry", "Lemon", "Seasonal"] as const;
/** Bottle photo and origin for each cold brew flavor (photos live in public/images/cold-brew/). */
export const COLD_BREW_INFO: Record<string, { img?: string; origin: string }> = {
  "Black (no flavor)": { img: "/images/cold-brew/black.jpg", origin: "Any origin, unflavored" },
  "Cafe Da": { img: "/images/cold-brew/cafe-da.jpg", origin: "Ethiopia" },
  "Cacao": { img: "/images/cold-brew/cacao.jpg", origin: "El Salvador" },
  "Cafe de Olla": { img: "/images/cold-brew/cafe-de-olla.jpg", origin: "Mexico" },
  "Cacao Blanco": { img: "/images/cold-brew/cacao-blanco.jpg", origin: "Nicaragua" },
};

export const COOKIE_FLAVORS = ["Mundo Cookie (pecans, chocolate chips, and toffee)", "Chocolate Chip", "Oatmeal Raisin", "Snickerdoodle"] as const;
/**
 * Private Charter bar menu. Every charter includes:
 * hot = one medium roast origin and one dark roast origin,
 * cold brew = two different origins,
 * three drink flavors and one tea from this list.
 * Anything beyond the included picks is an extra option at additional cost.
 */
export interface CharterDrink { id: string; name: string; kind: "coffee" | "tea"; desc: string; img: string }
export const CHARTER_DRINKS: CharterDrink[] = [
  { id: "cafe-da", name: "Cafe Da", kind: "coffee", img: "/images/charter/cafe-da.jpg",
    desc: "Our take on a vegan Vietnamese coffee made with vanilla syrup, oat milk, and a coconut condensed milk drizzle." },
  { id: "cafe-de-olla", name: "Cafe de Olla", kind: "coffee", img: "/images/charter/cafe-de-olla.jpg",
    desc: "Natural brown sugar and cinnamon syrup, oat milk, and a caramel drizzle." },
  { id: "cacao-blanco", name: "Cacao Blanco", kind: "coffee", img: "/images/charter/cacao-blanco.jpg",
    desc: "Our founder's favorite, made with white chocolate syrup, oat milk, coconut condensed milk, and a cacao drizzle." },
  { id: "cacao", name: "Cacao", kind: "coffee", img: "/images/charter/cacao.jpg",
    desc: "Natural chocolate syrup, oat milk, and our signature natural cacao drizzle." },
  { id: "caramelo", name: "Caramelo", kind: "coffee", img: "/images/charter/caramelo.jpg",
    desc: "Natural caramel syrup, oat milk, and a caramel drizzle." },
  { id: "japan-matcha", name: "Japan Matcha", kind: "tea", img: "/images/charter/japan-matcha.jpg",
    desc: "Our ceremonial grade matcha made with natural vanilla, oat milk, and a matcha flavored coconut condensed milk drizzle." },
  { id: "thailand-tea", name: "Thailand Tea", kind: "tea", img: "/images/charter/thailand-tea.jpg",
    desc: "Traditional Thai tea made with natural vanilla, oat milk, and a coconut condensed milk drizzle." },
];
/** What every charter includes. More than this is allowed and billed as extra options. */
export const CHARTER_INCLUDED = { coldOrigins: 2, coffees: 3, teas: 1 } as const;

// ---------- Roast and keg availability (edited by the team at /admin/menu, stored in D1) ----------
export type Roast = "light" | "medium" | "dark";
export const ROASTS: { id: Roast; label: string }[] = [
  { id: "light", label: "Light" },
  { id: "medium", label: "Medium" },
  { id: "dark", label: "Dark" },
];
export interface OriginAvailability { roasts: Roast[]; keg: boolean }
export type Availability = Record<string, OriginAvailability>;
/** Used until the team saves settings, and if the settings table cannot be read. */
export const DEFAULT_AVAILABILITY: Availability = {
  "ethiopia": { roasts: ["light"], keg: false },
  "el-salvador": { roasts: ["medium", "dark"], keg: true },
  "mexico": { roasts: ["medium", "dark"], keg: true },
  "colombia": { roasts: ["light"], keg: false },
  "cameroon": { roasts: ["light"], keg: false },
};

/** Clean any stored or submitted availability; origins it does not mention fall back to the defaults. */
export function normalizeAvailability(raw: any): Availability {
  const out: Availability = {};
  for (const o of ORIGINS) {
    const r = raw && typeof raw === "object" ? raw[o.id] : null;
    const d = DEFAULT_AVAILABILITY[o.id];
    out[o.id] = r && typeof r === "object"
      ? { roasts: ROASTS.map((x) => x.id).filter((x) => Array.isArray(r.roasts) && r.roasts.includes(x)), keg: Boolean(r.keg) }
      : { roasts: [...d.roasts], keg: d.keg };
  }
  return out;
}
/** Origins available in a given roast. */
export function originsWithRoast(av: Availability, roast: Roast): string[] {
  return ORIGINS.filter((o) => av[o.id]?.roasts.includes(roast)).map((o) => o.id);
}
/** Origins we brew hot at all (any roast). */
export function hotOrigins(av: Availability): string[] {
  return ORIGINS.filter((o) => (av[o.id]?.roasts.length ?? 0) > 0).map((o) => o.id);
}
export function kegOrigins(av: Availability): string[] {
  return ORIGINS.filter((o) => av[o.id]?.keg).map((o) => o.id);
}
/** Keg picks a charter needs: the included count, or fewer if fewer origins are on keg. */
export function kegPicksRequired(av: Availability): number {
  return Math.min(CHARTER_INCLUDED.coldOrigins, kegOrigins(av).length);
}
export function roastLabel(id: string): string {
  return ROASTS.find((r) => r.id === id)?.label ?? id;
}
export const HOT_ROASTS = [
  { id: "medium", label: "Medium roast" },
  { id: "dark", label: "Dark roast" },
] as const;

export interface CharterMenu { medium: string; dark: string; coldOrigins: string[]; coffees: string[]; teas: string[] }

/** Number of picks beyond what the charter includes. */
export function charterExtras(cm: CharterMenu | null | undefined): number {
  if (!cm) return 0;
  return Math.max(0, cm.coldOrigins.length - CHARTER_INCLUDED.coldOrigins)
    + Math.max(0, cm.coffees.length - CHARTER_INCLUDED.coffees)
    + Math.max(0, cm.teas.length - CHARTER_INCLUDED.teas);
}

/** Read a stored charter menu, including the earlier single tea shape. */
export function normalizeCharterMenu(raw: any): CharterMenu | null {
  if (!raw || typeof raw !== "object") return null;
  const arr = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);
  return {
    medium: String(raw.medium ?? ""), dark: String(raw.dark ?? ""),
    coldOrigins: arr(raw.coldOrigins), coffees: arr(raw.coffees),
    teas: raw.teas ? arr(raw.teas) : raw.tea ? [String(raw.tea)] : [],
  };
}

export function originLabel(id: string): string {
  const o = ORIGINS.find((x) => x.id === id);
  return o ? `${o.name} (${o.notes})` : id;
}

export function charterDrinkName(id: string): string {
  return CHARTER_DRINKS.find((d) => d.id === id)?.name ?? id;
}

export const ORG_TYPES: Record<OrgType, string> = {
  business: "Business",
  private: "Private event or home",
  wedding: "Wedding",
  nonprofit: "Nonprofit",
  school: "School or university",
  government: "Government agency",
  service: "Service workers",
  other: "Other",
};
/** Groups that get the 10% community discount. */
export const DISCOUNT_ORG_TYPES: OrgType[] = ["nonprofit", "school", "government", "service"];
export const discountEligible = (t: string): boolean => (DISCOUNT_ORG_TYPES as string[]).includes(t);

export const OCCASIONS = [
  "Team meeting", "Celebration", "Wedding", "Private party", "Holiday party", "Community event", "Brand activation", "Other",
] as const;

export const QTY_LABELS: Record<QtyKey, string> = {
  c96: "96 oz carafe",
  c25: "2.5 gallon dispenser",
  bottles: "Cold brew bottle",
  loaf: "Vegan loaf slice",
  packs: "Holiday package (serves 24)",
};

export const ADDON_LABELS: Record<AddonKey, string> = {
  hours: "Extra flight attendant hour",
  favors: "Cold brew favor",
  loaf: "Extra vegan loaf slice",
  cookies: "Cookie",
  oat: "Oat milk (32 oz carton)",
  water8: "Purified water, 8 oz bottles (24 pack)",
  water16: "Purified water, 16.8 oz bottles (24 pack)",
  almond: "Almond milk (32 oz carton)",
  coconut: "Coconut milk (32 oz carton)",
};

/** Budget ranges asked in step 2. maxCents drives the budget guidance; null = no ceiling / not sure. */
export const BUDGETS = [
  { id: "u300", label: "Under $300", maxCents: 30000 },
  { id: "300-600", label: "$300 to $600", maxCents: 60000 },
  { id: "600-1200", label: "$600 to $1,200", maxCents: 120000 },
  { id: "1200-2500", label: "$1,200 to $2,500", maxCents: 250000 },
  { id: "2500+", label: "$2,500+", maxCents: null },
  { id: "unsure", label: "Not sure yet", maxCents: null },
] as const;

export type BudgetId = (typeof BUDGETS)[number]["id"];

export function budgetById(id: string | null | undefined) {
  return BUDGETS.find((b) => b.id === id) ?? null;
}
