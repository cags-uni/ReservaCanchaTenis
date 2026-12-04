-- ============================================================
-- 1) La unicidad solo aplica a reservas activas
--
-- Antes: UNIQUE (court_id, date, start_hour) incluia las reservas
-- rechazadas/canceladas, asi que un horario liberado no se podia
-- volver a reservar (el INSERT fallaba por duplicado).
-- Ahora: indice unico parcial que ignora las filas 'rejected'.
-- Sigue impidiendo el doble reservado entre reservas activas.
-- ============================================================
ALTER TABLE public.reservations DROP CONSTRAINT IF EXISTS unique_reservation;

CREATE UNIQUE INDEX IF NOT EXISTS unique_active_reservation
  ON public.reservations (court_id, date, start_hour)
  WHERE status <> 'rejected';

-- ============================================================
-- 2) is_slot_available() debe ver todas las reservas
--
-- Antes: corria con los permisos del llamador, y por RLS un cliente
-- solo veia sus propias reservas, por lo que siempre respondia TRUE.
-- Ahora: SECURITY DEFINER, devuelve solo un booleano.
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_slot_available(
  p_court_id   INTEGER,
  p_date       DATE,
  p_start_hour INTEGER
) RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT NOT EXISTS (
    SELECT 1
    FROM public.reservations
    WHERE court_id = p_court_id
      AND date = p_date
      AND start_hour = p_start_hour
      AND status <> 'rejected'
  );
$$;

REVOKE ALL ON FUNCTION public.is_slot_available(INTEGER, DATE, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_slot_available(INTEGER, DATE, INTEGER) TO anon, authenticated;

-- Verificacion:
-- SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'reservations' AND indexname = 'unique_active_reservation';
-- SELECT public.is_slot_available(1, current_date, 9);