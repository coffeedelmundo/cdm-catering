import { test } from "node:test";
import assert from "node:assert/strict";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { IntakeSchema, buildDraft, dmarcPassed, senderAllowed, intakeSystemPrompt, type Intake } from "../src/intake";
import { DEFAULT_AVAILABILITY } from "../src/catalog";
import { intakeDraftReady, intakeFailed } from "../emails/intake-reply";

const now = new Date("2026-12-04T18:00:00Z");
const meta = { sender: "jon@coffeedelmundo.com", messageId: "<abc@mail.gmail.com>" };
const nulls = { c96: null, c25: null, bottles: null, loaf: null, packs: null };
const noAddons = { hours: null, favors: null, loaf: null, cookies: null, oat: null, almond: null, coconut: null, water8: null, water16: null };

function intake(over: Partial<Intake> = {}): Intake {
  return {
    instructed: true,
    instructionSummary: "Please quote this",
    client: { name: "Maria Lopez", email: "maria@example.org", ccEmails: [], phone: "323-555-0100", organization: "Eastside Arts", orgType: "nonprofit" },
    event: { eventDate: "2026-12-18", arrivalTime: "09:00", guests: 40, address: "123 Main St, Los Angeles, CA", zip: "90011", occasion: "Team meeting" },
    package: "economy",
    origins: ["mexico"], originRoasts: [{ origin: "mexico", roast: "medium" }],
    coldBrewFlavors: [], loafFlavors: [], cookieFlavors: [], charterMenu: null,
    quantities: { ...nulls }, addons: { ...noAddons }, menuBoard: false,
    clientNotes: "", assumptions: [],
    ...over,
  };
}

test("only Cloudflare's own DMARC pass counts", () => {
  assert.equal(dmarcPassed([{ key: "authentication-results", value: "mx.cloudflare.net; spf=pass; dkim=pass; dmarc=pass" }]), true);
  assert.equal(dmarcPassed([{ key: "authentication-results", value: "mx.cloudflare.net; spf=pass; dkim=fail; dmarc=fail" }]), false);
  // A sender-written header that comes after Cloudflare's is never read.
  assert.equal(dmarcPassed([
    { key: "authentication-results", value: "mx.cloudflare.net; spf=fail; dmarc=fail" },
    { key: "authentication-results", value: "mx.cloudflare.net; dmarc=pass" },
  ]), false);
  assert.equal(dmarcPassed([{ key: "authentication-results", value: "evil.example; dmarc=pass" }]), false);
  assert.equal(dmarcPassed([]), false);
});

test("sender allowlist is exact and case insensitive", () => {
  assert.equal(senderAllowed("Jon@CoffeeDelMundo.com", ["jon@coffeedelmundo.com"]), true);
  assert.equal(senderAllowed("jon@coffeedelmundo.com.evil.io", ["jon@coffeedelmundo.com"]), false);
  assert.equal(senderAllowed("", ["jon@coffeedelmundo.com"]), false);
});

test("schema converts to a structured output format", () => {
  assert.doesNotThrow(() => betaZodOutputFormat(IntakeSchema));
  assert.match(intakeSystemPrompt(), /hello@fuelyourmundo\.com/);
});

test("fills the survey's standard quantities and reprices like the survey", () => {
  const d = buildDraft(intake(), meta, now, DEFAULT_AVAILABILITY);
  assert.ok(d.ok);
  if (!d.ok) return;
  assert.equal(d.booking.qty.c25, 1); // 40 guests: one 2.5 gallon dispenser
  assert.equal(d.booking.package, "economy");
  assert.ok(d.est.discountApplies); // nonprofit
  assert.match(d.booking.sourcePage, /^Email from jon@coffeedelmundo\.com/);
  assert.ok(d.filled.some((f) => f.includes("standard amounts")));
});

test("keeps amounts the email named", () => {
  const d = buildDraft(intake({ package: "custom", quantities: { ...nulls, c25: 1, bottles: 30 } }), meta, now, DEFAULT_AVAILABILITY);
  assert.ok(d.ok);
  if (d.ok) { assert.equal(d.booking.qty.c25, 1); assert.equal(d.booking.qty.bottles, 30); }
});

test("recommends a flight from the guest count when none is named", () => {
  const d = buildDraft(intake({ package: null, event: { ...intake().event, guests: 100, occasion: "Celebration" } }), meta, now, DEFAULT_AVAILABILITY);
  assert.ok(d.ok);
  if (d.ok) assert.equal(d.booking.package, "charter");
});

test("refuses when the essentials are missing or the date has passed", () => {
  const noEmail = buildDraft(intake({ client: { ...intake().client, email: null } }), meta, now, DEFAULT_AVAILABILITY);
  assert.equal(noEmail.ok, false);
  const past = buildDraft(intake({ event: { ...intake().event, eventDate: "2026-11-01" } }), meta, now, DEFAULT_AVAILABILITY);
  assert.equal(past.ok, false);
  if (!past.ok) assert.ok(past.errors.some((e) => e.includes("past")));
});

test("reply emails render", () => {
  const d = buildDraft(intake(), meta, now, DEFAULT_AVAILABILITY);
  assert.ok(d.ok);
  if (!d.ok) return;
  const m = intakeDraftReady(
    { ref: "CDM-1042", id: 42, createdAt: now.toISOString(), booking: d.booking, est: d.est, reviewUrl: "https://fuelyourmundo.com/quote?ref=CDM-1042&t=x" },
    { asked: "Quote <this>", assumptions: ["Year assumed 2026"], filled: d.filled, attachments: ["menu.pdf"] },
  );
  assert.match(m.subject, /^Draft quote ready CDM-1042/);
  assert.match(m.html, /not<\/strong> been emailed/);
  assert.match(m.html, /Quote &lt;this&gt;/); // escaped
  assert.match(m.text, /menu\.pdf/);
  const f = intakeFailed("Lunch for 30", "Missing details:", ["A valid email is required."]);
  assert.match(f.subject, /Could not create a quote: Lunch for 30/);
});
