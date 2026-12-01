-- Event ZIP and the LA County service area check (la, border, outside).
ALTER TABLE bookings ADD COLUMN zip TEXT;
ALTER TABLE bookings ADD COLUMN service_area TEXT;
