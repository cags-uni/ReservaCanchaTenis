-- ============================================================
-- Gestion de administradores
--
-- Dos funciones para la pantalla "Usuarios" del panel:
--
--   admin_list_users(busqueda, rol, limite, desplazamiento)
--       Lista los usuarios con su correo (que vive en auth.users y la
--       app no puede leer) y su ultimo ingreso. Responde solo a administradores.
--
--   admin_set_user_role(usuario, rol)
--       Convierte un usuario en administrador o lo devuelve a cliente.
--       Reglas:
--         - solo la ejecuta un administrador
--         - nadie se quita el rol a si mismo
--         - nunca puede quedar el sistema sin administradores
--         - deja constancia en reservation_audit_log (accion ROLE_CHANGED)
--
-- Requiere haber ejecutado antes fix_rls.sql (funcion is_admin()).
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Listar usuarios
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_list_users(
  p_search TEXT DEFAULT NULL,
  p_role   TEXT DEFAULT NULL,
  p_limit  INTEGER DEFAULT 20,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  user_id         UUID,
  full_name       TEXT,
  phone           TEXT,
  role            TEXT,
  email           TEXT,
  created_at      TIMESTAMPTZ,
  last_sign_in_at TIMESTAMPTZ,
  total_count     BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
#variable_conflict use_column
DECLARE
  v_pattern TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  IF p_role IS NOT NULL AND p_role NOT IN ('client', 'administrator') THEN
    RAISE EXCEPTION 'invalid_role';
  END IF;

  -- Texto buscado, con los comodines de LIKE escapados
  IF NULLIF(btrim(p_search), '') IS NOT NULL THEN
    v_pattern := '%' || replace(replace(replace(btrim(p_search), '\', '\\'), '%', '\%'), '_', '\_') || '%';
  END IF;

  RETURN QUERY
  SELECT
    p.id,
    p.full_name::TEXT,
    p.phone::TEXT,
    p.role::TEXT,
    u.email::TEXT,
    p.created_at,
    u.last_sign_in_at,
    count(*) OVER ()
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  WHERE (p_role IS NULL OR p.role::TEXT = p_role)
    AND (
      v_pattern IS NULL
      OR p.full_name ILIKE v_pattern ESCAPE '\'
      OR u.email     ILIKE v_pattern ESCAPE '\'
      OR p.phone     ILIKE v_pattern ESCAPE '\'
    )
  ORDER BY p.full_name, p.created_at
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
END;
$$;

REVOKE ALL ON FUNCTION public.admin_list_users(TEXT, TEXT, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_list_users(TEXT, TEXT, INTEGER, INTEGER) TO authenticated;

-- ------------------------------------------------------------
-- 2. Cambiar el rol de un usuario
-- ------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_set_user_role(
  p_user_id UUID,
  p_role    TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid    UUID := auth.uid();
  v_old    TEXT;
  v_name   TEXT;
  v_email  TEXT;
  v_admins INTEGER;
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  IF p_role IS NULL OR p_role NOT IN ('client', 'administrator') THEN
    RAISE EXCEPTION 'invalid_role';
  END IF;

  -- Un cambio de rol a la vez: dos cambios simultaneos no pueden dejar sin administradores
  PERFORM pg_advisory_xact_lock(hashtext('admin_set_user_role'));

  SELECT pr.role::TEXT, pr.full_name::TEXT
    INTO v_old, v_name
  FROM public.profiles pr
  WHERE pr.id = p_user_id
  FOR UPDATE;

  IF v_old IS NULL THEN
    RAISE EXCEPTION 'user_not_found';
  END IF;

  IF v_old = p_role THEN
    RAISE EXCEPTION 'role_unchanged';
  END IF;

  IF p_user_id = v_uid AND p_role <> 'administrator' THEN
    RAISE EXCEPTION 'cannot_demote_self';
  END IF;

  IF v_old = 'administrator' AND p_role <> 'administrator' THEN
    SELECT count(*) INTO v_admins FROM public.profiles WHERE role = 'administrator';
    IF v_admins <= 1 THEN
      RAISE EXCEPTION 'last_admin';
    END IF;
  END IF;

  UPDATE public.profiles
  SET role = p_role::user_role,
      updated_at = now()
  WHERE id = p_user_id;

  SELECT u.email::TEXT INTO v_email FROM auth.users u WHERE u.id = p_user_id;

  INSERT INTO public.reservation_audit_log
    (reservation_id, user_id, action, old_value, new_value, reason)
  VALUES (
    NULL,
    v_uid,
    'ROLE_CHANGED',
    jsonb_build_object('role', v_old),
    jsonb_build_object('role', p_role),
    v_name || ' (' || COALESCE(v_email, 'sin correo') || ')'
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_set_user_role(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_set_user_role(UUID, TEXT) TO authenticated;

-- Verificacion (como administrador, en la app) o, desde el editor SQL:
-- SELECT proname FROM pg_proc WHERE proname IN ('admin_list_users', 'admin_set_user_role');