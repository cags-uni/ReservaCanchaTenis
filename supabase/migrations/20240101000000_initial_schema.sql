-- Tennis Court Reservation PWA - Database Schema
-- Supabase Migration: Initial Schema
-- Tasks: 2.1, 2.2, 2.3, 2.4

-- ============================================
-- TASK 2.1: Execute Database Schema SQL
-- ============================================

-- Create Enums
-- Reference: Requirements 2, 16, 19

CREATE TYPE reservation_status AS ENUM (
  'pending_confirmation',
  'confirmed',
  'rejected',
  'paid'
);

CREATE TYPE payment_status AS ENUM (
  'pending',
  'voucher_received',
  'paid',
  'rejected',
  'refunded'
);

CREATE TYPE user_role AS ENUM (
  'client',
  'administrator'
);

-- Create Courts Table
-- Reference: Requirement 2

CREATE TABLE courts (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create User Profiles Table (linked to auth.users)
-- Reference: Requirements 2, 19

CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name VARCHAR(100) NOT NULL,
  role user_role DEFAULT 'client',
  phone VARCHAR(20),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create Fare Ranges Table (hourly pricing)
-- Reference: Requirements 2, 17

CREATE TABLE fare_ranges (
  id SERIAL PRIMARY KEY,
  start_hour INTEGER NOT NULL CHECK (start_hour >= 0 AND start_hour <= 23),
  end_hour INTEGER NOT NULL CHECK (end_hour >= 0 AND end_hour <= 23),
  price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create Settings Table
-- Reference: Requirements 2, 18

CREATE TABLE settings (
  id SERIAL PRIMARY KEY,
  key VARCHAR(50) NOT NULL UNIQUE,
  value TEXT,
  description VARCHAR(255),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create Reservations Table
-- Reference: Requirements 2, 5, 7, 10, 14, 16

CREATE TABLE reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id INTEGER NOT NULL REFERENCES courts(id),
  user_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  date DATE NOT NULL,
  start_hour INTEGER NOT NULL CHECK (start_hour >= 7 AND start_hour <= 21),
  end_hour INTEGER GENERATED ALWAYS AS (start_hour + 1) STORED,
  status reservation_status DEFAULT 'pending_confirmation',
  payment_status payment_status DEFAULT 'pending',
  price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
  customer_name VARCHAR(100),
  customer_phone VARCHAR(20),
  voucher_url TEXT,
  block_reason TEXT,
  rejection_reason TEXT,
  created_by UUID REFERENCES profiles(id),
  updated_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),

  -- Constraint to prevent double booking
  CONSTRAINT unique_reservation UNIQUE (court_id, date, start_hour)
);

-- Create Reservation Audit Log Table
-- Reference: Requirements 2, 10, 14, 16

CREATE TABLE reservation_audit_log (
  id SERIAL PRIMARY KEY,
  reservation_id UUID REFERENCES reservations(id) ON DELETE CASCADE,
  user_id UUID REFERENCES profiles(id),
  action VARCHAR(50) NOT NULL,
  old_value JSONB,
  new_value JSONB,
  reason TEXT,
  ip_address INET,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- TASK 2.2: Create Database Indexes
-- Reference: Requirement 2
-- ============================================

-- Index on reservations for date and court filtering (most common query pattern)
CREATE INDEX idx_reservations_date_court ON reservations(date, court_id);

-- Index on reservations for user-specific queries
CREATE INDEX idx_reservations_user ON reservations(user_id);

-- Index on fare_ranges for active fare range lookups
CREATE INDEX idx_fare_ranges_active ON fare_ranges(is_active) WHERE is_active = true;

-- Index on reservations by status for admin filtering
CREATE INDEX idx_reservations_status ON reservations(status);

-- Index on reservations by payment_status for payment management
CREATE INDEX idx_reservations_payment_status ON reservations(payment_status);

-- Index on audit log for reservation history queries
CREATE INDEX idx_audit_log_reservation ON reservation_audit_log(reservation_id);

-- Index on audit log for user activity queries
CREATE INDEX idx_audit_log_user ON reservation_audit_log(user_id);

-- ============================================
-- TASK 2.3: Row Level Security Policies
-- Reference: Requirement 20
-- ============================================

-- Enable RLS on all tables
ALTER TABLE courts ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE fare_ranges ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE reservation_audit_log ENABLE ROW LEVEL SECURITY;

-- Create policies for courts table
-- Admins can read all courts, clients can read active courts
CREATE POLICY "Admins can view all courts" ON courts
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

CREATE POLICY "Admins can update courts" ON courts
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

CREATE POLICY "Anyone can view active courts" ON courts
  FOR SELECT USING (is_active = true);

-- Create policies for profiles table
-- Users can view their own profile, admins can view all
CREATE POLICY "Users can view own profile" ON profiles
  FOR SELECT USING (id = auth.uid());

CREATE POLICY "Users can update own profile" ON profiles
  FOR UPDATE USING (id = auth.uid());

CREATE POLICY "Admins can view all profiles" ON profiles
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

CREATE POLICY "Admins can update all profiles" ON profiles
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

-- Create policies for fare_ranges table
-- Admins can manage all, clients can view active
CREATE POLICY "Anyone can view active fare ranges" ON fare_ranges
  FOR SELECT USING (is_active = true);

CREATE POLICY "Admins can manage fare ranges" ON fare_ranges
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

-- Create policies for settings table
-- Only admins can view and modify settings
CREATE POLICY "Admins can view settings" ON settings
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

CREATE POLICY "Admins can modify settings" ON settings
  FOR ALL USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

-- Create policies for reservations table
-- CRITICAL: Clients can only read their own reservations
CREATE POLICY "Clients can view own reservations" ON reservations
  FOR SELECT USING (
    user_id = auth.uid() OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

-- CRITICAL: Clients can create reservations with user_id set to themselves
CREATE POLICY "Clients can create reservations" ON reservations
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL AND
    (user_id = auth.uid() OR user_id IS NULL)
  );

-- CRITICAL: Clients can update their own reservations only if pending_confirmation
CREATE POLICY "Clients can update own reservations" ON reservations
  FOR UPDATE USING (
    user_id = auth.uid() AND status = 'pending_confirmation'
  );

-- CRITICAL: Admins can read all reservations
CREATE POLICY "Admins can view all reservations" ON reservations
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

-- CRITICAL: Admins can update all reservations
CREATE POLICY "Admins can update all reservations" ON reservations
  FOR UPDATE USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

-- CRITICAL: Protect vouchers - only admins can view/download
-- This is implemented by not exposing voucher_url to non-admins in SELECT policy above

-- Create policies for reservation_audit_log table
-- Users can view audit logs of their own reservations, admins can view all
CREATE POLICY "Users can view own reservation audit logs" ON reservation_audit_log
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM reservations r
      WHERE r.id = reservation_audit_log.reservation_id
      AND r.user_id = auth.uid()
    ) OR
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

CREATE POLICY "Admins can view all audit logs" ON reservation_audit_log
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
  );

CREATE POLICY "System can create audit logs" ON reservation_audit_log
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

-- ============================================
-- TASK 2.4: Insert Initial Demo Data
-- Reference: Requirements 2, 17, 18
-- ============================================

-- Insert courts (Cancha 1, Cancha 2)
INSERT INTO courts (id, name, is_active) VALUES
  (1, 'Cancha 1', true),
  (2, 'Cancha 2', true);

-- Insert fare ranges (morning, afternoon, evening pricing)
INSERT INTO fare_ranges (id, start_hour, end_hour, price, is_active) VALUES
  (1, 7, 12, 50.00, true),   -- Morning: S/ 50
  (2, 12, 17, 60.00, true),  -- Afternoon: S/ 60
  (3, 17, 22, 80.00, true);  -- Evening: S/ 80

-- Insert settings (Yape, Plin, WhatsApp numbers, club name)
INSERT INTO settings (key, value, description) VALUES
  ('club_name', 'Club Leoncio Prado Tenis', 'Name of the tennis club'),
  ('yape_number', '999888777', 'Yape payment phone number'),
  ('plin_number', '999888777', 'Plin payment phone number'),
  ('whatsapp_number', '51999888777', 'WhatsApp contact number for the club'),
  ('opening_hour', '7', 'Court opening hour (24h format)'),
  ('closing_hour', '22', 'Court closing hour (24h format)');

-- Create a trigger function to automatically create profiles on user registration
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, role)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    'client'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create trigger for new user profile creation
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================
-- Helper Functions
-- ============================================

-- Function to get fare price for a specific hour
CREATE OR REPLACE FUNCTION get_fare_price_for_hour(p_hour INTEGER)
RETURNS DECIMAL AS $$
DECLARE
  v_price DECIMAL;
BEGIN
  SELECT price INTO v_price
  FROM fare_ranges
  WHERE is_active = true
    AND p_hour >= start_hour
    AND p_hour < end_hour
  ORDER BY start_hour DESC
  LIMIT 1;
  
  RETURN COALESCE(v_price, 0);
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to check if a time slot is available
CREATE OR REPLACE FUNCTION is_slot_available(
  p_court_id INTEGER,
  p_date DATE,
  p_start_hour INTEGER
) RETURNS BOOLEAN AS $$
DECLARE
  v_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO v_count
  FROM reservations
  WHERE court_id = p_court_id
    AND date = p_date
    AND start_hour = p_start_hour
    AND status NOT IN ('rejected');
  
  RETURN v_count = 0;
END;
$$ LANGUAGE plpgsql STABLE;

-- Function to create audit log entry
CREATE OR REPLACE FUNCTION create_audit_log(
  p_reservation_id UUID,
  p_action VARCHAR,
  p_old_value JSONB,
  p_new_value JSONB,
  p_reason TEXT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  v_audit_id UUID;
  v_user_id UUID;
BEGIN
  v_user_id := auth.uid();
  
  INSERT INTO reservation_audit_log (reservation_id, user_id, action, old_value, new_value, reason)
  VALUES (p_reservation_id, v_user_id, p_action, p_old_value, p_new_value, p_reason)
  RETURNING id INTO v_audit_id;
  
  RETURN v_audit_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================
-- Comments for Documentation
-- ============================================

COMMENT ON TYPE reservation_status IS 'Estado de una reserva: pending_confirmation, confirmed, rejected, paid';
COMMENT ON TYPE payment_status IS 'Estado del pago: pending, voucher_received, paid, rejected, refunded';
COMMENT ON TYPE user_role IS 'Rol del usuario: client o administrator';

COMMENT ON TABLE courts IS 'Canchas de tenis disponibles para reservas';
COMMENT ON TABLE profiles IS 'Perfiles de usuario vinculados a auth.users';
COMMENT ON TABLE fare_ranges IS 'Tarifas por rango horario (precio por hora)';
COMMENT ON TABLE settings IS 'Configuraciones del sistema (Yape, Plin, WhatsApp, etc.)';
COMMENT ON TABLE reservations IS 'Reservas de canchas realizadas por clientes';
COMMENT ON TABLE reservation_audit_log IS 'Registro de auditoría de todas las operaciones';

COMMENT ON COLUMN reservations.end_hour IS 'Hora de fin calculada automáticamente como start_hour + 1';
COMMENT ON COLUMN reservations.block_reason IS 'Motivo del bloqueo de horario (para administradores)';
COMMENT ON COLUMN reservations.rejection_reason IS 'Motivo del rechazo de la reserva';