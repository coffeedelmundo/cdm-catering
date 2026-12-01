-- Private team notes and edit timestamps for the quote page.
ALTER TABLE bookings ADD COLUMN team_notes TEXT;
ALTER TABLE bookings ADD COLUMN team_notes_updated_at TEXT;
ALTER TABLE bookings ADD COLUMN details_updated_at TEXT;
