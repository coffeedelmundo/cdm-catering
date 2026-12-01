-- Extra people copied on client emails and the invoice (JSON array, up to 5).
ALTER TABLE bookings ADD COLUMN cc_emails TEXT;
