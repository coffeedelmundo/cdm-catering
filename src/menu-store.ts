// Roast and keg availability, edited at /admin/menu and stored in D1 (table origin_settings).

import { ORIGINS, normalizeAvailability, DEFAULT_AVAILABILITY, type Availability } from "./catalog";

export async function loadAvailability(db: D1Database): Promise<Availability> {
  try {
    const rows = (await db.prepare("SELECT origin_id, roasts, keg FROM origin_settings").all<{ origin_id: string; roasts: string; keg: number }>()).results;
    const raw: Record<string, unknown> = {};
    for (const r of rows) {
      let roasts: unknown = [];
      try { roasts = JSON.parse(r.roasts); } catch { /* treat as none */ }
      raw[r.origin_id] = { roasts, keg: Boolean(r.keg) };
    }
    return normalizeAvailability(raw);
  } catch (err) {
    console.error("Could not read origin_settings; using defaults", err);
    return normalizeAvailability(DEFAULT_AVAILABILITY);
  }
}

export async function saveAvailability(db: D1Database, av: Availability): Promise<void> {
  const now = new Date().toISOString();
  await db.batch(ORIGINS.map((o) => db.prepare(
    `INSERT INTO origin_settings (origin_id, roasts, keg, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(origin_id) DO UPDATE SET roasts = excluded.roasts, keg = excluded.keg, updated_at = excluded.updated_at`,
  ).bind(o.id, JSON.stringify(av[o.id].roasts), av[o.id].keg ? 1 : 0, now)));
}
