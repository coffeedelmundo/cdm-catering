-- Plant milk add-ons: 32 oz cartons of oat, almond, and coconut milk ($4.50 each).
ALTER TABLE bookings ADD COLUMN addon_oat INTEGER DEFAULT 0;
ALTER TABLE bookings ADD COLUMN addon_almond INTEGER DEFAULT 0;
ALTER TABLE bookings ADD COLUMN addon_coconut INTEGER DEFAULT 0;
