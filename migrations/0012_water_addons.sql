-- Purified water add-ons: 24 packs of 8 oz ($12) and 16.8 oz ($36) bottles.
ALTER TABLE bookings ADD COLUMN addon_water8 INTEGER DEFAULT 0;
ALTER TABLE bookings ADD COLUMN addon_water16 INTEGER DEFAULT 0;
