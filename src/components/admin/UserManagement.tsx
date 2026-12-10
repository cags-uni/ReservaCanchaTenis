import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Modal, Skeleton } from '@/components';
import useAuth from '@/context/AuthContext';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { formatDateToDD_MM_AAAA } from '@/lib/dateUtils';
import { formatAuditDate } from '@/lib/auditLogDisplay';
import { formatPhoneForDisplay } from '@/lib/whatsappUtils';
import {
  listUsers,
  setUserRole,
  USERS_PAGE_SIZE,
  type ManagedUser,
  type RoleFilter,
  type UserRoleValue,
} from '@/api/users';

const SEARCH_DELAY_MS = 300;

const ROLE_FILTERS: { value: RoleFilter; label: string }[] = [
  { value: 'administrator', label: 'Administradores' },
  { value: 'client', label: 'Clientes' },
  { value: 'all', label: 'Todos' },
];

const ROLE_LABEL: Record<UserRoleValue, string> = {
  administrator: 'Administrador',
  client: 'Cliente',
};

const ROLE_COLOR: Record<UserRoleValue, string> = {
  administrator: 'bg-green-100 text-green-700',
  client: 'bg-gray-100 text-gray-700',
};

const EMPTY_TEXT: Record<RoleFilter, string> = {
  administrator: 'No hay administradores',
  client: 'No hay clientes',
  all: 'No hay usuarios',
};

/** Who the role change is about, and which way it goes. */
interface PendingChange {
  user: ManagedUser;
  newRole: UserRoleValue;
}

/**
 * Administrators of the system: list the users and turn a client into an administrator or an
 * administrator back into a client. It opens on the administrators; the clients are one
 * filter (or one search) away. The rules (nobody removes their own role, the last administrator
 * stays) are enforced by the database function, which also writes the audit log.
 */
const UserManagement: React.FC = () => {
  const { user: me } = useAuth();
  const isMobile = useMediaQuery('(max-width: 767px)');

  const [roleFilter, setRoleFilter] = useState<RoleFilter>('administrator');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);

  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [change, setChange] = useState<PendingChange | null>(null);
  const [saving, setSaving] = useState(false);
  const [changeError, setChangeError] = useState<string | null>(null);

  // Only the answer to the latest request is used
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const result = await listUsers({ search, role: roleFilter, page });
      if (id !== requestId.current) return;
      // The last page can disappear after a role change: go back one page
      if (result.users.length === 0 && page > 0 && result.total > 0) {
        setPage((p) => Math.max(p - 1, 0));
        return;
      }
      setUsers(result.users);
      setTotal(result.total);
    } catch (err) {
      if (id !== requestId.current) return;
      setError(err instanceof Error ? err.message : 'No se pudo cargar la lista de usuarios');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [search, roleFilter, page]);

  useEffect(() => {
    void load();
  }, [load]);

  // Search as the administrator types, without a request per key
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch((prev) => {
        const next = searchInput.trim();
        if (next !== prev) setPage(0);
        return next;
      });
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const chooseFilter = (value: RoleFilter) => {
    setRoleFilter(value);
    setPage(0);
    setNotice(null);
  };

  const openChange = (target: ManagedUser) => {
    setChange({ user: target, newRole: target.role === 'administrator' ? 'client' : 'administrator' });
    setChangeError(null);
    setNotice(null);
  };

  const closeChange = () => {
    if (saving) return;
    setChange(null);
    setChangeError(null);
  };

  const confirmChange = async () => {
    if (!change || saving) return;
    setSaving(true);
    setChangeError(null);
    const result = await setUserRole(change.user.id, change.newRole);
    setSaving(false);

    if (!result.success) {
      setChangeError(result.error || 'No se pudo cambiar el rol');
      return;
    }

    setNotice(
      change.newRole === 'administrator'
        ? `${change.user.fullName} ahora es administrador. Debe recargar la p\u00e1gina o volver a entrar para ver el panel.`
        : `${change.user.fullName} ahora es cliente.`
    );
    setChange(null);
    await load();
  };

  const isSelf = (target: ManagedUser) => target.id === me?.id;

  const actionButton = (target: ManagedUser) => {
    const demote = target.role === 'administrator';
    const blocked = demote && isSelf(target);
    return (
      <Button
        variant={demote ? 'outline' : 'primary'}
        size="sm"
        onClick={() => openChange(target)}
        disabled={blocked}
        title={blocked ? 'No puedes quitarte el rol a ti mismo' : undefined}
        aria-label={`${demote ? 'Quitar administrador a' : 'Hacer administrador a'} ${target.fullName}`}
      >
        {demote ? 'Quitar administrador' : 'Hacer administrador'}
      </Button>
    );
  };

  const nameWithBadge = (target: ManagedUser) => (
    <span className="font-medium text-gray-900">
      {target.fullName}
      {isSelf(target) && (
        <span className="ml-2 rounded-full bg-blue-100 px-2 py-0.5 text-xs font-medium text-blue-700">{'T\u00fa'}</span>
      )}
    </span>
  );

  const roleBadge = (target: ManagedUser) => (
    <span className={`px-2 py-1 text-xs font-medium rounded-full ${ROLE_COLOR[target.role]}`}>
      {ROLE_LABEL[target.role]}
    </span>
  );

  // formatDateToDD_MM_AAAA reads a "YYYY-MM-DD" string; the database returns a full timestamp,
  // so it gets a Date (shown in the Lima time zone)
  const registeredOn = (target: ManagedUser) => formatDateToDD_MM_AAAA(new Date(target.createdAt));

  const lastSignIn = (target: ManagedUser) =>
    target.lastSignInAt ? formatAuditDate(target.lastSignInAt) : 'Nunca';

  const from = total === 0 ? 0 : page * USERS_PAGE_SIZE + 1;
  const to = Math.min((page + 1) * USERS_PAGE_SIZE, total);
  const lastPage = Math.max(Math.ceil(total / USERS_PAGE_SIZE) - 1, 0);

  const emptyText = (
    <>
      {loading
        ? 'Cargando...'
        : search
        ? `${EMPTY_TEXT[roleFilter]} que coincidan con \u00ab${search}\u00bb`
        : EMPTY_TEXT[roleFilter]}
    </>
  );

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-gray-900">Usuarios</h2>
        <p className="text-sm text-gray-500">
          Convierte a un cliente en administrador o devu&eacute;lvelo a cliente. Para encontrar a un
          cliente, cambia el filtro a &laquo;Clientes&raquo; o busca por nombre, correo o tel&eacute;fono.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <label htmlFor="user-search" className="sr-only">
            Buscar usuario
          </label>
          <input
            id="user-search"
            type="search"
            placeholder={'Buscar por nombre, correo o tel\u00e9fono...'}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
          />
        </div>
        <div>
          <label htmlFor="user-role-filter" className="sr-only">
            Filtrar por rol
          </label>
          <select
            id="user-role-filter"
            value={roleFilter}
            onChange={(e) => chooseFilter(e.target.value as RoleFilter)}
            className="w-full sm:w-auto px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
          >
            {ROLE_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {notice && (
        <Alert type="success" dismissible onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && (
        <Alert type="error" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Card className="overflow-hidden">
        {loading && users.length === 0 ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} width="100%" height={48} />
            ))}
          </div>
        ) : users.length === 0 ? (
          <p className="px-4 py-8 text-center text-gray-500">{emptyText}</p>
        ) : isMobile ? (
          <ul aria-label="Usuarios" className="divide-y divide-gray-200">
            {users.map((u) => (
              <li key={u.id} className="space-y-2 px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p>{nameWithBadge(u)}</p>
                    <p className="text-sm text-gray-500 break-all">{u.email ?? '-'}</p>
                    <p className="text-sm text-gray-500">{u.phone ? formatPhoneForDisplay(u.phone) : '-'}</p>
                  </div>
                  <span className="shrink-0">{roleBadge(u)}</span>
                </div>
                <p className="text-xs text-gray-500">
                  Registrado el {registeredOn(u)} &middot; &Uacute;ltimo ingreso: {lastSignIn(u)}
                </p>
                <div className="flex justify-end">{actionButton(u)}</div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  {['Nombre', 'Correo', 'Tel\u00e9fono', 'Rol', 'Registrado', '\u00daltimo ingreso', 'Acci\u00f3n'].map((h, i) => (
                    <th
                      key={h}
                      className={`px-4 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider ${
                        i === 6 ? 'text-right' : 'text-left'
                      }`}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4 text-sm">{nameWithBadge(u)}</td>
                    <td className="px-4 py-4 text-sm text-gray-600">{u.email ?? '-'}</td>
                    <td className="px-4 py-4 text-sm text-gray-600">
                      {u.phone ? formatPhoneForDisplay(u.phone) : '-'}
                    </td>
                    <td className="px-4 py-4">{roleBadge(u)}</td>
                    <td className="px-4 py-4 text-sm text-gray-600">{registeredOn(u)}</td>
                    <td className="px-4 py-4 text-sm text-gray-600">{lastSignIn(u)}</td>
                    <td className="px-4 py-4 text-right">{actionButton(u)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 flex items-center justify-between gap-3">
          <span className="text-sm text-gray-500">
            {total === 0 ? '0 usuarios' : `${from}\u2013${to} de ${total}`}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setPage((p) => p - 1)} disabled={page === 0 || loading}>
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => p + 1)}
              disabled={page >= lastPage || loading}
            >
              Siguiente
            </Button>
          </div>
        </div>
      </Card>

      <Modal
        isOpen={!!change}
        onClose={closeChange}
        title={change?.newRole === 'administrator' ? 'Hacer administrador' : 'Quitar administrador'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={closeChange} disabled={saving}>
              Cancelar
            </Button>
            <Button
              variant={change?.newRole === 'administrator' ? 'primary' : 'danger'}
              onClick={() => void confirmChange()}
              isLoading={saving}
            >
              Confirmar
            </Button>
          </>
        }
      >
        {change && (
          <div className="space-y-3">
            <p className="text-gray-700">
              {change.newRole === 'administrator' ? (
                <>
                  &iquest;Convertir a <strong>{change.user.fullName}</strong>
                  {change.user.email ? ` (${change.user.email})` : ''} en administrador? Podr&aacute; ver y
                  gestionar reservas, pagos, usuarios y la configuraci&oacute;n del club.
                </>
              ) : (
                <>
                  &iquest;Devolver a <strong>{change.user.fullName}</strong>
                  {change.user.email ? ` (${change.user.email})` : ''} a cliente? Perder&aacute; el acceso al
                  panel de administraci&oacute;n.
                </>
              )}
            </p>
            {changeError && (
              <Alert type="error" dismissible onDismiss={() => setChangeError(null)}>
                {changeError}
              </Alert>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};

export default UserManagement;