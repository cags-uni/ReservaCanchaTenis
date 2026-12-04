import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import AuditLogViewer from './AuditLogViewer';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  logsResult: { data: [] as unknown[], error: null as unknown, count: 0 },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: mocks.from, auth: { getSession: vi.fn() } } }));

// Chainable, awaitable stand-in for a Supabase query
const makeQuery = (result: () => unknown) => {
  const query: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'gte', 'lte', 'order', 'range']) query[m] = () => query;
  query.then = (resolve: (value: unknown) => unknown) => resolve(result());
  return query;
};

const LOG = {
  id: 1,
  reservation_id: 'res-1',
  user_id: 'u1',
  action: 'CREATED',
  old_value: null,
  new_value: { customer_name: 'Pedro' },
  reason: null,
  ip_address: null,
  created_at: '2026-06-15T17:00:00Z',
};

describe('AuditLogViewer', () => {
  beforeEach(() => {
    mocks.logsResult = { data: [LOG], error: null, count: 1 };
    mocks.from.mockReset();
    mocks.from.mockImplementation((table: string) =>
      table === 'profiles'
        ? makeQuery(() => ({ data: [{ id: 'u1', full_name: 'Ana Torres' }], error: null }))
        : makeQuery(() => mocks.logsResult)
    );
  });
  afterEach(cleanup);

  it('loads the logs from the real tables', async () => {
    render(<AuditLogViewer />);
    expect(await screen.findByRole('cell', { name: 'Ana Torres' })).toBeInTheDocument();

    const tables = mocks.from.mock.calls.map(([table]) => table);
    expect(tables).toContain('reservation_audit_log');
    expect(tables).toContain('profiles');
    expect(tables).not.toContain('user_profiles');
  });

  it('shows the logs even when the profiles cannot be read', async () => {
    mocks.from.mockImplementation((table: string) =>
      table === 'profiles'
        ? makeQuery(() => ({ data: null, error: { message: 'denied' } }))
        : makeQuery(() => mocks.logsResult)
    );
    render(<AuditLogViewer />);
    // Falls back to the user id
    expect(await screen.findByRole('cell', { name: 'u1' })).toBeInTheDocument();
  });

  it('shows an error when the logs cannot be loaded', async () => {
    mocks.logsResult = { data: [], error: { message: 'permission denied' }, count: 0 };
    render(<AuditLogViewer />);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No se pudieron cargar los registros'
    );
  });
});