CREATE TABLE IF NOT EXISTS bookings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT UNIQUE NOT NULL,              -- CDM-####
  created_at TEXT NOT NULL,              -- ISO timestamp
  status TEXT NOT NULL DEFAULT 'new',    -- new, confirmed, completed, cancelled
  source_page TEXT,
  name TEXT NOT NULL,
  organization TEXT,
  org_type TEXT NOT NULL,                -- business, private, wedding, nonprofit, school, government, service, other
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
  resend_quote_id TEXT,
  budget TEXT,                           -- budget range id (see BUDGETS in src/catalog.ts)
  addon_cookies INTEGER DEFAULT 0,
  cookie_flavors TEXT,                   -- JSON array
  charter_menu TEXT                      -- JSON {medium, dark, coffees[], tea} for charters
);

CREATE INDEX IF NOT EXISTS idx_bookings_event_date ON bookings (event_date);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings (status);

-- Existing databases: run the files in migrations/ that came after the database was created.

CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  organization TEXT,
  phone TEXT,
  org_type TEXT,
  budget TEXT,
  guests INTEGER,
  event_date TEXT,
  source_page TEXT,
  booking_ref TEXT,                      -- set when the lead submits a full booking
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Roast and keg availability per origin, edited at /admin/menu (migration 0006).
CREATE TABLE IF NOT EXISTS origin_settings (
  origin_id TEXT PRIMARY KEY,
  roasts TEXT NOT NULL DEFAULT '[]',
  keg INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

-- Plant milk add-ons (migration 0007).
ALTER TABLE bookings ADD COLUMN addon_oat INTEGER DEFAULT 0;
ALTER TABLE bookings ADD COLUMN addon_almond INTEGER DEFAULT 0;
ALTER TABLE bookings ADD COLUMN addon_coconut INTEGER DEFAULT 0;

-- Event ZIP and LA County service area check (migration 0008).
ALTER TABLE bookings ADD COLUMN zip TEXT;
ALTER TABLE bookings ADD COLUMN service_area TEXT;  -- la, border, outside

-- Reopening approved quotes (migration 0009). quote_status: draft (NULL), approved, reopened.
ALTER TABLE bookings ADD COLUMN quote_reopened_at TEXT;

-- Team notes and order edits on the quote page (migration 0010).
ALTER TABLE bookings ADD COLUMN team_notes TEXT;
ALTER TABLE bookings ADD COLUMN team_notes_updated_at TEXT;
ALTER TABLE bookings ADD COLUMN details_updated_at TEXT;

-- CC emails (migration 0011).
ALTER TABLE bookings ADD COLUMN cc_emails TEXT;  -- JSON array

-- Water add-ons (migration 0012).
ALTER TABLE bookings ADD COLUMN addon_water8 INTEGER DEFAULT 0;
ALTER TABLE bookings ADD COLUMN addon_water16 INTEGER DEFAULT 0;

-- Email intake (migration 0013): bookings created from a quote request emailed to hello@.
ALTER TABLE bookings ADD COLUMN intake_message_id TEXT;
ALTER TABLE bookings ADD COLUMN intake_from TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS bookings_intake_message_id ON bookings (intake_message_id) WHERE intake_message_id IS NOT NULL;
