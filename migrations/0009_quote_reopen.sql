-- When an approved quote was reopened for changes (quote_status becomes 'reopened').
ALTER TABLE bookings ADD COLUMN quote_reopened_at TEXT;
