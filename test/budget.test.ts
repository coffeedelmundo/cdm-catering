import { test } from "node:test";
import assert from "node:assert/strict";
import { recommendForBudget, packageStartEstimate, fitsBudget } from "../src/pricing";
import { budgetById } from "../src/catalog";

test("no budget ceiling keeps the guest-based recommendation", () => {
  assert.equal(recommendForBudget(100, "Team meeting", true, "business", null).recommended, "charter");
  assert.equal(recommendForBudget(30, "Holiday party", true, "business", null).recommended, "h2");
});

test("budget steps down a tier at a time", () => {
  // 100 guests: charter $950, first $868 (5 carafes, 50 bottles, 102 loaf), business $625, economy $240
  assert.equal(recommendForBudget(100, "Team meeting", true, "business", 120000).recommended, "charter");
  assert.equal(recommendForBudget(100, "Team meeting", true, "business", 60000).recommended, "economy");
  assert.equal(recommendForBudget(100, "Team meeting", true, "business", 70000).recommended, "business");
  const tight = recommendForBudget(100, "Team meeting", true, "business", 10000);
  assert.equal(tight.recommended, "economy");
  assert.equal(tight.overBudget, true);
});

test("community discount counts toward the budget", () => {
  // Charter 100 guests: $950, or $855 with the 10% discount. First Class is higher with new bottle prices.
  assert.equal(recommendForBudget(100, "", true, "business", 90000).recommended, "business");
  assert.equal(recommendForBudget(100, "", true, "nonprofit", 90000).recommended, "charter");
});

test("holiday parties step down through holiday packages", () => {
  // 30 guests: h2 $300 (+ delivery quoted), h1 2 packs $384
  assert.equal(recommendForBudget(30, "Holiday party", true, "business", 30000).recommended, "h2");
  assert.equal(recommendForBudget(30, "Holiday party", true, "business", 25000).recommended, "economy");
});

test("custom quotes only fit an open budget", () => {
  const est = packageStartEstimate("charter", 250, "business");
  assert.equal(est.customQuote, true);
  assert.equal(fitsBudget(est, null), true);
  assert.equal(fitsBudget(est, 250000), false);
  assert.equal(budgetById("2500+")?.maxCents, null);
  assert.equal(budgetById("nope"), null);
});
