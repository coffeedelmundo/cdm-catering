-- Budget question and early lead capture.
ALTER TABLE bookings ADD COLUMN budget TEXT;                   -- budget range id (see BUDGETS in src/catalog.ts)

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
  booking_ref TEXT,                                            -- set when the lead submits a full booking
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
