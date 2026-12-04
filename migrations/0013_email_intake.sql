-- Bookings created from an emailed quote request (workers/email-intake).
-- intake_message_id stops the same email from creating two bookings if delivery is retried.
ALTER TABLE bookings ADD COLUMN intake_message_id TEXT;
ALTER TABLE bookings ADD COLUMN intake_from TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS bookings_intake_message_id ON bookings (intake_message_id) WHERE intake_message_id IS NOT NULL;
