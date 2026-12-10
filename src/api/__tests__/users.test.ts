import { describe, it, expect, vi, beforeEach } from 'vitest';
import { listUsers, setUserRole, USERS_PAGE_SIZE } from '../users';

const mocks = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { rpc: mocks.rpc } }));

const row = (overrides: Record<string, unknown> = {}) => ({
  user_id: 'u1',
  full_name: 'Ana Admin',
  phone: '+51911222333',
  role: 'administrator',
  email: 'ana@club.com',
  created_at: '2026-01-10T15:00:00Z',
  last_sign_in_at: '2026-06-01T12:00:00Z',
  total_count: 2,
  ...overrides,
});

describe('listUsers', () => {
  beforeEach(() => {
    mocks.rpc.mockReset();
    mocks.rpc.mockResolvedValue({ data: [row(), row({ user_id: 'u2', full_name: 'Beto', last_sign_in_at: null })], error: null });
  });

  it('asks the database function for the administrators of the first page', async () => {
    await listUsers({ role: 'administrator', page: 0, search: '' });
    expect(mocks.rpc).toHaveBeenCalledWith('admin_list_users', {
      p_search: null,
      p_role: 'administrator',
      p_limit: USERS_PAGE_SIZE,
      p_offset: 0,
    });
  });

  it('sends the trimmed search and the offset of the page', async () => {
    await listUsers({ role: 'client', page: 2, search: '  ana ' });
    expect(mocks.rpc).toHaveBeenCalledWith('admin_list_users', {
      p_search: 'ana',
      p_role: 'client',
      p_limit: USERS_PAGE_SIZE,
      p_offset: 2 * USERS_PAGE_SIZE,
    });
  });

  it('does not filter by role for "all"', async () => {
    await listUsers({ role: 'all' });
    expect(mocks.rpc.mock.calls[0][1].p_role).toBeNull();
  });

  it('turns the rows into users and reads the total from them', async () => {
    mocks.rpc.mockResolvedValue({ data: [row({ total_count: '45' }), row({ user_id: 'u2', total_count: '45' })], error: null });
    const { users, total } = await listUsers({});
    expect(total).toBe(45);
    expect(users[0]).toEqual({
      id: 'u1',
      fullName: 'Ana Admin',
      phone: '+51911222333',
      role: 'administrator',
      email: 'ana@club.com',
      createdAt: '2026-01-10T15:00:00Z',
      lastSignInAt: '2026-06-01T12:00:00Z',
    });
  });

  it('returns an empty page with total 0', async () => {
    mocks.rpc.mockResolvedValue({ data: [], error: null });
    expect(await listUsers({})).toEqual({ users: [], total: 0 });
  });

  it('refuses in Spanish when the user is not an administrator', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'not_authorized' } });
    await expect(listUsers({})).rejects.toThrow('No tienes permiso para gestionar usuarios.');
  });
});

describe('setUserRole', () => {
  beforeEach(() => {
    mocks.rpc.mockReset();
    mocks.rpc.mockResolvedValue({ data: null, error: null });
  });

  it('calls the database function with the user and the role', async () => {
    expect(await setUserRole('u2', 'administrator')).toEqual({ success: true });
    expect(mocks.rpc).toHaveBeenCalledWith('admin_set_user_role', { p_user_id: 'u2', p_role: 'administrator' });
  });

  it.each([
    ['cannot_demote_self', /No puedes quitarte el rol de administrador a ti mismo/],
    ['last_admin', /\u00faltimo administrador/],
    ['not_authorized', /No tienes permiso/],
    ['user_not_found', /No se encontr\u00f3 al usuario/],
    ['role_unchanged', /ya ten\u00eda ese rol/],
    ['invalid_role', /no es v\u00e1lido/],
  ])('explains "%s" in Spanish', async (code, message) => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: code } });
    const result = await setUserRole('u2', 'client');
    expect(result.success).toBe(false);
    expect(result.error).toMatch(message);
  });

  it('reports an unknown database error without technical details', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom', code: '42P01' } });
    const result = await setUserRole('u2', 'client');
    expect(result.success).toBe(false);
    expect(result.error).toBeTruthy();
    expect(result.error).not.toBe('boom');
  });

  it('reports a connection failure', async () => {
    mocks.rpc.mockRejectedValue(new Error('Failed to fetch'));
    const result = await setUserRole('u2', 'client');
    expect(result.success).toBe(false);
  });
});