-- ============================================================
-- Elimina la cancelacion de reservas por parte del cliente
--
-- Los clientes ya no cancelan por si mismos: desde "Mis reservas"
-- piden la cancelacion al club por WhatsApp y el administrador la
-- registra desde el Calendario (cancelReservationAsAdmin).
-- La funcion creada en 20240101000005 ya no la usa la aplicacion y
-- dejarla permitiria cancelar sin pasar por el administrador.
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

DROP FUNCTION IF EXISTS public.cancel_own_reservation(UUID, TEXT);

-- Verificacion (debe devolver 0 filas):
-- SELECT proname FROM pg_proc WHERE proname = 'cancel_own_reservation';