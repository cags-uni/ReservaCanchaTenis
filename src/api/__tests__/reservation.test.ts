import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { confirmPayment, rejectPayment, createReservation, cancelReservation } from '../reservation';
import { PaymentStatus, ReservationStatus, type Reservation } from '@/types';

// Mocks are hoisted so the vi.mock factories below can reference them
const { mockSupabase, mockCreateAuditLog, mockGetCurrentAdminUser } = vi.hoisted(() => ({
  mockSupabase: {
    from: vi.fn(),
    rpc: vi.fn().mockResolvedValue({ data: true, error: null }),
    auth: {
      getUser: vi.fn(),
    },
    storage: {
      from: vi.fn().mockReturnValue({
        upload: vi.fn().mockResolvedValue({ error: null }),
        getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl: 'https://example.com/public-url' } }),
      }),
    },
  },
  mockCreateAuditLog: vi.fn(),
  mockGetCurrentAdminUser: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: mockSupabase,
}));

vi.mock('@/api/auditLog', () => ({
  createAuditLog: mockCreateAuditLog,
  getCurrentAdminUser: mockGetCurrentAdminUser,
}));

// Helper to create mock reservation
const createMockReservation = (overrides: Partial<Reservation> = {}): Reservation => ({
  id: 'res-1',
  court_id: 1,
  user_id: null,
  date: '2025-01-15',
  start_hour: 10,
  status: ReservationStatus.PENDING_CONFIRMATION,
  payment_status: PaymentStatus.VOUCHER_RECEIVED,
  price: 50.00,
  customer_name: 'Juan Pérez',
  customer_phone: '987654321',
  voucher_url: 'https://example.com/voucher.jpg',
  block_reason: null,
  created_by: null,
  created_at: '2025-01-10T10:00:00Z',
  updated_at: '2025-01-10T10:00:00Z',
  ...overrides,
});

// Builds a stable `reservations` table mock: the same vi.fn instances are returned on
// every supabase.from('reservations') call, so tests can assert on .update / .insert.
const mockReservationsTable = (existing: Reservation | null = createMockReservation()) => {
  const table = {
    select: vi.fn().mockReturnValue({
      eq: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue(
          existing
            ? { data: existing, error: null }
            : { data: null, error: { message: 'PGRST116: The result contains 0 rows' } }
        ),
      }),
    }),
    update: vi.fn().mockReturnValue({
      eq: vi.fn().mockResolvedValue({ error: null }),
    }),
    insert: vi.fn().mockReturnValue({
      select: vi.fn().mockReturnValue({
        single: vi.fn().mockResolvedValue({ data: createMockReservation(), error: null }),
      }),
    }),
  };
  mockSupabase.from.mockImplementation((name: string) => {
    if (name === 'reservations') return table;
    if (name === 'reservation_audit_log') {
      return { insert: vi.fn().mockResolvedValue({ error: null }) };
    }
    return {};
  });
  return table;
};
describe('Reservation API - Payment Operations', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default mock implementations
    mockGetCurrentAdminUser.mockResolvedValue({ id: 'admin-1', fullName: 'Admin User' });

    mockReservationsTable();
  });

  describe('confirmPayment', () => {
    it('successfully confirms payment for reservation', async () => {
      const reservation = createMockReservation();

      const result = await confirmPayment('res-1');

      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();

      // Verify update was called with correct values
      expect(mockSupabase.from).toHaveBeenCalledWith('reservations');
      expect(mockSupabase.from('reservations').update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'confirmed',
          payment_status: 'paid',
        })
      );
    });

    it('creates audit log entry with correct data', async () => {
      await confirmPayment('res-1');

      expect(mockGetCurrentAdminUser).toHaveBeenCalled();
      expect(mockCreateAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          reservationId: 'res-1',
          userId: 'admin-1',
          action: 'PAYMENT_STATUS_CHANGED',
        })
      );
    });

    it('includes old and new values in audit log', async () => {
      const reservation = createMockReservation();

      await confirmPayment('res-1');

      expect(mockCreateAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          oldValue: { payment_status: PaymentStatus.VOUCHER_RECEIVED },
          newValue: expect.objectContaining({
            payment_status: 'paid',
            status: 'confirmed',
          }),
        })
      );
    });

    it('includes reference number when provided', async () => {
      const reservation = createMockReservation();

      await confirmPayment('res-1', 'REF123456');

      expect(mockCreateAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          newValue: expect.objectContaining({
            reference_number: 'REF123456',
          }),
        })
      );
    });

    it('returns error when reservation not found', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: null,
                  error: { message: 'PGRST116: The result contains 0 rows' },
                }),
              }),
            }),
          };
        }
        return {};
      });

      const result = await confirmPayment('non-existent-id');

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('returns error when update fails', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: createMockReservation(),
                  error: null,
                }),
              }),
            }),
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                error: { message: 'Update failed' },
              }),
            }),
          };
        }
        return {};
      });

      const result = await confirmPayment('res-1');

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('does not create audit log when update fails', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: createMockReservation(),
                  error: null,
                }),
              }),
            }),
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({
                error: { message: 'Update failed' },
              }),
            }),
          };
        }
        return {};
      });

      await confirmPayment('res-1');

      expect(mockCreateAuditLog).not.toHaveBeenCalled();
    });

    it('handles concurrent confirmations gracefully', async () => {
      let callCount = 0;
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockImplementation(() => {
                  callCount++;
                  if (callCount === 1) {
                    return Promise.resolve({
                      data: createMockReservation({ payment_status: 'paid' }),
                      error: null,
                    });
                  }
                  return Promise.resolve({
                    data: createMockReservation(),
                    error: null,
                  });
                }),
              }),
            }),
            update: vi.fn().mockReturnValue({
              eq: vi.fn().mockResolvedValue({ error: null }),
            }),
          };
        }
        return {};
      });

      const result = await confirmPayment('res-1');

      // Should handle the case where payment is already confirmed
      expect(result.success).toBe(true);
    });
  });

  describe('rejectPayment', () => {
    it('successfully rejects payment with reason', async () => {
      const result = await rejectPayment('res-1', 'Voucher no válido - monto incorrecto');

      expect(result.success).toBe(true);
      expect(result.error).toBeUndefined();

      // Verify update was called with correct values
      expect(mockSupabase.from).toHaveBeenCalledWith('reservations');
      expect(mockSupabase.from('reservations').update).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'rejected',
          payment_status: 'rejected',
          block_reason: 'Voucher no válido - monto incorrecto',
        })
      );
    });

    it('creates audit log entry with rejection reason', async () => {
      await rejectPayment('res-1', 'Voucher inválido');

      expect(mockCreateAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          reservationId: 'res-1',
          userId: 'admin-1',
          action: 'PAYMENT_STATUS_CHANGED',
          reason: 'Voucher inválido',
        })
      );
    });

    it('includes old status values in audit log', async () => {
      await rejectPayment('res-1', 'Duplicate payment');

      expect(mockCreateAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          oldValue: expect.objectContaining({
            payment_status: PaymentStatus.VOUCHER_RECEIVED,
            status: ReservationStatus.PENDING_CONFIRMATION,
          }),
          newValue: expect.objectContaining({
            payment_status: 'rejected',
            status: 'rejected',
          }),
        })
      );
    });

    it('returns error when reservation not found', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: null,
                  error: { message: 'PGRST116: The result contains 0 rows' },
                }),
              }),
            }),
          };
        }
        return {};
      });

      const result = await rejectPayment('non-existent-id', 'Test reason');

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('returns error when reason is empty', async () => {
      const result = await rejectPayment('res-1', '');

      expect(result.success).toBe(false);
      expect(result.error).toBe('El motivo del rechazo es obligatorio');
    });

    it('returns error when reason is only whitespace', async () => {
      const result = await rejectPayment('res-1', '   ');

      expect(result.success).toBe(false);
      expect(result.error).toBe('El motivo del rechazo es obligatorio');
    });

    it('overwrites an existing block_reason with the new reason', async () => {
      const table = mockReservationsTable(
        createMockReservation({ block_reason: 'Previous reason' })
      );

      await rejectPayment('res-1', 'New reason');

      expect(table.update).toHaveBeenCalledWith(
        expect.objectContaining({ block_reason: 'New reason' })
      );
    });

    it('trims the reason before saving it', async () => {
      const table = mockReservationsTable();

      await rejectPayment('res-1', '  Monto incorrecto  ');

      expect(table.update).toHaveBeenCalledWith(
        expect.objectContaining({ block_reason: 'Monto incorrecto' })
      );
    });

    it('does not touch the database when the reason is invalid', async () => {
      const table = mockReservationsTable();

      await rejectPayment('res-1', '   ');

      expect(table.update).not.toHaveBeenCalled();
      expect(mockCreateAuditLog).not.toHaveBeenCalled();
    });

    it('handles already rejected reservations', async () => {
      const table = mockReservationsTable(
        createMockReservation({
          status: ReservationStatus.REJECTED,
          payment_status: PaymentStatus.REJECTED,
        })
      );

      const result = await rejectPayment('res-1', 'Another reason');

      expect(result.success).toBe(true);
      // Should still update with the new reason
      expect(table.update).toHaveBeenCalled();
    });
  });

  describe('createReservation', () => {
    it('creates reservation with pending status', async () => {
      const result = await createReservation({
        courtId: 1,
        date: '2025-01-15',
        startHour: 10,
        customerName: 'Test User',
        customerPhone: '987654321',
        paymentMethod: 'yape',
        price: 50.00,
      });

      expect(result.success).toBe(true);
      expect(result.reservationId).toBeDefined();
    });

    it('checks availability through is_slot_available before inserting', async () => {
      await createReservation({
        courtId: 2,
        date: '2025-01-15',
        startHour: 11,
        customerName: 'Test User',
        customerPhone: '987654321',
        paymentMethod: 'yape',
        price: 50.00,
      });

      expect(mockSupabase.rpc).toHaveBeenCalledWith('is_slot_available', {
        p_court_id: 2,
        p_date: '2025-01-15',
        p_start_hour: 11,
      });
    });

    it('rejects without inserting when the slot is already taken', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: false, error: null });
      mockSupabase.from.mockClear();

      const result = await createReservation({
        courtId: 1,
        date: '2025-01-15',
        startHour: 10,
        customerName: 'Test User',
        customerPhone: '987654321',
        paymentMethod: 'yape',
        price: 50.00,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('duplicate_reservation');
      expect(mockSupabase.from).not.toHaveBeenCalledWith('reservations');
    });

    it('still tries to insert when the availability check itself fails', async () => {
      mockSupabase.rpc.mockResolvedValueOnce({ data: null, error: { message: 'rpc unavailable' } });

      const result = await createReservation({
        courtId: 1,
        date: '2025-01-15',
        startHour: 10,
        customerName: 'Test User',
        customerPhone: '987654321',
        paymentMethod: 'yape',
        price: 50.00,
      });

      expect(result.success).toBe(true);
    });
    it('uploads voucher when provided', async () => {
      const mockFile = new File(['test'], 'voucher.jpg', { type: 'image/jpeg' });

      const result = await createReservation({
        courtId: 1,
        date: '2025-01-15',
        startHour: 10,
        customerName: 'Test User',
        customerPhone: '987654321',
        paymentMethod: 'yape',
        price: 50.00,
        voucherImage: mockFile,
      });

      expect(result.success).toBe(true);
      expect(mockSupabase.storage.from).toHaveBeenCalledWith('vouchers');
    });

    it('updates payment_status to voucher_received when voucher uploaded', async () => {
      const mockFile = new File(['test'], 'voucher.jpg', { type: 'image/jpeg' });
      let updateCalled = false;

      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: { id: 'new-res-1' },
                  error: null,
                }),
              }),
            }),
            update: vi.fn().mockImplementation(() => {
              updateCalled = true;
              return {
                eq: vi.fn().mockResolvedValue({ error: null }),
              };
            }),
          };
        }
        return {};
      });

      await createReservation({
        courtId: 1,
        date: '2025-01-15',
        startHour: 10,
        customerName: 'Test User',
        customerPhone: '987654321',
        paymentMethod: 'yape',
        price: 50.00,
        voucherImage: mockFile,
      });

      expect(updateCalled).toBe(true);
    });

    it('creates audit log entry for reservation creation', async () => {
      await createReservation({
        courtId: 1,
        date: '2025-01-15',
        startHour: 10,
        customerName: 'Test User',
        customerPhone: '987654321',
        paymentMethod: 'yape',
        price: 50.00,
      });

      expect(mockCreateAuditLog).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'CREATED',
        })
      );
    });

    it('returns error when insertion fails', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            insert: vi.fn().mockReturnValue({
              select: vi.fn().mockReturnValue({
                single: vi.fn().mockResolvedValue({
                  data: null,
                  error: { message: 'Duplicate reservation' },
                }),
              }),
            }),
          };
        }
        return {};
      });

      const result = await createReservation({
        courtId: 1,
        date: '2025-01-15',
        startHour: 10,
        customerName: 'Test User',
        customerPhone: '987654321',
        paymentMethod: 'yape',
        price: 50.00,
      });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });
  });
});

describe('Payment Status Transitions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetCurrentAdminUser.mockResolvedValue({ id: 'admin-1', fullName: 'Admin User' });
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'reservations') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              single: vi.fn().mockResolvedValue({
                data: createMockReservation(),
                error: null,
              }),
            }),
          }),
          update: vi.fn().mockReturnValue({
            eq: vi.fn().mockResolvedValue({ error: null }),
          }),
        };
      }
      if (table === 'reservation_audit_log') {
        return {
          insert: vi.fn().mockResolvedValue({ error: null }),
        };
      }
      return {};
    });
  });

  it('only allows valid status transitions', async () => {
    // From voucher_received to paid is valid
    const result = await confirmPayment('res-1');
    expect(result.success).toBe(true);
  });

  it('records full state change in audit log', async () => {
    await confirmPayment('res-1');

    const auditCall = mockCreateAuditLog.mock.calls[0][0];
    expect(auditCall.newValue.status).toBe('confirmed');
    expect(auditCall.newValue.payment_status).toBe('paid');
  });

  it('handles reference number validation', async () => {
    await confirmPayment('res-1', 'YAPE123456');

    const auditCall = mockCreateAuditLog.mock.calls[0][0];
    expect(auditCall.newValue.reference_number).toBe('YAPE123456');
  });
});
describe('cancelReservation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSupabase.rpc.mockResolvedValue({ data: null, error: null });
  });

  afterEach(() => {
    // Restore the default used by the availability check in createReservation tests
    mockSupabase.rpc.mockResolvedValue({ data: true, error: null });
  });

  it('cancels through the cancel_own_reservation function', async () => {
    const result = await cancelReservation('res-1', 'Ya no puedo asistir');

    expect(result.success).toBe(true);
    expect(result.message).toBe('Reserva cancelada exitosamente');
    expect(mockSupabase.rpc).toHaveBeenCalledWith('cancel_own_reservation', {
      p_reservation_id: 'res-1',
      p_reason: 'Ya no puedo asistir',
    });
  });

  it('never updates the table directly (RLS does not let clients do it)', async () => {
    await cancelReservation('res-1');
    expect(mockSupabase.from).not.toHaveBeenCalled();
  });

  it('sends a trimmed reason, or null when there is none', async () => {
    await cancelReservation('res-1', '  Lluvia  ');
    expect(mockSupabase.rpc).toHaveBeenLastCalledWith('cancel_own_reservation', {
      p_reservation_id: 'res-1',
      p_reason: 'Lluvia',
    });

    await cancelReservation('res-1', '   ');
    expect(mockSupabase.rpc).toHaveBeenLastCalledWith('cancel_own_reservation', {
      p_reservation_id: 'res-1',
      p_reason: null,
    });

    await cancelReservation('res-1');
    expect(mockSupabase.rpc).toHaveBeenLastCalledWith('cancel_own_reservation', {
      p_reservation_id: 'res-1',
      p_reason: null,
    });
  });

  it.each([
    ['not_authenticated', /Inicia sesi\u00f3n/],
    ['reservation_not_found', /No encontramos esa reserva/],
    ['already_cancelled', /ya estaba cancelada/],
    ['reservation_started', /ya comenz\u00f3/],
  ])('explains the "%s" rejection in Spanish', async (code, expected) => {
    mockSupabase.rpc.mockResolvedValue({ data: null, error: { message: code } });

    const result = await cancelReservation('res-1');

    expect(result.success).toBe(false);
    expect(result.message).toMatch(expected);
    expect(result.error).toBe(code);
  });

  it('reports unexpected database errors without throwing', async () => {
    mockSupabase.rpc.mockResolvedValue({ data: null, error: { message: 'connection reset' } });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await cancelReservation('res-1');

    expect(result.success).toBe(false);
    expect(result.message).toBeTruthy();
    expect(result.error).toBe('connection reset');
    consoleError.mockRestore();
  });

  it('reports a thrown error as a failed result', async () => {
    mockSupabase.rpc.mockRejectedValue(new Error('network down'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

    const result = await cancelReservation('res-1');

    expect(result.success).toBe(false);
    expect(result.error).toBe('network down');
    consoleError.mockRestore();
  });
});