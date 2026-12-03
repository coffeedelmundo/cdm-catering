import { test } from "node:test";
import assert from "node:assert/strict";
import { estimate, startingQuantities, recommendedPackage, bottleRate, money } from "../src/pricing";
import { validateBooking } from "../src/validate";
import { serviceArea, serviceAreaFlag } from "../src/service-area";
import { charterExtras, normalizeCharterMenu, DEFAULT_AVAILABILITY } from "../src/catalog";

const base = { orgType: "business" as const, qty: {}, addons: {}, menuBoard: false };

test("charter check values", () => {
  assert.equal(estimate({ ...base, package: "charter", guests: 75 }).totalCents, 77500);
  assert.equal(estimate({ ...base, package: "charter", guests: 100 }).totalCents, 95000);
  assert.equal(estimate({ ...base, package: "charter", guests: 150 }).totalCents, 130000);
  assert.equal(estimate({ ...base, package: "charter", guests: 20 }).totalCents, 77500, "75 guest minimum");
  assert.equal(estimate({ ...base, package: "h3", guests: 100 }).totalCents, 95000);
  const big = estimate({ ...base, package: "charter", guests: 200 });
  assert.equal(big.customQuote, true);
  assert.equal(big.totalLabel, "Custom quote");
});

test("economy delivery", () => {
  const one = estimate({ ...base, package: "economy", guests: 10, qty: { c96: 1 } });
  assert.equal(one.totalCents, 2700 + 1500);
  assert.equal(one.deliveryStored, "$15.00");
  const under = estimate({ ...base, package: "economy", guests: 60, qty: { c96: 5 } });
  assert.equal(under.deliveryStored, "$15.00", "$135 is under $150");
  const at = estimate({ ...base, package: "economy", guests: 80, qty: { c25: 2 } });
  assert.equal(at.subtotalCents, 16000);
  assert.equal(at.deliveryStored, "Free", "$160 is free");
});

test("business tiers apply to the whole order", () => {
  assert.equal(bottleRate(50), 650);
  assert.equal(bottleRate(51), 625);
  assert.equal(bottleRate(200), 625);
  assert.equal(bottleRate(201), 600);
  assert.equal(estimate({ ...base, package: "business", guests: 60, qty: { bottles: 60 } }).totalCents, 60 * 625);
  const small = estimate({ ...base, package: "business", guests: 10, qty: { bottles: 10 } });
  assert.equal(small.totalCents, 10 * 650 + 1500);
  assert.equal(estimate({ ...base, package: "business", guests: 24, qty: { bottles: 24 } }).deliveryStored, "Free", "24 bottles is $156");
});

test("first class delivery threshold", () => {
  const under = estimate({ ...base, package: "first", guests: 6, qty: { c96: 1, bottles: 5, loaf: 6 } });
  assert.equal(under.subtotalCents, 2700 + 5 * 650 + 6 * 400);
  assert.equal(under.deliveryStored, "$15.00");
  const over = estimate({ ...base, package: "first", guests: 30, qty: { c96: 1, bottles: 24, loaf: 30 } });
  assert.equal(over.delivery.kind, "Free");
});

test("first class loaf snaps to steps of 6", () => {
  const e = estimate({ ...base, package: "first", guests: 10, qty: { bottles: 8, loaf: 7 } });
  assert.equal(e.lines.find((l) => l.label.includes("loaf"))?.qty, 12);
});

test("community discount is 10% of subtotal, before delivery, to the cent", () => {
  const e = estimate({ ...base, orgType: "school", package: "economy", guests: 5, qty: { c96: 1 }, addons: { loaf: 3 } });
  // 27 + 3 × 4.00 = 39.00 → discount 3.90, delivery 15
  assert.equal(e.subtotalCents, 3900);
  assert.equal(e.discountCents, 390);
  assert.equal(e.totalCents, 3900 - 390 + 1500);
});

test("add-ons and menu board only where allowed", () => {
  const c = estimate({ ...base, package: "charter", guests: 75, addons: { hours: 2, favors: 10, loaf: 6 }, menuBoard: true });
  assert.equal(c.totalCents, 77500 + 6000 + 10 * 650 + 6 * 400, "favors follow bottle tiers; charter menu board is included");
  const h3 = estimate({ ...base, package: "h3", guests: 75, addons: { loaf: 6 } });
  assert.equal(h3.totalCents, 77500, "h3 has no loaf add-on");
  const e = estimate({ ...base, package: "economy", guests: 24, qty: { c96: 2 }, menuBoard: true });
  assert.equal(e.totalCents, 5400 + 7500 + 1500, "$129 is under $150");
});

test("holiday packages", () => {
  assert.equal(estimate({ ...base, package: "h1", guests: 30, qty: { packs: 2 } }).subtotalCents, 38400);
  const h2 = estimate({ ...base, package: "h2", guests: 40 });
  assert.equal(h2.subtotalCents, 40000);
  assert.equal(h2.deliveryStored, "Free");
  assert.equal(estimate({ ...base, package: "h2", guests: 10 }).deliveryStored, "$15.00");
  assert.equal(estimate({ ...base, package: "charter", guests: 75 }).deliveryStored, "Included");
});

test("starting quantities", () => {
  assert.deepEqual(startingQuantities("economy", 10), { c96: 2, c25: 0, bottles: 0, loaf: 0, packs: 0 });
  assert.deepEqual(startingQuantities("economy", 30), { c96: 3, c25: 0, bottles: 0, loaf: 0, packs: 0 });
  assert.deepEqual(startingQuantities("economy", 81), { c96: 0, c25: 3, bottles: 0, loaf: 0, packs: 0 });
  assert.equal(startingQuantities("business", 4).bottles, 10);
  assert.deepEqual(startingQuantities("first", 50), { c96: 3, c25: 0, bottles: 25, loaf: 54, packs: 0 }, "50/50 split");
  assert.equal(startingQuantities("h1", 50).packs, 3);
});

test("recommended package", () => {
  assert.equal(recommendedPackage(80, "Holiday party", true), "h3");
  assert.equal(recommendedPackage(30, "Holiday party", true), "h2");
  assert.equal(recommendedPackage(10, "Holiday party", true), "h1");
  assert.equal(recommendedPackage(80, "Team meeting", true), "charter");
  assert.equal(recommendedPackage(25, "", true), "first");
  assert.equal(recommendedPackage(5, "", true), "economy");
  assert.equal(recommendedPackage(80, "Holiday party", false), "charter");
});

test("money formatting", () => {
  assert.equal(money(130000), "$1,300.00");
});

test("validation rejects bad input and ignores browser totals", () => {
  const now = new Date("2026-11-30T20:00:00Z");
  const good = {
    name: "Ana Diaz", email: "ana@example.org", orgType: "nonprofit", eventDate: "2026-12-10",
    guests: 80, address: "123 Main St", zip: "90011", package: "charter",
    charterMenu: { medium: "el-salvador", dark: "mexico", coldOrigins: ["el-salvador", "mexico"], coffees: ["cafe-da", "cacao", "caramelo"], teas: ["japan-matcha"] },
    total: 1, subtotal: 1,
  };
  const ok = validateBooking(good, now);
  assert.equal(ok.ok, true);
  assert.equal(validateBooking({ ...good, charterMenu: { ...good.charterMenu, coffees: ["cafe-da", "cacao"] } }, now).ok, false, "needs 3 flavors");
  assert.equal(validateBooking({ ...good, charterMenu: { ...good.charterMenu, teas: [] } }, now).ok, false, "needs a tea");
  assert.equal(validateBooking({ ...good, charterMenu: { ...good.charterMenu, coffees: ["cafe-da", "cacao", "japan-matcha"] } }, now).ok, false, "tea is not a coffee flavor");
  assert.equal(validateBooking({ ...good, charterMenu: { ...good.charterMenu, coldOrigins: ["mexico", "mexico"] } }, now).ok, false, "cold brew origins must differ");
  assert.equal(validateBooking({ ...good, charterMenu: { ...good.charterMenu, medium: "ethiopia" } }, now).ok, false, "charter medium roast must be an origin we have in medium");
  const custom = { ...DEFAULT_AVAILABILITY, ethiopia: { roasts: ["medium"], keg: true } } as any;
  assert.equal(validateBooking({ ...good, charterMenu: { ...good.charterMenu, medium: "ethiopia", coldOrigins: ["ethiopia", "mexico"] } }, now, custom).ok, true, "admin settings change what charters can pick");
  const econ = { ...good, package: "economy", origins: ["ethiopia"], qty: { c96: 2 }, charterMenu: null };
  assert.equal(validateBooking(econ, now).ok, false, "economy needs a roast");
  assert.equal(validateBooking({ ...econ, originRoasts: { ethiopia: "dark" } }, now).ok, false, "roast must be available");
  const econOk = validateBooking({ ...econ, originRoasts: { ethiopia: "light" } }, now);
  assert.equal(econOk.ok, true, "available roast accepted");
  if (econOk.ok) assert.deepEqual(econOk.data.originRoasts, { ethiopia: "light" });
  const extra = validateBooking({ ...good, charterMenu: { ...good.charterMenu, coffees: ["cafe-da", "cacao", "caramelo", "cacao-blanco"], teas: ["japan-matcha", "thailand-tea"] } }, now);
  assert.equal(extra.ok, true, "extra picks are allowed");
  if (extra.ok) assert.equal(charterExtras(extra.data.charterMenu), 2);
  assert.equal(validateBooking({ ...good, charterMenu: { ...good.charterMenu, dark: "" } }, now).ok, false, "needs dark roast");
  assert.equal(validateBooking({ ...good, email: "nope" }, now).ok, false);
  assert.equal(validateBooking({ ...good, eventDate: "2026-11-01" }, now).ok, false);
  assert.equal(validateBooking({ ...good, package: "economy", origins: ["ethiopia"], qty: {} }, now).ok, false);
  assert.equal(validateBooking({ ...good, package: "business", origins: [], qty: { bottles: 20 } }, now).ok, false, "needs flavor");
});

test("new bottle tiers apply to First Class bottles too", () => {
  const e = estimate({ ...base, package: "first", guests: 200, qty: { c96: 9, bottles: 100, loaf: 204 } });
  assert.equal(e.lines.find((l) => l.label === "Cold brew bottle")?.unitCents, 625);
  const big = estimate({ ...base, package: "business", guests: 300, qty: { bottles: 300 } });
  assert.equal(big.totalCents, 300 * 600);
});

test("old stored charter menus still read", () => {
  const cm = normalizeCharterMenu({ medium: "ethiopia", dark: "mexico", coffees: ["cafe-da"], tea: "japan-matcha" });
  assert.deepEqual(cm?.teas, ["japan-matcha"]);
  assert.deepEqual(cm?.coldOrigins, []);
});

test("plant milk cartons are $4.50 each, not on charters", () => {
  const e = estimate({ package: "economy", guests: 12, orgType: "business", qty: { c96: 2 }, addons: { oat: 2, almond: 1, coconut: 1 }, menuBoard: false });
  assert.equal(e.subtotalCents, 2 * 2700 + 4 * 450);
  const c = estimate({ package: "charter", guests: 75, orgType: "business", qty: {}, addons: { oat: 3 }, menuBoard: false });
  assert.equal(c.subtotalCents, 77500, "charter ignores milk cartons");
});

test("free oat milk with carafes", () => {
  const e = estimate({ package: "economy", guests: 60, orgType: "business", qty: { c96: 5, c25: 1 }, addons: { oat: 1 }, menuBoard: false });
  const free = e.lines.find((l) => l.included);
  assert.equal(free?.qty, 3, "floor(5/2) + 1");
  assert.equal(e.subtotalCents, 5 * 2700 + 8000 + 450, "free cartons cost nothing; paid ones still add");
  const one = estimate({ package: "first", guests: 6, orgType: "business", qty: { c96: 1, bottles: 3 }, addons: {}, menuBoard: false });
  assert.equal(one.lines.some((l) => l.included), false, "one carafe earns none");
  const biz = estimate({ package: "business", guests: 20, orgType: "business", qty: { bottles: 20 }, addons: {}, menuBoard: false });
  assert.equal(biz.lines.some((l) => l.included), false);
});

test("community discount only for nonprofit, school, government, service", () => {
  const run = (orgType: any) => estimate({ package: "economy", guests: 12, orgType, qty: { c96: 2 }, addons: {}, menuBoard: false }).discountApplies;
  for (const t of ["nonprofit", "school", "government", "service"]) assert.equal(run(t), true, t);
  for (const t of ["business", "private", "wedding", "other"]) assert.equal(run(t), false, t);
});

test("service area by ZIP: flag, never block", () => {
  assert.equal(serviceArea("90011"), "la", "South Central");
  assert.equal(serviceArea("90802"), "la", "Long Beach");
  assert.equal(serviceArea("93550"), "la", "Palmdale");
  assert.equal(serviceArea("91361"), "border", "Westlake Village is split with Ventura County");
  assert.equal(serviceArea("92602"), "outside", "Irvine");
  assert.equal(serviceArea("94103"), "outside", "San Francisco");
  const now = new Date("2026-12-01T12:00:00-08:00");
  const base = { name: "A", email: "a@example.org", eventDate: "2026-12-20", guests: 20, address: "1 Way", package: "business", coldBrewFlavors: ["Cafe Da"], qty: { bottles: 20 } };
  assert.equal(validateBooking({ ...base }, now).ok, false, "ZIP is required");
  const irvine = validateBooking({ ...base, zip: "92602" }, now);
  assert.equal(irvine.ok, true, "outside LA County can still submit");
  if (irvine.ok) assert.equal(irvine.data.serviceArea, "outside");
  assert.equal(serviceAreaFlag("outside"), "Outside LA County: verify location and travel");
  assert.equal(serviceAreaFlag("la"), "");
});

test("CC emails: parsed, deduped, capped, checked", async () => {
  const { parseCcEmails } = await import("../src/validate");
  assert.deepEqual(parseCcEmails("AP@Co.com, boss@co.com; ap@co.com  main@co.com", "main@co.com").list, ["ap@co.com", "boss@co.com"]);
  assert.deepEqual(parseCcEmails("good@co.com, nope").bad, ["nope"]);
  const now = new Date("2026-12-01T12:00:00-08:00");
  const base = { name: "A", email: "a@example.org", eventDate: "2026-12-20", guests: 20, address: "1 Way", zip: "90011", package: "business", coldBrewFlavors: ["Cafe Da"], qty: { bottles: 20 } };
  const ok = validateBooking({ ...base, ccEmails: "ap@example.org, boss@example.org" }, now);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.deepEqual(ok.data.ccEmails, ["ap@example.org", "boss@example.org"]);
  assert.equal(validateBooking({ ...base, ccEmails: "ap@example" }, now).ok, false, "bad CC rejected");
  assert.equal(validateBooking({ ...base, ccEmails: "a1@x.com,a2@x.com,a3@x.com,a4@x.com,a5@x.com,a6@x.com" }, now).ok, false, "max 5");
  assert.equal(validateBooking({ ...base }, now).ok, true, "CC is optional");
});

test("purified water: $12 per 24 pack of 8 oz, $36 per 24 pack of 16.8 oz, on every flight", () => {
  const e = estimate({ package: "business", guests: 50, orgType: "business", qty: { bottles: 50 }, addons: { water8: 2, water16: 1 }, menuBoard: false });
  assert.equal(e.subtotalCents, 50 * 650 + 2 * 1200 + 3600);
  const c = estimate({ package: "charter", guests: 75, orgType: "business", qty: {}, addons: { water16: 2 }, menuBoard: false });
  assert.equal(c.subtotalCents, 77500 + 7200, "charters can add water too");
});

test("Build Your Own: a la carte pricing and only what the order needs", async () => {
  const { flightNeeds } = await import("../src/pricing");
  const e = estimate({ package: "custom", guests: 70, orgType: "business", qty: { c25: 1, bottles: 30 }, addons: {}, menuBoard: false });
  assert.equal(e.subtotalCents, 8000 + 30 * 650, "1 dispenser + 30 bottles");
  assert.equal(e.lines.find((l) => l.included)?.qty, 1, "free oat milk with the dispenser");
  assert.equal(e.deliveryStored, "Free");
  assert.deepEqual(flightNeeds("custom", { c25: 1, bottles: 30 }), { origins: [1, 2], coldBrew: true, loafFlavors: false });
  assert.deepEqual(flightNeeds("custom", { bottles: 30 }), { origins: null, coldBrew: true, loafFlavors: false });
  const now = new Date("2026-12-03T12:00:00-08:00");
  const base = { name: "A", email: "a@example.org", eventDate: "2026-12-20", guests: 70, address: "1 Way", zip: "90011", package: "custom" };
  assert.equal(validateBooking({ ...base, qty: { c25: 1, bottles: 30 }, coldBrewFlavors: ["Cacao"] }, now).ok, false, "hot coffee needs a destination");
  const ok = validateBooking({ ...base, qty: { c25: 1, bottles: 30 }, coldBrewFlavors: ["Cacao"], origins: ["mexico"], originRoasts: { mexico: "dark" }, loafFlavors: ["Lemon"] }, now);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.deepEqual(ok.data.loafFlavors, [], "loaf flavors dropped when no loaf is ordered");
  assert.equal(validateBooking({ ...base, qty: {} }, now).ok, false, "empty order rejected");
  assert.equal(validateBooking({ ...base, qty: {}, addons: { water16: 2 } }, now).ok, true, "water only is fine");
});
