-- Tennis Court Reservation PWA - Demo Data
-- Supabase Migration: Initial Demo Data
-- Safe to run multiple times (uses ON CONFLICT)
-- Task: 2.4

-- ============================================
-- Insert Admin User Profile
-- Note: The auth.users entry must exist first
-- Reference: Requirements 2, 19
-- ============================================

-- The profile creation is now handled automatically by the trigger
-- when a user signs up via Supabase Auth

-- To create an admin manually after user registration:
-- UPDATE profiles SET role = 'administrator' WHERE id = 'user-uuid';

-- ============================================
-- Insert Two Courts (Cancha 1, Cancha 2)
-- Reference: Requirement 2
-- ============================================

INSERT INTO courts (id, name, is_active) VALUES
  (1, 'Cancha 1', true),
  (2, 'Cancha 2', true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  is_active = EXCLUDED.is_active;

-- ============================================
-- Insert Fare Ranges (Morning, Afternoon, Evening Pricing)
-- Reference: Requirements 2, 17
-- ============================================

INSERT INTO fare_ranges (id, start_hour, end_hour, price, is_active) VALUES
  (1, 7, 12, 50.00, true),   -- Morning: S/ 50 (7am-12pm)
  (2, 12, 17, 60.00, true),  -- Afternoon: S/ 60 (12pm-5pm)
  (3, 17, 22, 80.00, true)   -- Evening: S/ 80 (5pm-10pm)
ON CONFLICT (id) DO UPDATE SET
  start_hour = EXCLUDED.start_hour,
  end_hour = EXCLUDED.end_hour,
  price = EXCLUDED.price,
  is_active = EXCLUDED.is_active;

-- ============================================
-- Insert Settings (Yape, Plin, WhatsApp, Club Name)
-- Reference: Requirements 2, 17, 18
-- ============================================

INSERT INTO settings (key, value, description) VALUES
  ('club_name', 'Club Leoncio Prado Tenis', 'Name of the tennis club'),
  ('yape_number', '999888777', 'Yape payment phone number'),
  ('plin_number', '999888777', 'Plin payment phone number'),
  ('whatsapp_number', '51999888777', 'WhatsApp contact number for the club'),
  ('opening_hour', '7', 'Court opening hour (24h format)'),
  ('closing_hour', '22', 'Court closing hour (24h format)')
ON CONFLICT (key) DO UPDATE SET
  value = EXCLUDED.value,
  description = EXCLUDED.description;

-- ============================================
-- Helper Views for Common Queries
-- ============================================

-- View for available slots on a given date
CREATE OR REPLACE VIEW available_slots AS
SELECT
  c.id AS court_id,
  c.name AS court_name,
  d.date,
  h.hour AS start_hour,
  CASE
    WHEN r.id IS NULL THEN true
    ELSE false
  END AS available,
  COALESCE(r.status, 'available') AS reservation_status,
  r.id AS reservation_id,
  get_fare_price_for_hour(h.hour) AS price
FROM courts c
CROSS JOIN (SELECT generate_series(7, 21) AS hour) h
CROSS JOIN (SELECT current_date AS date) d
LEFT JOIN reservations r ON r.court_id = c.id
  AND r.date = d.date
  AND r.start_hour = h.hour
WHERE c.is_active = true;

-- View for reservations with customer details
CREATE OR REPLACE VIEW reservation_details AS
SELECT
  r.id,
  r.court_id,
  c.name AS court_name,
  r.date,
  r.start_hour,
  r.end_hour,
  r.status AS reservation_status,
  r.payment_status,
  r.price,
  r.customer_name,
  r.customer_phone,
  r.voucher_url,
  r.block_reason,
  r.rejection_reason,
  p.full_name AS user_name,
  p.role AS user_role,
  r.created_at,
  r.updated_at
FROM reservations r
LEFT JOIN courts c ON r.court_id = c.id
LEFT JOIN profiles p ON r.user_id = p.id;

-- ============================================
-- Sample Data for Testing
-- ============================================

-- Sample reservation for testing (optional - remove for production)
-- INSERT INTO reservations (court_id, user_id, date, start_hour, status, payment_status, price, customer_name, customer_phone)
-- VALUES (1, NULL, current_date + 1, 9, 'pending_confirmation', 'pending', 50.00, 'Cliente Demo', '999888777');