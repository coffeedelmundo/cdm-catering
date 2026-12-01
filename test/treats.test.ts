import { test } from "node:test";
import assert from "node:assert/strict";
import { treatMixFor, splitTreats, startingQuantities, startingAddons, estimate, bottleRate } from "../src/pricing";

const base = { orgType: "business" as const, qty: {}, addons: {}, menuBoard: false };

test("treat mix by arrival time", () => {
  assert.equal(treatMixFor("09:30"), "pastries");
  assert.equal(treatMixFor("10:59"), "pastries");
  assert.equal(treatMixFor("11:00"), "mixed");
  assert.equal(treatMixFor("15:00"), "mixed");
  assert.equal(treatMixFor("15:01"), "cookies");
  assert.equal(treatMixFor(""), null);
});

test("split treats", () => {
  assert.deepEqual(splitTreats(60, "09:00"), { loaf: 60, cookies: 0 });
  assert.deepEqual(splitTreats(50, "09:00"), { loaf: 54, cookies: 0 }, "pastries round up to sixes");
  assert.deepEqual(splitTreats(60, "12:00"), { loaf: 30, cookies: 30 });
  assert.deepEqual(splitTreats(50, "12:00"), { loaf: 30, cookies: 20 });
  assert.deepEqual(splitTreats(60, "17:00"), { loaf: 0, cookies: 60 });
  assert.deepEqual(splitTreats(60, ""), { loaf: 60, cookies: 0 }, "no time: pastries");
});

test("First Class starts with treats split by time", () => {
  assert.equal(startingQuantities("first", 60, "17:00").loaf, 0);
  assert.equal(startingAddons("first", 60, "17:00").cookies, 60);
  assert.equal(startingQuantities("first", 60, "12:00").loaf, 30);
  assert.equal(startingAddons("first", 60, "12:00").cookies, 30);
  assert.equal(startingAddons("economy", 60, "17:00").cookies, 0);
});

test("cookies are $4 and First Class can have zero loaf", () => {
  const e = estimate({ ...base, package: "first", guests: 60, qty: { c96: 3, bottles: 30, loaf: 0 }, addons: { cookies: 60 } });
  assert.equal(e.subtotalCents, 3 * 2700 + 30 * 650 + 60 * 400);
  assert.equal(e.lines.some((l) => l.label.includes("loaf")), false);
  const econ = estimate({ ...base, package: "economy", guests: 20, qty: { c96: 2 }, addons: { cookies: 20 } });
  assert.equal(econ.totalCents, 5400 + 8000 + 1500, "$134 is under $150, so $15 delivery");
});

test("cold brew favors follow bottle tiers", () => {
  assert.equal(bottleRate(10), 650);
  const c = estimate({ ...base, package: "charter", guests: 100, addons: { favors: 100 } });
  assert.equal(c.lines.find((l) => l.label === "Cold brew favor")?.unitCents, 625);
  const c2 = estimate({ ...base, package: "charter", guests: 250 - 60, addons: { favors: 250 } });
  assert.equal(c2.lines.find((l) => l.label === "Cold brew favor")?.unitCents, 600);
  const h3 = estimate({ ...base, package: "h3", guests: 75, addons: { favors: 30, cookies: 75 } });
  assert.equal(h3.totalCents, 77500 + 30 * 650 + 75 * 400);
});
