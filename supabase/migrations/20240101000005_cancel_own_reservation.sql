-- ============================================================
-- Cancelacion de una reserva por su dueno
--
-- Problemas que resuelve:
--  * La app intentaba guardar status = 'cancelled', pero ese valor
--    no existe en el enum reservation_status (los validos son
--    pending_confirmation, confirmed, rejected y paid).
--  * La politica "Clients can update own reservations" solo permite
--    UPDATE sobre filas en pending_confirmation y exige que la fila
--    resultante cumpla lo mismo, asi que un cliente nunca puede
--    pasar su reserva a 'rejected'.
--
-- Solucion: funcion SECURITY DEFINER que solo cancela reservas
-- del usuario autenticado, que no hayan empezado ni estén ya
-- canceladas, y deja el registro de auditoria.
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

CREATE OR REPLACE FUNCTION public.cancel_own_reservation(
  p_reservation_id UUID,
  p_reason         TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    UUID := auth.uid();
  v_res    public.reservations%ROWTYPE;
  v_now    TIMESTAMP := (now() AT TIME ZONE 'America/Lima');
  v_reason TEXT := COALESCE(NULLIF(btrim(p_reason), ''), 'Cancelada por el cliente');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_res
  FROM public.reservations
  WHERE id = p_reservation_id AND user_id = v_uid
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'reservation_not_found';
  END IF;

  IF v_res.status = 'rejected' THEN
    RAISE EXCEPTION 'already_cancelled';
  END IF;

  -- Hora de inicio en Lima: una reserva que ya comenzo no se cancela
  IF (v_res.date + make_time(v_res.start_hour, 0, 0)) <= v_now THEN
    RAISE EXCEPTION 'reservation_started';
  END IF;

  UPDATE public.reservations
  SET status           = 'rejected',
      rejection_reason = v_reason,
      updated_at       = now(),
      updated_by       = v_uid
  WHERE id = v_res.id;

  INSERT INTO public.reservation_audit_log
    (reservation_id, user_id, action, old_value, new_value, reason)
  VALUES (
    v_res.id,
    v_uid,
    'CANCELLED',
    jsonb_build_object('status', v_res.status, 'payment_status', v_res.payment_status),
    jsonb_build_object('status', 'rejected',   'payment_status', v_res.payment_status),
    v_reason
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_own_reservation(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.cancel_own_reservation(UUID, TEXT) TO authenticated;

-- Prueba (con una sesion de cliente):
-- SELECT public.cancel_own_reservation('<id-de-tu-reserva>', 'Ya no puedo asistir');