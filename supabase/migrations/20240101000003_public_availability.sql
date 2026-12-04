-- ============================================================
-- Disponibilidad publica de horarios
--
-- Problema: la politica de RLS de `reservations` solo deja a cada
-- cliente ver sus propias reservas, asi que el calendario mostraba
-- como libres los horarios reservados por otras personas.
--
-- Solucion: una funcion SECURITY DEFINER que devuelve unicamente
-- cancha, fecha, hora y si esta bloqueado. No expone nombre,
-- telefono, precio, voucher ni motivo del bloqueo.
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

CREATE OR REPLACE FUNCTION public.get_occupied_slots(p_from DATE, p_to DATE)
RETURNS TABLE (
  court_id   INTEGER,
  slot_date  DATE,
  start_hour INTEGER,
  is_blocked BOOLEAN
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT r.court_id, r.date, r.start_hour, (r.block_reason IS NOT NULL)
  FROM public.reservations r
  WHERE r.date >= p_from
    AND r.date <= LEAST(p_to, p_from + 90)  -- limita el rango consultado
    AND r.status <> 'rejected';             -- mismo criterio que is_slot_available()
$$;

REVOKE ALL ON FUNCTION public.get_occupied_slots(DATE, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_occupied_slots(DATE, DATE) TO anon, authenticated;

-- Prueba rapida:
-- SELECT * FROM public.get_occupied_slots(current_date, current_date + 7);