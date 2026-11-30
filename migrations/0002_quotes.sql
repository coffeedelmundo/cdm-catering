-- Draft quote review and approval.
ALTER TABLE bookings ADD COLUMN quote_json TEXT;               -- edited quote (lines, delivery, discount, notes)
ALTER TABLE bookings ADD COLUMN quote_total REAL;              -- total of the saved quote
ALTER TABLE bookings ADD COLUMN quote_status TEXT DEFAULT 'draft'; -- draft, approved
ALTER TABLE bookings ADD COLUMN quote_approved_at TEXT;        -- ISO timestamp
ALTER TABLE bookings ADD COLUMN resend_quote_id TEXT;          -- Resend id of the email to finance
