// POST /api/lead
// Saves the passenger's contact details as soon as they finish step 1, so a lead is kept
// even if they never submit the full survey. No emails are sent from here.
// Body: { email, name?, organization?, phone?, orgType?, budget?, guests?, eventDate?, sourcePage? }

import { ORG_TYPES, budgetById } from "../../src/catalog";

interface Env {
  DB: D1Database;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (Number(request.headers.get("content-length") ?? 0) > 4000) return json({ ok: false }, 413);
  let body: any;
  try { body = await request.json(); } catch { return json({ ok: false }, 400); }
  const email = str(body?.email, 200).toLowerCase();
  if (!EMAIL_RE.test(email)) return json({ ok: false, error: "A valid email is required." }, 400);

  const now = new Date().toISOString();
  const guests = Math.floor(Number(body.guests));
  const eventDate = /^\d{4}-\d{2}-\d{2}$/.test(String(body.eventDate ?? "")) ? body.eventDate : null;
  // One row per email. Later visits fill in anything new without wiping what we already have.
  await env.DB.prepare(
    `INSERT INTO leads (email, name, organization, phone, org_type, budget, guests, event_date, source_page, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET
       name = COALESCE(NULLIF(excluded.name, ''), leads.name),
       organization = COALESCE(NULLIF(excluded.organization, ''), leads.organization),
       phone = COALESCE(NULLIF(excluded.phone, ''), leads.phone),
       org_type = COALESCE(excluded.org_type, leads.org_type),
       budget = COALESCE(excluded.budget, leads.budget),
       guests = COALESCE(excluded.guests, leads.guests),
       event_date = COALESCE(excluded.event_date, leads.event_date),
       updated_at = excluded.updated_at`,
  ).bind(
    email, str(body.name, 120), str(body.organization, 160), str(body.phone, 40),
    Object.keys(ORG_TYPES).includes(body.orgType) ? body.orgType : null,
    budgetById(body.budget) ? body.budget : null,
    Number.isFinite(guests) && guests > 0 && guests <= 10000 ? guests : null,
    eventDate, str(body.sourcePage, 300), now, now,
  ).run();
  return json({ ok: true });
};
