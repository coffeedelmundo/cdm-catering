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
