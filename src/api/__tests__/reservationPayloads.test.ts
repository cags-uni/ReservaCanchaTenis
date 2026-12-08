import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { blockSlot, createDirectReservation, createReservation } from '../reservation';

const mocks = vi.hoisted(() => ({
  inserts: [] as Array<{ table: string; payload: Record<string, unknown> }>,
  from: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: { from: mocks.from, rpc: mocks.rpc, storage: {} },
}));
vi.mock('@/api/auditLog', () => ({
  createAuditLog: vi.fn().mockResolvedValue({ success: true }),
  getCurrentAdminUser: vi.fn().mockResolvedValue({ id: 'admin-1', fullName: 'Admin' }),
}));

// ---------------------------------------------------------------------------
// Columns that really exist, read from the SQL migrations. The mocks of the other
// tests accept any field, so a column that does not exist (PGRST204 in production)
// went unnoticed: blocking a slot failed with "Error de base de datos".
// ---------------------------------------------------------------------------
const MIGRATIONS = join(process.cwd(), 'supabase', 'migrations');

function columnsOf(table: string, upToMigration = '99999999999999'): Set<string> {
  const columns = new Set<string>();
  const files = readdirSync(MIGRATIONS)
    .filter((f) => f.endsWith('.sql') && f.slice(0, 14) <= upToMigration)
    .sort();

  for (const file of files) {
    const sql = readFileSync(join(MIGRATIONS, file), 'utf8');

    const create = sql.match(new RegExp(`CREATE TABLE (?:IF NOT EXISTS )?(?:public\\.)?${table} \\(([\\s\\S]*?)\\n\\);`));
    if (create) {
      for (const line of create[1].split('\n').map((l) => l.trim())) {
        const name = line.match(/^([a-z_]+)\s+[A-Za-z]/)?.[1];
        if (name && !['constraint', 'primary', 'unique', 'check', 'foreign'].includes(name)) columns.add(name);
      }
    }

    const alter = new RegExp(`ALTER TABLE (?:public\\.)?${table} ADD COLUMN (?:IF NOT EXISTS )?([a-z_]+)`, 'g');
    for (const m of sql.matchAll(alter)) columns.add(m[1]);
  }
  return columns;
}

const COLUMNS = columnsOf('reservations');
const unknownColumns = (payload: Record<string, unknown>, known: Set<string>) =>
  Object.keys(payload).filter((key) => !known.has(key));

describe('reservations columns read from the migrations', () => {
  it('finds the columns the app relies on', () => {
    for (const column of ['court_id', 'date', 'start_hour', 'status', 'payment_status', 'price', 'customer_name', 'customer_phone', 'block_reason', 'user_id', 'created_by', 'rejection_reason', 'confirmation_notified_at', 'payment_notified_at']) {
      expect(COLUMNS.has(column), column).toBe(true);
    }
  });

  it('has no customer_email column: the app must not send it', () => {
    expect(COLUMNS.has('customer_email')).toBe(false);
  });
});

describe('what is written to reservations only uses columns that exist', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.inserts = [];
    mocks.rpc.mockResolvedValue({ data: true, error: null });
    mocks.from.mockImplementation((table: string) => ({
      insert: (payload: Record<string, unknown>) => {
        mocks.inserts.push({ table, payload });
        const chain = {
          select: () => ({ single: () => Promise.resolve({ data: { id: `res-${mocks.inserts.length}` }, error: null }) }),
        };
        return chain;
      },
    }));
  });

  const reservationInserts = () => mocks.inserts.filter((i) => i.table === 'reservations');

  it('blocking a slot', async () => {
    const result = await blockSlot({ courtId: 'all', date: '2026-12-09', startHour: 11, endHour: 12, reason: 'Torneo' });

    expect(result.success).toBe(true);
    expect(reservationInserts()).toHaveLength(2);
    for (const { payload } of reservationInserts()) {
      expect(unknownColumns(payload, COLUMNS)).toEqual([]);
    }
  });

  it('a reservation made by the client', async () => {
    const result = await createReservation({
      courtId: 1, date: '2026-12-09', startHour: 11, customerName: 'Juan', customerPhone: '+51987654321',
      paymentMethod: 'yape', price: 30, userId: 'user-1',
    });

    expect(result.success).toBe(true);
    expect(unknownColumns(reservationInserts()[0].payload, COLUMNS)).toEqual([]);
  });

  it('a direct reservation', async () => {
    const result = await createDirectReservation({
      courtId: 1, date: '2026-12-09', startHour: 11, customerName: 'Juan', customerPhone: '+51987654321',
      price: 30, paymentMethod: 'cash',
    });

    expect(result.success).toBe(true);
    const { payload } = reservationInserts()[0];
    expect(unknownColumns(payload, COLUMNS)).toEqual([]);
    expect(payload).not.toHaveProperty('customer_email');
  });
});
