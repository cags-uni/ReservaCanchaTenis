-- ============================================================
-- El telefono del registro se guarda en el perfil
--
-- Problema: al registrarse, la app envia el telefono (formato
-- internacional, p. ej. +51987654321) dentro de los datos de la
-- cuenta, pero el trigger handle_new_user solo copiaba el nombre.
-- Resultado: profiles.phone quedaba vacio.
--
-- Solucion: el trigger copia el telefono al crear el perfil.
-- Solo se acepta el formato internacional (+ y 7 a 18 digitos);
-- cualquier otro valor se guarda vacio, para que un dato mal
-- formado nunca impida el registro.
--
-- Solo afecta a los usuarios que se registren despues de ejecutar
-- este archivo. Los perfiles que ya existen se actualizan aparte
-- (consulta opcional al final).
-- Ejecutar en Supabase > SQL Editor.
-- ============================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_phone TEXT := btrim(COALESCE(NEW.raw_user_meta_data->>'phone', ''));
BEGIN
  INSERT INTO public.profiles (id, full_name, role, phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    'client',
    CASE WHEN v_phone ~ '^\+[0-9]{7,18}$' THEN v_phone ELSE NULL END
  );
  RETURN NEW;
END;
$$;

-- El trigger on_auth_user_created ya apunta a esta funcion; no hace falta recrearlo.

-- ------------------------------------------------------------
-- Opcional: completar los perfiles que ya existen sin telefono
-- ------------------------------------------------------------
-- UPDATE public.profiles p
-- SET phone = btrim(u.raw_user_meta_data->>'phone')
-- FROM auth.users u
-- WHERE u.id = p.id
--   AND (p.phone IS NULL OR p.phone = '')
--   AND btrim(COALESCE(u.raw_user_meta_data->>'phone', '')) ~ '^\+[0-9]{7,18}$';

-- Verificacion:
-- SELECT pg_get_functiondef('public.handle_new_user'::regproc);