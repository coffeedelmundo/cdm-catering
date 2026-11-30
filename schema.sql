CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT UNIQUE NOT NULL,              -- CDM-####
  created_at TEXT NOT NULL,              -- ISO timestamp
  status TEXT NOT NULL DEFAULT 'new',    -- new, confirmed, completed, cancelled
  source_page TEXT,
  name TEXT NOT NULL,
  organization TEXT,
  org_type TEXT NOT NULL,                -- business, nonprofit, school, service
  email TEXT NOT NULL,
  phone TEXT,
  event_date TEXT NOT NULL,
  arrival_time TEXT,
  address TEXT NOT NULL,
  guests INTEGER NOT NULL,
  event_type TEXT,
  package TEXT NOT NULL,                 -- economy, business, first, charter, h1, h2, h3
  origins TEXT,                          -- JSON array
  cold_brew_flavors TEXT,                -- JSON array
  loaf_flavors TEXT,                     -- JSON array
  qty_c96 INTEGER DEFAULT 0,
  qty_c25 INTEGER DEFAULT 0,
  qty_bottles INTEGER DEFAULT 0,
  qty_loaf INTEGER DEFAULT 0,
  qty_packs INTEGER DEFAULT 0,
  addon_hours INTEGER DEFAULT 0,
  addon_favors INTEGER DEFAULT 0,
  addon_loaf INTEGER DEFAULT 0,
  menu_board INTEGER DEFAULT 0,
  notes TEXT,
  subtotal REAL,
  discount REAL,
  delivery TEXT,                         -- amount, "Free", "Included", or "Quoted"
  total_estimate TEXT,                   -- amount or "Custom quote"
  resend_client_id TEXT,
  resend_team_id TEXT,
  quote_json TEXT,                       -- edited quote (lines, delivery, discount, notes)
  quote_total REAL,
  quote_status TEXT DEFAULT 'draft',     -- draft, approved
  quote_approved_at TEXT,
  resend_quote_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_bookings_event_date ON bookings (event_date);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings (status);

-- Databases created before the quote columns existed: run migrations/0002_quotes.sql.
