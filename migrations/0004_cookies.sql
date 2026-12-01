-- Cookies add-on and cookie flavors.
ALTER TABLE bookings ADD COLUMN addon_cookies INTEGER DEFAULT 0;
ALTER TABLE bookings ADD COLUMN cookie_flavors TEXT;
