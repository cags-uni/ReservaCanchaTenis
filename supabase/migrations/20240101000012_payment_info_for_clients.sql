-- ============================================================
-- Datos de pago visibles para los clientes con sesion
--
-- Problema: las cuentas de pago (Yape, Plin, QR de Yape y datos del banco)
-- estan en la tabla settings, que solo podia leer un administrador. Por eso
-- un cliente con una reserva confirmada no veia donde pagar.
--
-- Solucion: politica de solo lectura, para usuarios con sesion, limitada a
-- esta lista fija de claves. El resto de los ajustes siguen siendo solo para
-- administradores, y los visitantes sin sesion siguen sin ver estos datos.
--
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

DROP POLICY IF EXISTS "Signed-in users can read payment info" ON public.settings;
CREATE POLICY "Signed-in users can read payment info" ON public.settings
  FOR SELECT
  TO authenticated
  USING (
    key IN (
      'yape_number',
      'plin_number',
      'yape_qr_url',
      'bank_name',
      'bank_account_number',
      'bank_cci'
    )
  );

-- Comprobacion como cliente (debe incluir solo claves de contacto y de pago):
-- SELECT key FROM public.settings;
-- Comprobacion sin sesion (no debe devolver claves de pago):
-- SET ROLE anon; SELECT key FROM public.settings; RESET ROLE;