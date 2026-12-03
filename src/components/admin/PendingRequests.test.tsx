import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';
import PendingRequests from './PendingRequests';
import { PaymentStatus, ReservationStatus, type Reservation } from '@/types';

// Mock Supabase
const mockSupabase = {
  from: vi.fn(),
  auth: {
    getUser: vi.fn(),
  },
};

// Mock auditLog API
const mockCreateAuditLog = vi.fn();
const mockGetCurrentAdminUser = vi.fn();

// Mock reservation API
const mockConfirmPayment = vi.fn();
const mockRejectPayment = vi.fn();

vi.mock('@/lib/supabase', () => ({
  supabase: mockSupabase,
}));

vi.mock('@/api/auditLog', () => ({
  createAuditLog: mockCreateAuditLog,
  getCurrentAdminUser: mockGetCurrentAdminUser,
}));

vi.mock('@/api/reservation', () => ({
  confirmPayment: mockConfirmPayment,
  rejectPayment: mockRejectPayment,
}));

// Helper to create mock reservations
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

describe('PendingRequests Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default mock implementations
    mockGetCurrentAdminUser.mockResolvedValue({ id: 'admin-1', fullName: 'Admin User' });

    // Mock supabase.from() for different operations
    mockSupabase.from.mockImplementation((table: string) => {
      if (table === 'reservations') {
        return {
          select: vi.fn().mockReturnValue({
            eq: vi.fn().mockReturnValue({
              order: vi.fn().mockResolvedValue({
                data: [createMockReservation()],
                error: null,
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
  });

  describe('Rendering', () => {
    it('renders loading skeleton while fetching data', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockImplementation(() => new Promise(resolve => setTimeout(() => resolve({ data: [], error: null }), 100))),
              }),
            }),
          };
        }
        return {};
      });

      const { container } = render(<PendingRequests />);

      // Check for skeleton elements
      expect(container.querySelector('[class*="animate-pulse"]')).toBeInTheDocument();
      expect(screen.getByText('Solicitudes Pendientes')).toBeInTheDocument();
    });

    it('renders pending requests list when data is loaded', async () => {
      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
        expect(screen.getByText('987654321')).toBeInTheDocument();
      });
    });

    it('displays customer info correctly', async () => {
      const reservation = createMockReservation({
        customer_name: 'María García',
        customer_phone: '912345678',
      });
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('María García')).toBeInTheDocument();
        expect(screen.getByText('912345678')).toBeInTheDocument();
      });
    });

    it('displays court, date, time, and price correctly', async () => {
      const reservation = createMockReservation({
        court_id: 2,
        date: '2025-02-20',
        start_hour: 14,
        price: 75.00,
      });
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Cancha 2')).toBeInTheDocument();
        expect(screen.getByText('20 de febrero de 2025')).toBeInTheDocument();
        expect(screen.getByText('14:00')).toBeInTheDocument();
        expect(screen.getByText('S/ 75.00')).toBeInTheDocument();
      });
    });

    it('displays voucher thumbnail when voucher_url is present', async () => {
      const reservation = createMockReservation({
        voucher_url: 'https://example.com/voucher.jpg',
      });
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        const voucherButton = screen.getByAltText('Comprobante de pago');
        expect(voucherButton).toBeInTheDocument();
      });
    });

    it('shows empty state when no pending requests', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText(/No hay solicitudes pendientes de pago/i)).toBeInTheDocument();
      });
    });

    it('shows error alert when fetch fails', async () => {
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: null,
                  error: { message: 'Network error' },
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/Network error/i);
      });
    });
  });

  describe('Voucher Zoom/Expand', () => {
    it('opens voucher modal when voucher is clicked', async () => {
      const reservation = createMockReservation({
        voucher_url: 'https://example.com/voucher.jpg',
      });
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        const voucherButton = screen.getByAltText('Comprobante de pago');
        fireEvent.click(voucherButton);
      });

      await waitFor(() => {
        expect(screen.getByText('Comprobante de Pago')).toBeInTheDocument();
        expect(screen.getByAltText('Comprobante de pago')).toBeInTheDocument();
      });
    });

    it('closes voucher modal when close button is clicked', async () => {
      const reservation = createMockReservation({
        voucher_url: 'https://example.com/voucher.jpg',
      });
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        const voucherButton = screen.getByAltText('Comprobante de pago');
        fireEvent.click(voucherButton);
      });

      await waitFor(() => {
        expect(screen.getByText('Comprobante de Pago')).toBeInTheDocument();
      });

      const closeButton = screen.getByRole('button', { name: /cerrar/i });
      fireEvent.click(closeButton);

      await waitFor(() => {
        expect(screen.queryByText('Comprobante de Pago')).not.toBeInTheDocument();
      });
    });
  });

  describe('Search and Filter', () => {
    it('filters reservations by customer name', async () => {
      const reservations = [
        createMockReservation({ id: '1', customer_name: 'Juan Pérez' }),
        createMockReservation({ id: '2', customer_name: 'María García' }),
      ];
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: reservations,
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
        expect(screen.getByText('María García')).toBeInTheDocument();
      });

      const searchInput = screen.getByPlaceholderText(/buscar por nombre o teléfono/i);
      fireEvent.change(searchInput, { target: { value: 'Juan' } });

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
        expect(screen.queryByText('María García')).not.toBeInTheDocument();
      });
    });

    it('filters reservations by phone number', async () => {
      const reservations = [
        createMockReservation({ id: '1', customer_name: 'Juan Pérez', customer_phone: '987654321' }),
        createMockReservation({ id: '2', customer_name: 'María García', customer_phone: '912345678' }),
      ];
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: reservations,
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const searchInput = screen.getByPlaceholderText(/buscar por nombre o teléfono/i);
      fireEvent.change(searchInput, { target: { value: '987654321' } });

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
        expect(screen.queryByText('María García')).not.toBeInTheDocument();
      });
    });

    it('filters reservations by date', async () => {
      const reservations = [
        createMockReservation({ id: '1', date: '2025-01-15' }),
        createMockReservation({ id: '2', date: '2025-02-20' }),
      ];
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: reservations,
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('15 de enero de 2025')).toBeInTheDocument();
        expect(screen.getByText('20 de febrero de 2025')).toBeInTheDocument();
      });

      const dateFilter = screen.getByLabelText(/filtrar por fecha/i);
      fireEvent.change(dateFilter, { target: { value: '2025-01-15' } });

      await waitFor(() => {
        expect(screen.getByText('15 de enero de 2025')).toBeInTheDocument();
        expect(screen.queryByText('20 de febrero de 2025')).not.toBeInTheDocument();
      });
    });
  });

  describe('Approval Flow', () => {
    it('calls confirmPayment when approve button is clicked', async () => {
      mockConfirmPayment.mockResolvedValue({ success: true });

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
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

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const approveButton = screen.getByRole('button', { name: /aprobar pago/i });
      fireEvent.click(approveButton);

      await waitFor(() => {
        expect(mockConfirmPayment).toHaveBeenCalledWith('res-1');
      });
    });

    it('shows loading state during approval', async () => {
      mockConfirmPayment.mockImplementation(() => new Promise(resolve => setTimeout(() => resolve({ success: true }), 100)));

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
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

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const approveButton = screen.getByRole('button', { name: /aprobar pago/i });
      fireEvent.click(approveButton);

      // Button should be disabled and show loading state
      expect(screen.getByRole('button', { name: /aprobar pago/i })).toBeDisabled();
    });

    it('shows error when approval fails', async () => {
      mockConfirmPayment.mockResolvedValue({ success: false, error: 'Payment already processed' });

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const approveButton = screen.getByRole('button', { name: /aprobar pago/i });
      fireEvent.click(approveButton);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/Payment already processed/i);
      });
    });

    it('refreshes list after successful approval', async () => {
      mockConfirmPayment.mockResolvedValue({ success: true });

      const reservations = [
        createMockReservation({ id: '1', customer_name: 'Juan Pérez' }),
        createMockReservation({ id: '2', customer_name: 'María García' }),
      ];
      const fetchedReservations = [reservations[0]]; // Only first one after approval

      let callCount = 0;
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockImplementation(() => {
                  callCount++;
                  if (callCount === 1) {
                    return Promise.resolve({ data: reservations, error: null });
                  }
                  return Promise.resolve({ data: fetchedReservations, error: null });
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

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
        expect(screen.getByText('María García')).toBeInTheDocument();
      });

      const approveButton = screen.getByRole('button', { name: /aprobar pago/i });
      fireEvent.click(approveButton);

      await waitFor(() => {
        expect(mockConfirmPayment).toHaveBeenCalled();
      });
    });
  });

  describe('Rejection Flow', () => {
    it('opens rejection modal when reject button is clicked', async () => {
      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const rejectButton = screen.getByRole('button', { name: /rechazar/i });
      fireEvent.click(rejectButton);

      await waitFor(() => {
        expect(screen.getByText('Rechazar Solicitud')).toBeInTheDocument();
        expect(screen.getByLabelText(/motivo del rechazo/i)).toBeInTheDocument();
      });
    });

    it('closes rejection modal when cancel is clicked', async () => {
      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const rejectButton = screen.getByRole('button', { name: /rechazar/i });
      fireEvent.click(rejectButton);

      await waitFor(() => {
        expect(screen.getByText('Rechazar Solicitud')).toBeInTheDocument();
      });

      const cancelButton = screen.getByRole('button', { name: /cancelar/i });
      fireEvent.click(cancelButton);

      await waitFor(() => {
        expect(screen.queryByText('Rechazar Solicitud')).not.toBeInTheDocument();
      });
    });

    it('calls rejectPayment when rejection is confirmed with reason', async () => {
      mockRejectPayment.mockResolvedValue({ success: true });

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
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

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const rejectButton = screen.getByRole('button', { name: /rechazar/i });
      fireEvent.click(rejectButton);

      await waitFor(() => {
        expect(screen.getByText('Rechazar Solicitud')).toBeInTheDocument();
      });

      const reasonTextarea = screen.getByLabelText(/motivo del rechazo/i);
      fireEvent.change(reasonTextarea, { target: { value: 'Voucher no válido - monto incorrecto' } });

      const confirmRejectButton = screen.getByRole('button', { name: /rechazar/i, exact: false });
      fireEvent.click(confirmRejectButton);

      await waitFor(() => {
        expect(mockRejectPayment).toHaveBeenCalledWith('res-1', 'Voucher no válido - monto incorrecto');
      });
    });

    it('disables reject button when reason is empty', async () => {
      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const rejectButton = screen.getByRole('button', { name: /rechazar/i });
      fireEvent.click(rejectButton);

      await waitFor(() => {
        expect(screen.getByText('Rechazar Solicitud')).toBeInTheDocument();
      });

      const confirmRejectButton = screen.getByRole('button', { name: /rechazar/i, exact: false });
      expect(confirmRejectButton).toBeDisabled();
    });

    it('trims whitespace from rejection reason', async () => {
      mockRejectPayment.mockResolvedValue({ success: true });

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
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

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const rejectButton = screen.getByRole('button', { name: /rechazar/i });
      fireEvent.click(rejectButton);

      await waitFor(() => {
        expect(screen.getByText('Rechazar Solicitud')).toBeInTheDocument();
      });

      const reasonTextarea = screen.getByLabelText(/motivo del rechazo/i);
      fireEvent.change(reasonTextarea, { target: { value: '   Voucher inválido   ' } });

      const confirmRejectButton = screen.getByRole('button', { name: /rechazar/i, exact: false });
      fireEvent.click(confirmRejectButton);

      await waitFor(() => {
        expect(mockRejectPayment).toHaveBeenCalledWith('res-1', 'Voucher inválido');
      });
    });

    it('shows error when rejection fails', async () => {
      mockRejectPayment.mockResolvedValue({ success: false, error: 'Cannot reject already confirmed reservation' });

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
                }),
              }),
            }),
          };
        }
        return {};
      });

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const rejectButton = screen.getByRole('button', { name: /rechazar/i });
      fireEvent.click(rejectButton);

      await waitFor(() => {
        expect(screen.getByText('Rechazar Solicitud')).toBeInTheDocument();
      });

      const reasonTextarea = screen.getByLabelText(/motivo del rechazo/i);
      fireEvent.change(reasonTextarea, { target: { value: 'Voucher inválido' } });

      const confirmRejectButton = screen.getByRole('button', { name: /rechazar/i, exact: false });
      fireEvent.click(confirmRejectButton);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent(/Cannot reject already confirmed reservation/i);
      });
    });
  });

  describe('Audit Log Recording', () => {
    it('creates audit log entry on payment approval', async () => {
      mockConfirmPayment.mockResolvedValue({ success: true });
      mockCreateAuditLog.mockResolvedValue({ success: true });

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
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

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const approveButton = screen.getByRole('button', { name: /aprobar pago/i });
      fireEvent.click(approveButton);

      await waitFor(() => {
        expect(mockCreateAuditLog).toHaveBeenCalledWith(
          expect.objectContaining({
            reservationId: 'res-1',
            action: 'PAYMENT_STATUS_CHANGED',
          })
        );
      });
    });

    it('creates audit log entry on payment rejection', async () => {
      mockRejectPayment.mockResolvedValue({ success: true });
      mockCreateAuditLog.mockResolvedValue({ success: true });

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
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

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const rejectButton = screen.getByRole('button', { name: /rechazar/i });
      fireEvent.click(rejectButton);

      await waitFor(() => {
        expect(screen.getByText('Rechazar Solicitud')).toBeInTheDocument();
      });

      const reasonTextarea = screen.getByLabelText(/motivo del rechazo/i);
      fireEvent.change(reasonTextarea, { target: { value: 'Voucher no válido' } });

      const confirmRejectButton = screen.getByRole('button', { name: /rechazar/i, exact: false });
      fireEvent.click(confirmRejectButton);

      await waitFor(() => {
        expect(mockCreateAuditLog).toHaveBeenCalledWith(
          expect.objectContaining({
            reservationId: 'res-1',
            action: 'PAYMENT_STATUS_CHANGED',
            reason: 'Voucher no válido',
          })
        );
      });
    });

    it('includes old and new values in audit log', async () => {
      mockConfirmPayment.mockResolvedValue({ success: true });
      mockCreateAuditLog.mockResolvedValue({ success: true });

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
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

      render(<PendingRequests />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const approveButton = screen.getByRole('button', { name: /aprobar pago/i });
      fireEvent.click(approveButton);

      await waitFor(() => {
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
    });
  });

  describe('onRefresh Callback', () => {
    it('calls onRefresh after successful approval', async () => {
      const onRefresh = vi.fn();
      mockConfirmPayment.mockResolvedValue({ success: true });

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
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

      render(<PendingRequests onRefresh={onRefresh} />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const approveButton = screen.getByRole('button', { name: /aprobar pago/i });
      fireEvent.click(approveButton);

      await waitFor(() => {
        expect(onRefresh).toHaveBeenCalledTimes(1);
      });
    });

    it('calls onRefresh after successful rejection', async () => {
      const onRefresh = vi.fn();
      mockRejectPayment.mockResolvedValue({ success: true });

      const reservation = createMockReservation();
      mockSupabase.from.mockImplementation((table: string) => {
        if (table === 'reservations') {
          return {
            select: vi.fn().mockReturnValue({
              eq: vi.fn().mockReturnValue({
                order: vi.fn().mockResolvedValue({
                  data: [reservation],
                  error: null,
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

      render(<PendingRequests onRefresh={onRefresh} />);

      await waitFor(() => {
        expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      });

      const rejectButton = screen.getByRole('button', { name: /rechazar/i });
      fireEvent.click(rejectButton);

      await waitFor(() => {
        expect(screen.getByText('Rechazar Solicitud')).toBeInTheDocument();
      });

      const reasonTextarea = screen.getByLabelText(/motivo del rechazo/i);
      fireEvent.change(reasonTextarea, { target: { value: 'Voucher no válido' } });

      const confirmRejectButton = screen.getByRole('button', { name: /rechazar/i, exact: false });
      fireEvent.click(confirmRejectButton);

      await waitFor(() => {
        expect(onRefresh).toHaveBeenCalledTimes(1);
      });
    });
  });
});