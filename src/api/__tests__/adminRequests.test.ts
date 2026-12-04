import { describe, it, expect, vi, beforeEach } from 'vitest';
import { confirmReservation, rejectReservation, rejectComprobante } from '../reservation';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  createAuditLog: vi.fn(),
  getCurrentAdminUser: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: mocks.from, rpc: vi.fn(), storage: {} } }));
vi.mock('@/api/auditLog', () => ({
  createAuditLog: mocks.createAuditLog,
  getCurrentAdminUser: mocks.getCurrentAdminUser,
}));

// supabase.from('reservations').update(values).eq(...).eq(...).select('id')
const mockUpdate = (result: { data: unknown; error: unknown }) => {
  const filters: Array<[string, unknown]> = [];
  const chain: Record<string, unknown> = {};
  chain.eq = vi.fn((column: string, value: unknown) => {
    filters.push([column, value]);
    return chain;
  });
  chain.select = vi.fn().mockResolvedValue(result);
  const update = vi.fn(() => chain);
  mocks.from.mockReturnValue({ update });
  return { update, filters };
};

describe('Admin handling of reservation requests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentAdminUser.mockResolvedValue({ id: 'admin-1', fullName: 'Admin' });
    mocks.createAuditLog.mockResolvedValue(undefined);
  });

  describe('confirmReservation', () => {
    it('confirms a pending request without touching the payment', async () => {
      const { update, filters } = mockUpdate({ data: [{ id: 'r1' }], error: null });

      const result = await confirmReservation('r1');

      expect(result).toEqual({ success: true });
      const values = (update.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
      expect(values).toMatchObject({ status: 'confirmed', updated_by: 'admin-1' });
      expect(values).not.toHaveProperty('payment_status');
      expect(filters).toEqual([
        ['id', 'r1'],
        ['status', 'pending_confirmation'],
      ]);
    });

    it('writes the audit entry', async () => {
      mockUpdate({ data: [{ id: 'r1' }], error: null });
      await confirmReservation('r1');
      expect(mocks.createAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          reservationId: 'r1',
          userId: 'admin-1',
          action: 'STATUS_CHANGED',
          newValue: { status: 'confirmed' },
        })
      );
    });

    it('does not overwrite a request that is no longer pending', async () => {
      mockUpdate({ data: [], error: null });
      const result = await confirmReservation('r1');
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/ya fue atendida/);
      expect(mocks.createAuditLog).not.toHaveBeenCalled();
    });

    it('returns the database error', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      mockUpdate({ data: null, error: { message: 'boom', code: '42501' } });
      const result = await confirmReservation('r1');
      expect(result.success).toBe(false);
      expect(mocks.createAuditLog).not.toHaveBeenCalled();
    });
  });

  describe('rejectReservation', () => {
    it('rejects with the reason the client will see', async () => {
      const { update, filters } = mockUpdate({ data: [{ id: 'r1' }], error: null });

      const result = await rejectReservation('r1', '  Cancha en mantenimiento ');

      expect(result).toEqual({ success: true });
      expect((update.mock.calls[0] as unknown[])[0]).toMatchObject({
        status: 'rejected',
        rejection_reason: 'Cancha en mantenimiento',
        updated_by: 'admin-1',
      });
      expect(filters).toContainEqual(['status', 'pending_confirmation']);
      expect(mocks.createAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'REJECTED', reason: 'Cancha en mantenimiento' })
      );
    });

    it('requires a reason', async () => {
      const result = await rejectReservation('r1', '   ');
      expect(result).toEqual({ success: false, error: 'El motivo del rechazo es obligatorio' });
      expect(mocks.from).not.toHaveBeenCalled();
    });

    it('does not overwrite a request that is no longer pending', async () => {
      mockUpdate({ data: [], error: null });
      const result = await rejectReservation('r1', 'Motivo');
      expect(result.success).toBe(false);
      expect(mocks.createAuditLog).not.toHaveBeenCalled();
    });
  });

  describe('rejectComprobante', () => {
    it('rejects the payment but keeps the reservation confirmed', async () => {
      const { update, filters } = mockUpdate({ data: [{ id: 'r1' }], error: null });

      const result = await rejectComprobante('r1', 'La captura no se ve');

      expect(result).toEqual({ success: true });
      const values = (update.mock.calls[0] as unknown[])[0] as Record<string, unknown>;
      expect(values).toMatchObject({
        payment_status: 'rejected',
        rejection_reason: 'La captura no se ve',
      });
      expect(values).not.toHaveProperty('status');
      expect(filters).toContainEqual(['status', 'confirmed']);
      expect(mocks.createAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'PAYMENT_STATUS_CHANGED', reason: 'La captura no se ve' })
      );
    });

    it('requires a reason', async () => {
      const result = await rejectComprobante('r1', '');
      expect(result.success).toBe(false);
      expect(mocks.from).not.toHaveBeenCalled();
    });

    it('fails when the reservation is not confirmed any more', async () => {
      mockUpdate({ data: [], error: null });
      const result = await rejectComprobante('r1', 'Motivo');
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/pendiente de pago/);
    });
  });
});