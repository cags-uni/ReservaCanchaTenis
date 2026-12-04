-- ============================================================
-- Datos de contacto del club visibles para todos
--
-- Problema: la tabla `settings` solo se puede leer siendo
-- administrador, asi que los clientes (y los visitantes sin
-- sesion) no pueden ver el WhatsApp ni los datos del club.
-- La barra superior necesita el WhatsApp para el enlace de ayuda.
--
-- Solucion: politica de solo lectura limitada a una lista fija
-- de claves de contacto. Las cuentas de pago, tarifas y el resto
-- de ajustes siguen siendo solo para administradores.
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

DROP POLICY IF EXISTS "Public can read club contact info" ON public.settings;

CREATE POLICY "Public can read club contact info" ON public.settings
  FOR SELECT
  TO anon, authenticated
  USING (
    key IN (
      'club_name',
      'club_address',
      'club_phone',
      'club_email',
      'whatsapp_number',
      'facebook_url',
      'instagram_url',
      'operating_hours_weekday',
      'operating_hours_saturday',
      'operating_hours_sunday'
    )
  );

-- Comprobacion (debe devolver solo claves de contacto):
-- SET ROLE anon; SELECT key FROM public.settings; RESET ROLE;