-- Roast and keg availability per origin, edited at /admin/menu.
CREATE TABLE IF NOT EXISTS origin_settings (
  origin_id TEXT PRIMARY KEY,
  roasts TEXT NOT NULL DEFAULT '[]',   -- JSON array of light, medium, dark
  keg INTEGER NOT NULL DEFAULT 0,      -- 1 when on cold brew keg for charters
  updated_at TEXT
);
INSERT OR IGNORE INTO origin_settings (origin_id, roasts, keg) VALUES
  ('ethiopia', '["light"]', 0),
  ('el-salvador', '["medium","dark"]', 1),
  ('mexico', '["medium","dark"]', 1),
  ('colombia', '["light"]', 0),
  ('cameroon', '["light"]', 0);

-- Roast chosen for each origin on Economy and First Class bookings (JSON object).
ALTER TABLE bookings ADD COLUMN origin_roasts TEXT;
