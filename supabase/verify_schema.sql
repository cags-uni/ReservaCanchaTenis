-- Tennis Court Reservation PWA - Schema Verification
-- Run this script to verify the database schema was created correctly

-- ============================================
-- Verify Enums Exist
-- ============================================

SELECT
  'reservation_status' AS enum_name,
  enumlabel AS value
FROM pg_enum
WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'reservation_status')
ORDER BY enumlabel;

SELECT
  'payment_status' AS enum_name,
  enumlabel AS value
FROM pg_enum
WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'payment_status')
ORDER BY enumlabel;

SELECT
  'user_role' AS enum_name,
  enumlabel AS value
FROM pg_enum
WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'user_role')
ORDER BY enumlabel;

-- ============================================
-- Verify Tables Exist
-- ============================================

SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
  AND table_name IN ('courts', 'profiles', 'fare_ranges', 'settings', 'reservations', 'reservation_audit_log')
ORDER BY table_name;

-- ============================================
-- Verify Row Count (should be > 0 after demo data)
-- ============================================

SELECT 'courts' AS table_name, COUNT(*) AS count FROM courts
UNION ALL SELECT 'profiles', COUNT(*) FROM profiles
UNION ALL SELECT 'fare_ranges', COUNT(*) FROM fare_ranges
UNION ALL SELECT 'settings', COUNT(*) FROM settings
UNION ALL SELECT 'reservations', COUNT(*) FROM reservations
UNION ALL SELECT 'reservation_audit_log', COUNT(*) FROM reservation_audit_log;

-- ============================================
-- Verify Indexes Exist
-- ============================================

SELECT indexname, indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND tablename = 'reservations'
  AND indexname LIKE 'idx_%'
ORDER BY indexname;

-- ============================================
-- Verify RLS Policies Exist
-- ============================================

SELECT
  schemaname,
  tablename,
  policyname,
  roles,
  cmd,
  qual
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('courts', 'profiles', 'fare_ranges', 'settings', 'reservations', 'reservation_audit_log')
ORDER BY tablename, policyname;

-- ============================================
-- Verify Triggers Exist
-- ============================================

SELECT
  trigger_name,
  event_manipulation,
  event_object_table AS table_name
FROM information_schema.triggers
WHERE trigger_schema = 'public'
ORDER BY table_name;

-- ============================================
-- Verify Functions Exist
-- ============================================

SELECT
  routine_name,
  data_type AS return_type
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN ('handle_new_user', 'get_fare_price_for_hour', 'is_slot_available', 'create_audit_log')
ORDER BY routine_name;

-- ============================================
-- Test Helper Functions
-- ============================================

-- Test fare price lookup
-- SELECT get_fare_price_for_hour(8) AS price_8am;
-- SELECT get_fare_price_for_hour(14) AS price_2pm;
-- SELECT get_fare_price_for_hour(20) AS price_8pm;

-- Test slot availability check
-- SELECT is_slot_available(1, current_date, 9) AS slot_available;

-- ============================================
-- Verify Settings Values
-- ============================================

SELECT key, value, description
FROM settings
ORDER BY key;

-- ============================================
-- Verify Courts
-- ============================================

SELECT id, name, is_active, created_at
FROM courts
ORDER BY id;

-- ============================================
-- Verify Fare Ranges
-- ============================================

SELECT id, start_hour, end_hour, price, is_active
FROM fare_ranges
ORDER BY id;

-- ============================================
-- End of Verification Script
-- ============================================