-- ============================================================
-- Bucket "public": imagenes del club que sube el administrador
--
-- La pestana Contacto de Configuracion sube el codigo QR de Yape a este
-- bucket (carpeta payment-qrcodes/). El bucket no existia, asi que la
-- subida fallaba con "Bucket not found".
--
--   - cualquiera puede ver las imagenes (son para mostrarlas a los clientes)
--   - solo un administrador puede subir, cambiar o borrar
--   - solo imagenes, de hasta 2 MB
--
-- Requiere haber ejecutado antes fix_rls.sql (funcion is_admin()).
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('public', 'public', true, 2097152,
        ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
  SET public = true,
      file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "public_assets_select_all" ON storage.objects;
CREATE POLICY "public_assets_select_all" ON storage.objects
  FOR SELECT USING (bucket_id = 'public');

DROP POLICY IF EXISTS "public_assets_insert_admin" ON storage.objects;
CREATE POLICY "public_assets_insert_admin" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'public' AND public.is_admin());

DROP POLICY IF EXISTS "public_assets_update_admin" ON storage.objects;
CREATE POLICY "public_assets_update_admin" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'public' AND public.is_admin())
  WITH CHECK (bucket_id = 'public' AND public.is_admin());

DROP POLICY IF EXISTS "public_assets_delete_admin" ON storage.objects;
CREATE POLICY "public_assets_delete_admin" ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'public' AND public.is_admin());

-- Verificacion:
-- SELECT id, public, file_size_limit FROM storage.buckets WHERE id = 'public';