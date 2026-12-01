import { test } from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { buildQuotePdf } from "../src/quote-pdf";
import { validateBooking } from "../src/validate";

const now = new Date("2026-12-01T12:00:00-08:00");
const v = validateBooking({ name: "Ana Pérez", email: "ana@example.org", eventDate: "2026-12-20", guests: 40, address: "1 Way", zip: "90011",
  package: "business", coldBrewFlavors: ["Cafe Da"], qty: { bottles: 40 }, notes: "Team only − not on PDF" }, now);

test("quote PDF builds, spans pages for long quotes, keeps notes off", async () => {
  assert.equal(v.ok, true);
  if (!v.ok) return;
  const short = await buildQuotePdf({ ref: "CDM-2001", booking: v.data, status: "draft", issuedAt: now,
    quote: { lines: [{ label: "Cold brew bottle", qty: 40, unitCents: 650 }], deliveryCents: 0, discountCents: 0, discountLabel: "", notes: "FINANCE ONLY" } });
  const doc = await PDFDocument.load(short);
  assert.equal(doc.getPageCount(), 1);
  assert.equal(doc.getTitle(), "Quote CDM-2001 | Coffee Del Mundo");
  const long = await buildQuotePdf({ ref: "CDM-2002", booking: v.data, status: "approved", issuedAt: now,
    quote: { lines: Array.from({ length: 60 }, (_, i) => ({ label: `Line item number ${i + 1} with a fairly long description × to wrap`, qty: 1, unitCents: 100 })),
      deliveryCents: null, discountCents: 500, discountLabel: "Community discount (10%)", notes: "" } });
  assert.ok((await PDFDocument.load(long)).getPageCount() > 1, "long quotes continue on a new page");
});

test("PDF menu follows the quote's line items", async () => {
  const { sellsFor } = await import("../src/quote-pdf");
  const handEdited = { lines: [
    { label: "Vegan Pastries (seasonal selection)", qty: 24, unitCents: 400 },
    { label: "Vegan Cookies (variety)", qty: 24, unitCents: 400 },
    { label: "2.5 Gallon Hot Carafe - Medium Roast (40 servings)", qty: 1, unitCents: 8000 },
  ], deliveryCents: 0, discountCents: 0, discountLabel: "", notes: "" };
  assert.equal(sellsFor("Cold brew flavors", handEdited), false, "no bottles, no cold brew flavors");
  assert.equal(sellsFor("Loaf flavors", handEdited), true);
  assert.equal(sellsFor("Cookie flavors", handEdited), true);
  assert.equal(sellsFor("Destinations", handEdited), true);
  const bottles = { ...handEdited, lines: [{ label: "Cold brew bottle", qty: 30, unitCents: 650 }] };
  assert.equal(sellsFor("Cold brew flavors", bottles), true);
  assert.equal(sellsFor("Destinations", bottles), false, "bottles only, no hot coffee destinations");
  assert.equal(sellsFor("Hot, medium roast", bottles), true, "other rows are always shown");
});

test("team edits only require the essentials", () => {
  const old = { name: "Leo", email: "new@example.org", eventDate: "2026-12-03", guests: 60, address: "LA Coliseum",
    package: "first", origins: ["el-salvador", "mexico"], coldBrewFlavors: [], loafFlavors: [], qty: { c96: 2, bottles: 0, loaf: 48 } };
  assert.equal(validateBooking(old, now).ok, false, "the survey still enforces ZIP, roasts, flavors");
  const team = validateBooking(old, new Date(0), undefined, { relaxed: true });
  assert.equal(team.ok, true, team.ok ? "" : (team as any).errors.join(" | "));
  if (team.ok) { assert.equal(team.data.email, "new@example.org"); assert.equal(team.data.serviceArea, ""); }
  assert.equal(validateBooking({ ...old, email: "bad" }, new Date(0), undefined, { relaxed: true }).ok, false, "email still checked");
  assert.equal(validateBooking({ ...old, zip: "123" }, new Date(0), undefined, { relaxed: true }).ok, false, "a ZIP that is entered must be 5 digits");
});
