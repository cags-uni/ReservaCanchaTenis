-- ============================================================
-- Comprobantes de pago (varios por cliente) y fotos de perfil
--
-- Flujo de pago:
--   1. El cliente reserva           -> status = pending_confirmation
--   2. El administrador confirma    -> status = confirmed (pago pendiente)
--   3. El cliente sube uno o mas comprobantes y indica a que reservas
--      corresponde cada uno         -> payment_status = voucher_received
--   4. El administrador revisa y confirma el pago -> paid
--
-- Requiere haber ejecutado antes fix_rls.sql (funcion is_admin()).
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Foto de perfil
-- ------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- ------------------------------------------------------------
-- 2. Comprobantes: un comprobante puede cubrir varias reservas
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_vouchers (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_path  TEXT NOT NULL UNIQUE,   -- ruta dentro del bucket "comprobantes"
  note       TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_voucher_reservations (
  voucher_id     UUID NOT NULL REFERENCES public.payment_vouchers(id) ON DELETE CASCADE,
  reservation_id UUID NOT NULL REFERENCES public.reservations(id)     ON DELETE CASCADE,
  PRIMARY KEY (voucher_id, reservation_id)
);

CREATE INDEX IF NOT EXISTS idx_pvr_reservation ON public.payment_voucher_reservations(reservation_id);
CREATE INDEX IF NOT EXISTS idx_pv_user         ON public.payment_vouchers(user_id);

ALTER TABLE public.payment_vouchers             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_voucher_reservations ENABLE ROW LEVEL SECURITY;

-- Solo lectura desde la app: los comprobantes se registran con la funcion
-- register_payment_voucher() de mas abajo.
DROP POLICY IF EXISTS "Owner or admin can view vouchers" ON public.payment_vouchers;
CREATE POLICY "Owner or admin can view vouchers" ON public.payment_vouchers
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Owner or admin can view voucher links" ON public.payment_voucher_reservations;
CREATE POLICY "Owner or admin can view voucher links" ON public.payment_voucher_reservations
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.payment_vouchers v
      WHERE v.id = voucher_id AND v.user_id = auth.uid()
    )
  );

-- ------------------------------------------------------------
-- 3. Registrar un comprobante para una o varias reservas
--    (el archivo ya fue subido al bucket "comprobantes")
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.register_payment_voucher(
  p_file_path       TEXT,
  p_reservation_ids UUID[],
  p_note            TEXT DEFAULT NULL
) RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid        UUID := auth.uid();
  v_ids        UUID[];
  v_valid      INTEGER;
  v_voucher_id UUID;
  v_res_id     UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  -- El archivo debe estar dentro de la carpeta del propio usuario
  IF p_file_path IS NULL OR left(p_file_path, length(v_uid::text) + 1) <> v_uid::text || '/' THEN
    RAISE EXCEPTION 'invalid_file_path';
  END IF;

  SELECT array_agg(DISTINCT x) INTO v_ids FROM unnest(p_reservation_ids) AS x;
  IF v_ids IS NULL OR cardinality(v_ids) = 0 THEN
    RAISE EXCEPTION 'no_reservations';
  END IF;

  -- Solo reservas propias, ya confirmadas por el administrador y aun no pagadas
  SELECT count(*) INTO v_valid
  FROM public.reservations
  WHERE id = ANY (v_ids)
    AND user_id = v_uid
    AND status = 'confirmed'
    AND payment_status IN ('pending', 'voucher_received', 'rejected');

  IF v_valid <> cardinality(v_ids) THEN
    RAISE EXCEPTION 'reservation_not_payable';
  END IF;

  INSERT INTO public.payment_vouchers (user_id, file_path, note)
  VALUES (v_uid, p_file_path, NULLIF(btrim(p_note), ''))
  RETURNING id INTO v_voucher_id;

  INSERT INTO public.payment_voucher_reservations (voucher_id, reservation_id)
  SELECT v_voucher_id, unnest(v_ids);

  UPDATE public.reservations
  SET payment_status   = 'voucher_received',
      rejection_reason = NULL,
      updated_at       = now(),
      updated_by       = v_uid
  WHERE id = ANY (v_ids);

  FOREACH v_res_id IN ARRAY v_ids LOOP
    INSERT INTO public.reservation_audit_log
      (reservation_id, user_id, action, new_value, reason)
    VALUES (
      v_res_id,
      v_uid,
      'VOUCHER_UPLOADED',
      jsonb_build_object('payment_status', 'voucher_received', 'voucher_id', v_voucher_id),
      'Comprobante de pago subido por el cliente'
    );
  END LOOP;

  RETURN v_voucher_id;
END;
$$;

REVOKE ALL ON FUNCTION public.register_payment_voucher(TEXT, UUID[], TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.register_payment_voucher(TEXT, UUID[], TEXT) TO authenticated;

-- ------------------------------------------------------------
-- 4. Los clientes ya no modifican sus reservas directamente
--
-- La politica "Clients can update own reservations" dejaba a un
-- cliente editar cualquier columna de una reserva pendiente (por
-- ejemplo payment_status o price). Cancelar y subir comprobantes
-- ahora pasan por funciones (cancel_own_reservation y
-- register_payment_voucher), asi que ya no hace falta.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Clients can update own reservations" ON public.reservations;

-- ------------------------------------------------------------
-- 5. Storage: bucket privado "comprobantes" (solo imagenes, 5 MB)
--    Ruta de cada archivo: <id-del-usuario>/<archivo>
-- ------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('comprobantes', 'comprobantes', false, 5242880,
        ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "comprobantes_insert_own" ON storage.objects;
CREATE POLICY "comprobantes_insert_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'comprobantes' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "comprobantes_select_own_or_admin" ON storage.objects;
CREATE POLICY "comprobantes_select_own_or_admin" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'comprobantes'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

DROP POLICY IF EXISTS "comprobantes_delete_own_or_admin" ON storage.objects;
CREATE POLICY "comprobantes_delete_own_or_admin" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'comprobantes'
    AND ((storage.foldername(name))[1] = auth.uid()::text OR public.is_admin())
  );

-- ------------------------------------------------------------
-- 6. Storage: bucket publico "avatars" (fotos de perfil, 2 MB)
--    Ruta de cada archivo: <id-del-usuario>/avatar.jpg
-- ------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('avatars', 'avatars', true, 2097152,
        ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "avatars_select_all" ON storage.objects;
CREATE POLICY "avatars_select_all" ON storage.objects
  FOR SELECT USING (bucket_id = 'avatars');

DROP POLICY IF EXISTS "avatars_insert_own" ON storage.objects;
CREATE POLICY "avatars_insert_own" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "avatars_update_own" ON storage.objects;
CREATE POLICY "avatars_update_own" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text)
  WITH CHECK (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

DROP POLICY IF EXISTS "avatars_delete_own" ON storage.objects;
CREATE POLICY "avatars_delete_own" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'avatars' AND (storage.foldername(name))[1] = auth.uid()::text);

-- Verificacion
-- SELECT id, public, file_size_limit FROM storage.buckets WHERE id IN ('comprobantes', 'avatars');
-- SELECT column_name FROM information_schema.columns WHERE table_name = 'profiles' AND column_name = 'avatar_url';