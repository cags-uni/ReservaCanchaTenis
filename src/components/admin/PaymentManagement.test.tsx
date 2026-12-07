import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import PaymentManagement from './PaymentManagement';
import { PaymentStatus, ReservationStatus, type Reservation } from '@/types';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  confirmPayment: vi.fn(),
  rejectPayment: vi.fn(),
  rejectComprobante: vi.fn(),
  getComprobantes: vi.fn(),
  getComprobanteUrl: vi.fn(),
  rows: [] as unknown[],
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: mocks.from, auth: { getSession: vi.fn() } } }));
vi.mock('@/api/auditLog', () => ({
  createAuditLog: vi.fn(),
  getCurrentAdminUser: vi.fn().mockResolvedValue({ id: 'admin-1' }),
}));
vi.mock('@/api/reservation', () => ({
  confirmPayment: mocks.confirmPayment,
  rejectPayment: mocks.rejectPayment,
  rejectComprobante: mocks.rejectComprobante,
}));
vi.mock('@/api/comprobantes', () => ({
  getComprobantesByReservation: mocks.getComprobantes,
  getComprobanteUrl: mocks.getComprobanteUrl,
}));

const makeQuery = () => {
  const query: Record<string, unknown> = {};
  for (const m of ['select', 'neq', 'or', 'order']) query[m] = vi.fn(() => query);
  query.then = (resolve: (value: unknown) => unknown) => resolve({ data: mocks.rows, error: null });
  return query as Record<string, ReturnType<typeof vi.fn>>;
};

const make = (overrides: Partial<Reservation> = {}): Reservation => ({
  id: 'r1',
  court_id: 1,
  user_id: 'user-1',
  date: '2026-06-17',
  start_hour: 10,
  status: ReservationStatus.CONFIRMED,
  payment_status: PaymentStatus.VOUCHER_RECEIVED,
  price: 50,
  customer_name: 'Juan P\u00e9rez',
  customer_phone: '+51987654321',
  voucher_url: null,
  block_reason: null,
  created_by: null,
  created_at: '2026-06-10T10:00:00Z',
  updated_at: '2026-06-10T10:00:00Z',
  ...overrides,
});

const IN_REVIEW = make({ id: 'r1', customer_name: 'Juan P\u00e9rez' });
const UNPAID = make({
  id: 'r2',
  customer_name: 'Ana Torres',
  payment_status: PaymentStatus.PENDING,
  start_hour: 12,
});

const CANCELLED = make({
  id: 'r3',
  customer_name: 'Pedro G\u00f3mez',
  status: ReservationStatus.REJECTED,
  payment_status: PaymentStatus.VOUCHER_RECEIVED,
  start_hour: 14,
});

const comprobante = (id: string, count = 1) => ({
  id,
  user_id: 'user-1',
  file_path: `user-1/${id}.jpg`,
  note: null,
  created_at: '2026-06-12T10:00:00Z',
  reservation_count: count,
});

let query: ReturnType<typeof makeQuery>;

const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement;

describe('PaymentManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rows = [IN_REVIEW, UNPAID];
    query = makeQuery();
    mocks.from.mockImplementation(() => query);
    mocks.getComprobantes.mockResolvedValue({ r1: [comprobante('v1', 2), comprobante('v2')] });
    mocks.getComprobanteUrl.mockResolvedValue('https://signed.example/c.jpg');
    mocks.confirmPayment.mockResolvedValue({ success: true });
    mocks.rejectPayment.mockResolvedValue({ success: true });
    mocks.rejectComprobante.mockResolvedValue({ success: true });
  });
  afterEach(cleanup);

  it('leaves out the requests the administrator has not confirmed yet', async () => {
    render(<PaymentManagement />);
    await screen.findByText('Ana Torres');
    expect(query.neq).toHaveBeenCalledWith('status', 'pending_confirmation');
  });

  it('does not list blocked hours, which have no payment', async () => {
    const BLOCKED = make({
      id: 'b1',
      customer_name: 'BLOQUEADO',
      status: ReservationStatus.CONFIRMED,
      payment_status: PaymentStatus.PENDING,
      price: 0,
      customer_phone: '',
      user_id: null,
      block_reason: 'Mantenimiento',
      start_hour: 16,
    });
    mocks.rows = [IN_REVIEW, UNPAID, BLOCKED];
    render(<PaymentManagement />);
    await screen.findByText('Ana Torres');
    expect(screen.queryByText('BLOQUEADO')).not.toBeInTheDocument();
    expect(screen.queryByText('Mantenimiento')).not.toBeInTheDocument();
  });

  it('keeps a rejected payment, even though its reason is saved in block_reason', async () => {
    const REJECTED_PAYMENT = make({
      id: 'p1',
      customer_name: 'Rosa Lima',
      status: ReservationStatus.REJECTED,
      payment_status: PaymentStatus.REJECTED,
      block_reason: 'Comprobante ilegible',
      start_hour: 17,
    });
    mocks.rows = [IN_REVIEW, REJECTED_PAYMENT];
    render(<PaymentManagement />);
    expect(await screen.findByText('Rosa Lima')).toBeInTheDocument();
  });

  describe('Same count as the menu', () => {
    // The number next to "Pagos" counts every confirmed reservation with a comprobante in review
    it('lists the reservations of the next 60 days, not only up to today', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-06-17T12:00:00Z'));
      try {
        render(<PaymentManagement />);
        await screen.findByText('Ana Torres');

        const filter = query.or.mock.calls[0][0] as string;
        expect(filter).toContain('date.gte.2026-05-18');
        expect(filter).toContain('date.lte.2026-08-16');
        expect(screen.getByLabelText('Fecha fin')).toHaveValue('2026-08-16');
      } finally {
        vi.useRealTimers();
      }
    });

    it('always includes the comprobantes in review, whatever their date', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      expect(query.or.mock.calls[0][0]).toContain(
        'and(status.eq.confirmed,payment_status.eq.voucher_received)'
      );
    });

    it('counts the comprobantes to review like the menu does', async () => {
      mocks.rows = [IN_REVIEW, UNPAID, CANCELLED];
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');

      // Only IN_REVIEW: the cancelled reservation keeps an old payment status but is not counted
      const card = screen.getByText('Comprobantes por revisar').closest('div') as HTMLElement;
      expect(within(card).getByText('1')).toBeInTheDocument();
    });

    it('shows a cancelled reservation as cancelled, without payment actions', async () => {
      mocks.rows = [IN_REVIEW, CANCELLED];
      render(<PaymentManagement />);
      await screen.findByText('Pedro G\u00f3mez');

      const row = rowOf('Pedro G\u00f3mez');
      expect(within(row).getByText('Reserva cancelada')).toBeInTheDocument();
      expect(within(row).queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument();
      expect(within(row).queryByRole('button', { name: /Rechazar/ })).not.toBeInTheDocument();
    });
  });

  it('uses the word comprobante, not voucher', async () => {
    render(<PaymentManagement />);
    await screen.findByText('Ana Torres');
    expect(within(rowOf('Juan P\u00e9rez')).getByText('Comprobante Recibido')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Comprobante Recibido' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/voucher/i);
  });

  it('shows every comprobante of a reservation and how many reservations they cover', async () => {
    render(<PaymentManagement />);
    await screen.findByText('Ana Torres');
    const row = rowOf('Juan P\u00e9rez');

    expect(
      await within(row).findByRole('button', { name: 'Ver comprobante 1 (cubre 2 reservas)' })
    ).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Ver comprobante 2' })).toBeInTheDocument();
    expect(mocks.getComprobantes).toHaveBeenCalledWith(['r1', 'r2']);
  });

  it('opens a comprobante full size', async () => {
    render(<PaymentManagement />);
    await screen.findByText('Ana Torres');
    const thumb = await within(rowOf('Juan P\u00e9rez')).findByRole('button', { name: /Ver comprobante 2/ });
    await waitFor(() => expect(thumb).toBeEnabled());
    fireEvent.click(thumb);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('img', { name: 'Comprobante de pago' })).toHaveAttribute(
      'src',
      'https://signed.example/c.jpg'
    );
  });

  it('still lists the payments when the comprobantes cannot be loaded', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getComprobantes.mockRejectedValue(new Error('denied'));
    render(<PaymentManagement />);
    expect(await screen.findByText('Ana Torres')).toBeInTheDocument();
    expect(screen.getByText('Juan P\u00e9rez')).toBeInTheDocument();
  });

  describe('Reservation with a comprobante in review', () => {
    it('confirms the payment', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      fireEvent.click(within(rowOf('Juan P\u00e9rez')).getByRole('button', { name: 'Confirmar' }));
      await waitFor(() => expect(mocks.confirmPayment).toHaveBeenCalledWith('r1'));
    });

    it('rejects only the comprobante, with a reason, so the client can send another', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      fireEvent.click(within(rowOf('Juan P\u00e9rez')).getByRole('button', { name: 'Rechazar comprobante' }));

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText(/podr\u00e1 subir un nuevo comprobante/)).toBeInTheDocument();
      const reject = within(dialog).getByRole('button', { name: 'Rechazar' });
      expect(reject).toBeDisabled();

      fireEvent.change(within(dialog).getByLabelText(/Motivo del rechazo/), {
        target: { value: 'La captura no se ve' },
      });
      fireEvent.click(reject);

      await waitFor(() =>
        expect(mocks.rejectComprobante).toHaveBeenCalledWith('r1', 'La captura no se ve')
      );
      expect(mocks.rejectPayment).not.toHaveBeenCalled();
    });
  });

  describe('Reservation without a comprobante', () => {
    it('keeps cancelling the unpaid reservation as a separate action', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      const row = rowOf('Ana Torres');
      expect(within(row).queryByRole('button', { name: 'Rechazar comprobante' })).not.toBeInTheDocument();

      fireEvent.click(within(row).getByRole('button', { name: 'Rechazar' }));
      const dialog = await screen.findByRole('dialog');
      fireEvent.change(within(dialog).getByLabelText(/Motivo del rechazo/), {
        target: { value: 'No pag\u00f3' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));

      await waitFor(() => expect(mocks.rejectPayment).toHaveBeenCalledWith('r2', 'No pag\u00f3'));
      expect(mocks.rejectComprobante).not.toHaveBeenCalled();
    });
  });
});