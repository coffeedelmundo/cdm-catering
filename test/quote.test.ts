import { test } from "node:test";
import assert from "node:assert/strict";
import { estimate } from "../src/pricing";
import { draftFromEstimate, quoteTotals, sanitizeQuote } from "../src/quote";
import { signRef, verifyRef, addressList } from "../src/sign";

const base = { orgType: "nonprofit" as const, qty: {}, addons: {}, menuBoard: false };

test("draft quote matches the estimate", () => {
  const est = estimate({ ...base, package: "charter", guests: 100 });
  const q = draftFromEstimate(est, "Nonprofit");
  const t = quoteTotals(q);
  assert.equal(t.subtotalCents, est.subtotalCents);
  assert.equal(t.totalCents, est.totalCents);
  assert.equal(q.discountLabel, "Community discount (10%, Nonprofit)");
});

test("draft quote carries the delivery fee", () => {
  const small = draftFromEstimate(estimate({ ...base, orgType: "business", package: "h2", guests: 10 }), "Business");
  assert.equal(small.deliveryCents, 2500);
  assert.equal(quoteTotals(small).totalCents, 10000 + 2500);
  const big = draftFromEstimate(estimate({ ...base, orgType: "business", package: "h2", guests: 30 }), "Business");
  assert.equal(big.deliveryCents, 0);
});

test("sanitize cleans edited input", () => {
  const q = sanitizeQuote({ lines: [{ label: " Bottles ", qty: "10", unit: "6.5" }, { label: "", qty: 1, unit: 5 }, { label: "Zero", qty: 0, unit: 9 }],
    discount: "-5", delivery: "25", discountLabel: "x", notes: "n" })!;
  assert.deepEqual(q.lines, [{ label: "Bottles", qty: 10, unitCents: 650 }]);
  assert.equal(q.discountCents, 0);
  assert.equal(quoteTotals(q).totalCents, 6500 + 2500);
  assert.equal(sanitizeQuote({ lines: [], delivery: "" })!.deliveryCents, null);
});

test("signed links", async () => {
  const t = await signRef("CDM-1001", "secret");
  assert.equal(await verifyRef("CDM-1001", t, "secret"), true);
  assert.equal(await verifyRef("CDM-1002", t, "secret"), false);
  assert.equal(await verifyRef("CDM-1001", t, "other"), false);
  assert.deepEqual(addressList("a@x.com, b@x.com"), ["a@x.com", "b@x.com"]);
});
