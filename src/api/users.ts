import { supabase } from '@/lib/supabase';
import { handleDatabaseError } from '@/utils/databaseErrors';

export type UserRoleValue = 'client' | 'administrator';
/** Which users the list shows. */
export type RoleFilter = UserRoleValue | 'all';

export const USERS_PAGE_SIZE = 20;

export interface ManagedUser {
  id: string;
  fullName: string;
  phone: string | null;
  role: UserRoleValue;
  email: string | null;
  createdAt: string;
  lastSignInAt: string | null;
}

/** Row returned by the database function admin_list_users. */
interface UserRow {
  user_id: string;
  full_name: string;
  phone: string | null;
  role: UserRoleValue;
  email: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  total_count: number | string;
}

/** The functions refuse with these codes (RAISE EXCEPTION in migration 10). */
const USER_ERROR_MESSAGES: Record<string, string> = {
  not_authorized: 'No tienes permiso para gestionar usuarios.',
  invalid_role: 'El rol indicado no es v\u00e1lido.',
  user_not_found: 'No se encontr\u00f3 al usuario.',
  role_unchanged: 'El usuario ya ten\u00eda ese rol.',
  cannot_demote_self:
    'No puedes quitarte el rol de administrador a ti mismo. P\u00eddeselo a otro administrador.',
  last_admin: 'No se puede quitar al \u00faltimo administrador: el sistema no puede quedar sin uno.',
};

const messageFor = (error: { message?: string }): string => {
  const known = error.message ? USER_ERROR_MESSAGES[error.message] : undefined;
  if (known) return known;
  const handled = handleDatabaseError(error);
  console.error('[Users] error:', handled.logMessage);
  return handled.userMessage;
};

/**
 * One page of users with their e-mail and last sign-in (administrator operation).
 * The e-mail lives in the authentication table, so it comes from a database function that
 * only answers administrators.
 */
export async function listUsers(options: {
  search?: string;
  role?: RoleFilter;
  page?: number;
}): Promise<{ users: ManagedUser[]; total: number }> {
  const page = Math.max(options.page ?? 0, 0);
  const { data, error } = await supabase.rpc('admin_list_users', {
    p_search: options.search?.trim() || null,
    p_role: !options.role || options.role === 'all' ? null : options.role,
    p_limit: USERS_PAGE_SIZE,
    p_offset: page * USERS_PAGE_SIZE,
  });

  if (error) throw new Error(messageFor(error));

  const rows = (data ?? []) as UserRow[];
  return {
    total: rows.length > 0 ? Number(rows[0].total_count) : 0,
    users: rows.map((r) => ({
      id: r.user_id,
      fullName: r.full_name,
      phone: r.phone,
      role: r.role,
      email: r.email,
      createdAt: r.created_at,
      lastSignInAt: r.last_sign_in_at,
    })),
  };
}

/**
 * Make a user an administrator, or back to client (administrator operation).
 * The database function checks the rules and writes the audit log.
 */
export async function setUserRole(
  userId: string,
  role: UserRoleValue
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.rpc('admin_set_user_role', { p_user_id: userId, p_role: role });
    if (error) return { success: false, error: messageFor(error) };
    return { success: true };
  } catch (error) {
    const handled = handleDatabaseError(error);
    console.error('[Users] role change error:', handled.logMessage);
    return { success: false, error: handled.userMessage };
  }
}