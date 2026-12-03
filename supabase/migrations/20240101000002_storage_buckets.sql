-- Tennis Court Reservation PWA - Storage Configuration
-- Supabase Migration: Storage Buckets and Policies
-- Reference: Requirement 7 (Voucher Upload)

-- ============================================
-- Create Vouchers Storage Bucket
-- Reference: Requirement 7
-- ============================================

-- Create the vouchers bucket (run in Supabase Storage UI or via SQL if enabled)
-- Bucket name: 'vouchers'
-- Public access: false (private bucket)

-- The following SQL can be used if storage.objects is accessible:

-- Insert storage bucket (if not exists)
-- INSERT INTO storage.buckets (id, name, public, created_at, updated_at)
-- VALUES ('vouchers', 'vouchers', false, NOW(), NOW())
-- ON CONFLICT (id) DO NOTHING;

-- ============================================
-- Storage Bucket Policies
-- Reference: Requirement 20 (RLS for vouchers)
-- ============================================

-- Note: Storage policies are created in the storage schema

-- Allow authenticated users to upload their own vouchers
-- Policy: Users can upload voucher for their own reservation
-- This is handled at the application level by generating upload paths

-- Allow only admins to view/download vouchers
-- CREATE POLICY "Admins can view all vouchers" ON storage.objects
--   FOR SELECT USING (
--     bucket_id = 'vouchers' AND
--     EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
--   );

-- Allow only admins to delete vouchers
-- CREATE POLICY "Admins can delete vouchers" ON storage.objects
--   FOR DELETE USING (
--     bucket_id = 'vouchers' AND
--     EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'administrator')
--   );

-- ============================================
-- Helper Function for Voucher Upload Path
-- ============================================

-- Function to generate voucher upload path
CREATE OR REPLACE FUNCTION generate_voucher_path(
  p_reservation_id UUID,
  p_filename TEXT
) RETURNS TEXT AS $$
DECLARE
  v_extension TEXT;
  v_path TEXT;
BEGIN
  -- Extract file extension
  v_extension := COALESCE(split_part(p_filename, '.', length(p_filename) - length(replace(p_filename, '.', '')) + 1), 'jpg');
  
  -- Generate path: vouchers/reservation_id/timestamp.extension
  v_path := 'vouchers/' || p_reservation_id::TEXT || '/' || extract(epoch FROM NOW())::TEXT || '.' || v_extension;
  
  RETURN v_path;
END;
$$ LANGUAGE plpgsql STABLE;

-- ============================================
-- Voucher Upload Function
-- ============================================

-- Function to update reservation with voucher URL after upload
CREATE OR REPLACE FUNCTION update_reservation_voucher(
  p_reservation_id UUID,
  p_voucher_url TEXT
) RETURNS VOID AS $$
DECLARE
  v_old_status payment_status;
BEGIN
  -- Get current payment status
  SELECT payment_status INTO v_old_status
  FROM reservations
  WHERE id = p_reservation_id;

  -- Update reservation with voucher URL
  UPDATE reservations
  SET
    voucher_url = p_voucher_url,
    payment_status = 'voucher_received',
    updated_at = NOW()
  WHERE id = p_reservation_id;

  -- Create audit log entry
  PERFORM create_audit_log(
    p_reservation_id,
    'VOUCHER_UPLOADED',
    ('{"payment_status": "' || v_old_status || '"}')::jsonb,
    ('{"payment_status": "voucher_received", "voucher_url": "' || p_voucher_url || '"}')::jsonb,
    'Voucher de pago subido por el cliente'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMENT ON FUNCTION generate_voucher_path IS 'Genera la ruta de almacenamiento para un voucher de pago';
COMMENT ON FUNCTION update_reservation_voucher IS 'Actualiza la reserva con la URL del voucher y crea registro de auditoría';