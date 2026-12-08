-- ============================================================
-- Avisos al cliente pendientes de enviar
--
-- El administrador avisa por WhatsApp (mensaje manual) en dos momentos:
--   1. Cuando confirma la reserva         -> confirmation_notified_at
--   2. Cuando confirma el pago            -> payment_notified_at
--
-- Mientras la columna este vacia, la reserva aparece en la lista de
-- "avisos pendientes" (Reservas por Confirmar / Pagos), aunque se recargue
-- la pagina o se use otro dispositivo. Al pulsar "Mensaje Enviado" se
-- guarda la fecha y la reserva sale de la lista.
--
-- Las reservas que ya existen se consideran avisadas, para que no
-- aparezcan todas de golpe. Si quieres que alguna siga pendiente:
--   UPDATE public.reservations SET confirmation_notified_at = NULL WHERE id = '...';
--
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS confirmation_notified_at TIMESTAMPTZ;
ALTER TABLE public.reservations ADD COLUMN IF NOT EXISTS payment_notified_at TIMESTAMPTZ;

-- Datos existentes: ya avisados
UPDATE public.reservations
SET confirmation_notified_at = COALESCE(confirmation_notified_at, now())
WHERE status <> 'pending_confirmation';

UPDATE public.reservations
SET payment_notified_at = COALESCE(payment_notified_at, now())
WHERE payment_status = 'paid';

-- Las listas de pendientes solo miran las filas sin avisar
CREATE INDEX IF NOT EXISTS idx_reservations_confirmation_to_notify
  ON public.reservations (created_at)
  WHERE status = 'confirmed' AND confirmation_notified_at IS NULL AND block_reason IS NULL;

CREATE INDEX IF NOT EXISTS idx_reservations_payment_to_notify
  ON public.reservations (updated_at)
  WHERE payment_status = 'paid' AND payment_notified_at IS NULL AND block_reason IS NULL;

-- Verificacion:
-- SELECT column_name FROM information_schema.columns
-- WHERE table_name = 'reservations' AND column_name LIKE '%notified_at';