import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import PaymentManagement from './PaymentManagement';
import { CLUB_NAME } from '@/lib/club';
import { PaymentStatus, ReservationStatus, type Reservation } from '@/types';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  confirmPayment: vi.fn(),
  rejectPayment: vi.fn(),
  rejectComprobante: vi.fn(),
  markClientNotified: vi.fn(),
  getComprobantes: vi.fn(),
  getComprobanteUrl: vi.fn(),
  rows: [] as unknown[],
  /** What the query for payments still to thank returns */
  paidRows: [] as unknown[],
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
  markClientNotified: mocks.markClientNotified,
}));
vi.mock('@/api/comprobantes', () => ({
  getComprobantesByReservation: mocks.getComprobantes,
  getComprobanteUrl: mocks.getComprobanteUrl,
}));

// Two queries run on 'reservations': the payments table and the payments still to thank
// (recognised by its filter payment_status = paid).
const makeQuery = () => {
  const query: Record<string, unknown> = {};
  let toThank = false;
  for (const m of ['select', 'neq', 'or', 'is', 'order']) query[m] = vi.fn(() => query);
  query.eq = vi.fn((column: string, value: string) => {
    if (column === 'payment_status' && value === 'paid') toThank = true;
    return query;
  });
  query.then = (resolve: (value: unknown) => unknown) =>
    resolve({ data: toThank ? mocks.paidRows : mocks.rows, error: null });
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
const queries: ReturnType<typeof makeQuery>[] = [];

const rowOf = (name: string) => screen.getByText(name).closest('tr') as HTMLElement;

describe('PaymentManagement', () => {
  beforeEach(() => {
    // The default date range is relative to today: pin it so the fixtures (June 2026) fall inside
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-17T12:00:00Z'));
    vi.clearAllMocks();
    mocks.rows = [IN_REVIEW, UNPAID];
    mocks.paidRows = [];
    mocks.markClientNotified.mockResolvedValue({ success: true });
    // Every call to from() gets its own query, like Supabase
    mocks.from.mockImplementation(() => {
      query = makeQuery();
      queries.push(query);
      return query;
    });
    queries.length = 0;
    mocks.getComprobantes.mockResolvedValue({ r1: [comprobante('v1', 2), comprobante('v2')] });
    mocks.getComprobanteUrl.mockResolvedValue('https://signed.example/c.jpg');
    mocks.confirmPayment.mockResolvedValue({ success: true });
    mocks.rejectPayment.mockResolvedValue({ success: true });
    mocks.rejectComprobante.mockResolvedValue({ success: true });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('leaves out the requests the administrator has not confirmed yet', async () => {
    render(<PaymentManagement />);
    await screen.findByText('Ana Torres');
    expect(queries[0].neq).toHaveBeenCalledWith('status', 'pending_confirmation');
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

  describe('Filters', () => {
    const OLD = make({ id: 'o1', customer_name: 'Luis Antiguo', date: '2026-01-10', payment_status: PaymentStatus.PAID });
    const OLD_REVIEW = make({ id: 'o2', customer_name: 'Marta Lejana', date: '2026-01-12' });

    it('lists only the payments inside the date range', async () => {
      mocks.rows = [UNPAID, OLD];
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      expect(screen.queryByText('Luis Antiguo')).not.toBeInTheDocument();
    });

    it('applies a new date range to the list', async () => {
      mocks.rows = [UNPAID, OLD];
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');

      fireEvent.change(screen.getByLabelText('Fecha inicio'), { target: { value: '2026-01-01' } });
      fireEvent.change(screen.getByLabelText('Fecha fin'), { target: { value: '2026-01-31' } });

      expect(await screen.findByText('Luis Antiguo')).toBeInTheDocument();
      expect(screen.queryByText('Ana Torres')).not.toBeInTheDocument();
    });

    it('keeps the filters on screen while an empty range reloads', async () => {
      mocks.rows = [];
      render(<PaymentManagement />);
      await screen.findByLabelText('Fecha inicio');
      fireEvent.change(screen.getByLabelText('Fecha inicio'), { target: { value: '2026-06-01' } });
      expect(screen.getByLabelText('Fecha inicio')).toBeInTheDocument();
    });

    it('no longer offers a payment method filter', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      expect(screen.queryByLabelText('Método de pago')).not.toBeInTheDocument();
    });

    it('warns about comprobantes to review outside the range and widens it on request', async () => {
      mocks.rows = [UNPAID, OLD_REVIEW];
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      expect(screen.queryByText('Marta Lejana')).not.toBeInTheDocument();
      expect(screen.getByText(/1 comprobante por revisar fuera de este rango/)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Ampliar el rango' }));

      expect(await screen.findByText('Marta Lejana')).toBeInTheDocument();
      expect(screen.getByLabelText('Fecha inicio')).toHaveValue('2026-01-12');
      expect(screen.queryByText(/fuera de este rango/)).not.toBeInTheDocument();
    });

    it('restores every filter with "Restablecer filtros"', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      const reset = screen.getByRole('button', { name: 'Restablecer filtros' });
      expect(reset).toBeDisabled();

      fireEvent.change(screen.getByLabelText('Buscar'), { target: { value: 'zzz' } });
      fireEvent.change(screen.getByLabelText('Estado de pago'), { target: { value: 'paid' } });
      fireEvent.change(screen.getByLabelText('Fecha fin'), { target: { value: '2026-07-01' } });
      expect(reset).toBeEnabled();

      fireEvent.click(reset);

      expect(screen.getByLabelText('Buscar')).toHaveValue('');
      expect(screen.getByLabelText('Estado de pago')).toHaveValue('all');
      expect(screen.getByLabelText('Fecha inicio')).toHaveValue('2026-05-18');
      expect(screen.getByLabelText('Fecha fin')).toHaveValue('2026-08-16');
      expect(reset).toBeDisabled();
      expect(await screen.findByText('Ana Torres')).toBeInTheDocument();
    });
  });  describe('Same count as the menu', () => {
    // The number next to "Pagos" counts every confirmed reservation with a comprobante in review
    it('lists the reservations of the next 60 days, not only up to today', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-06-17T12:00:00Z'));
      try {
        render(<PaymentManagement />);
        await screen.findByText('Ana Torres');

        const filter = queries[0].or.mock.calls[0][0] as string;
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
      expect(queries[0].or.mock.calls[0][0]).toContain(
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

  describe('WhatsApp to the client', () => {
    // Paid reservations the client has not been thanked for yet, as the database returns them
    const PAID_1 = make({ id: 'p1', payment_status: PaymentStatus.PAID, start_hour: 9 });
    const PAID_2 = make({ id: 'p2', payment_status: PaymentStatus.PAID, start_hour: 18 });
    const PAID_ANA = make({
      id: 'p3',
      user_id: 'user-2',
      customer_name: 'Ana Torres',
      customer_phone: '+51911222333',
      payment_status: PaymentStatus.PAID,
    });

    const thanksLink = (name: string) =>
      screen.getByRole('link', { name: new RegExp('WhatsApp a ' + name) }) as HTMLAnchorElement;
    const thanksQuery = () =>
      queries.find((q) => q.eq.mock.calls.some(([col]: string[]) => col === 'payment_status'));

    it('has no WhatsApp button on each reservation', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument();
      expect(screen.queryByText('Pagos confirmados')).not.toBeInTheDocument();
    });

    it('asks for the confirmed payments the client was not thanked for, whatever their date', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');

      const q = thanksQuery()!;
      expect(q.eq).toHaveBeenCalledWith('payment_status', 'paid');
      expect(q.neq).toHaveBeenCalledWith('status', 'rejected');
      expect(q.is).toHaveBeenCalledWith('payment_notified_at', null);
      expect(q.is).toHaveBeenCalledWith('block_reason', null);
      expect(q.or).not.toHaveBeenCalled(); // no date range
    });

    it('shows the thank-you for payments confirmed earlier, right after loading the page', async () => {
      mocks.paidRows = [PAID_1];
      render(<PaymentManagement />);

      await screen.findByText('Pagos confirmados');
      const text = decodeURIComponent(thanksLink('Juan').href.split('&text=')[1]);
      expect(text).toBe(
        `\u00a1Hola Juan P\u00e9rez! \u{1F3BE} Te escribimos del ${CLUB_NAME}. \u00a1Gracias por tu pago!`
      );
      expect(thanksLink('Juan').href).toContain('phone=51987654321');
    });

    it('appears after the administrator confirms a payment', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      expect(screen.queryByText('Pagos confirmados')).not.toBeInTheDocument();

      mocks.paidRows = [PAID_1]; // what the database returns once the payment is saved
      fireEvent.click(within(rowOf('Juan P\u00e9rez')).getByRole('button', { name: 'Confirmar' }));
      await screen.findByText('Pagos confirmados');
      expect(mocks.confirmPayment).toHaveBeenCalledWith('r1');
    });

    it('sends one message for all the payments of a client', async () => {
      mocks.paidRows = [PAID_1, PAID_2, PAID_ANA];
      render(<PaymentManagement />);

      await screen.findByText(/2 reservas pagadas/);
      expect(screen.getByText(/^1 reserva pagada/)).toBeInTheDocument(); // Ana
      expect(screen.getAllByRole('link', { name: /WhatsApp/ })).toHaveLength(2); // Juan and Ana
    });

    it('does not thank for a payment that could not be confirmed', async () => {
      mocks.confirmPayment.mockResolvedValue({ success: false, error: 'Ya fue atendida.' });
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      fireEvent.click(within(rowOf('Juan P\u00e9rez')).getByRole('button', { name: 'Confirmar' }));
      await screen.findByText('Ya fue atendida.');
      expect(screen.queryByText('Pagos confirmados')).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument();
    });

    it('keeps the thank-you after opening WhatsApp, until the administrator says it was sent', async () => {
      mocks.paidRows = [PAID_1];
      render(<PaymentManagement />);
      await screen.findByText('Pagos confirmados');

      fireEvent.click(thanksLink('Juan'));
      expect(mocks.markClientNotified).not.toHaveBeenCalled();
      expect(screen.getByText('Pagos confirmados')).toBeInTheDocument();
    });

    it('calls the button "Mensaje Enviado" and records the payments of that client only', async () => {
      mocks.paidRows = [PAID_1, PAID_2, PAID_ANA];
      render(<PaymentManagement />);
      await screen.findByText(/2 reservas pagadas/);
      expect(screen.queryByRole('button', { name: 'Ocultar' })).not.toBeInTheDocument();

      mocks.paidRows = [PAID_ANA]; // after saving, Juan's payments are no longer returned
      const juan = screen.getByText(/2 reservas pagadas/).closest('li') as HTMLElement;
      fireEvent.click(within(juan).getByRole('button', { name: 'Mensaje Enviado' }));

      await waitFor(() => expect(mocks.markClientNotified).toHaveBeenCalledWith(['p1', 'p2'], 'payment'));
      await waitFor(() => expect(screen.queryByText(/2 reservas pagadas/)).not.toBeInTheDocument());
      expect(screen.getByText(/^1 reserva pagada/)).toBeInTheDocument();
    });

    it('keeps the thank-you and says why when it could not be recorded', async () => {
      mocks.markClientNotified.mockResolvedValue({ success: false, error: 'Sin permiso.' });
      mocks.paidRows = [PAID_1];
      render(<PaymentManagement />);
      await screen.findByText('Pagos confirmados');

      fireEvent.click(screen.getByRole('button', { name: 'Mensaje Enviado' }));
      expect(await screen.findByText('Sin permiso.')).toBeInTheDocument();
      expect(screen.getByText('Pagos confirmados')).toBeInTheDocument();
    });
  });

  it('shows the whole hour range, not only the start', async () => {
    render(<PaymentManagement />);
    await screen.findByText('Ana Torres');
    // UNPAID starts at 12:00
    expect(within(rowOf('Ana Torres')).getByText(/12:00\s*\u2013\s*13:00/)).toBeInTheDocument();
  });

  describe('Exporting', () => {
    it('writes the whole hour range in the CSV', async () => {
      const blobs: Blob[] = [];
      const createObjectURL = vi.fn((blob: Blob) => {
        blobs.push(blob);
        return 'blob:payments';
      });
      Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      fireEvent.click(screen.getByRole('button', { name: 'Exportar CSV' }));

      expect(click).toHaveBeenCalled();
      const text = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsText(blobs[0]);
      });
      const [header, ...lines] = text.split('\n');
      expect(header).toContain('Hora');
      expect(lines.some((line) => line.includes('Ana Torres') && line.includes('12:00 - 13:00'))).toBe(true);
      click.mockRestore();
    });
  });

  describe('On a phone', () => {
    const matchMedia = (matches: boolean) =>
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: () => ({
          matches,
          addEventListener: () => {},
          removeEventListener: () => {},
        }),
      });
    afterEach(() => {
      // jsdom has no matchMedia: back to the wide-screen table
      delete (window as unknown as { matchMedia?: unknown }).matchMedia;
    });

    it('shows one card per payment instead of a table', async () => {
      matchMedia(true);
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');

      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      const list = screen.getByRole('list', { name: 'Pagos' });
      expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    });

    it('shows everything of a payment in its card, with the hour range', async () => {
      matchMedia(true);
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');

      const card = screen.getByText('Ana Torres').closest('li') as HTMLElement;
      expect(within(card).getByText('Pendiente')).toBeInTheDocument();
      expect(within(card).getByText(/12:00\s*\u2013\s*13:00/)).toBeInTheDocument();
      expect(within(card).getByText('S/ 50.00')).toBeInTheDocument();
      expect(within(card).getByRole('button', { name: 'Escribir a Ana Torres sobre su pago' })).toBeInTheDocument();
      expect(within(card).getByRole('button', { name: 'Marcar Recibido' })).toBeInTheDocument();
      expect(within(card).getByRole('button', { name: 'Rechazar' })).toBeInTheDocument();
    });

    it('confirms a payment from its card', async () => {
      matchMedia(true);
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');

      const card = screen.getByText('Juan P\u00e9rez').closest('li') as HTMLElement;
      fireEvent.click(within(card).getByRole('button', { name: 'Confirmar' }));
      await waitFor(() => expect(mocks.confirmPayment).toHaveBeenCalledWith('r1'));
    });

    it('keeps the table on wide screens', async () => {
      matchMedia(false);
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      expect(screen.getByRole('table')).toBeInTheDocument();
      expect(screen.queryByRole('list', { name: 'Pagos' })).not.toBeInTheDocument();
    });
  });

  describe('Writing to a client about the payment', () => {
    const ANA_2 = make({
      id: 'r5',
      customer_name: 'Ana Torres',
      payment_status: PaymentStatus.PENDING,
      court_id: 2,
      start_hour: 19,
      price: 40,
    });
    const open = async (name: string) => {
      fireEvent.click(screen.getByRole('button', { name: `Escribir a ${name} sobre su pago` }));
      return screen.findByRole('dialog');
    };
    const preview = () => screen.getByTestId('follow-up-preview').textContent ?? '';

    it('starts from the reservation of the row, with the reminder text for an unpaid one', async () => {
      mocks.rows = [IN_REVIEW, { ...UNPAID, user_id: 'user-2' }, { ...ANA_2, user_id: 'user-2' }];
      render(<PaymentManagement />);
      await screen.findAllByText('Ana Torres');
      const buttons = screen.getAllByRole('button', { name: 'Escribir a Ana Torres sobre su pago' });
      fireEvent.click(buttons[0]);
      const dialog = await screen.findByRole('dialog');

      expect(within(dialog).getByLabelText('Tipo de mensaje')).toHaveValue('unpaid');
      expect(preview()).toContain('Hola Ana Torres!');
      expect(preview()).toContain(
        'a\u00fan no hemos recibido tu pago. Por favor sube tu comprobante en \u00abMis reservas\u00bb para regularizar las siguientes reservas:'
      );
      // Only the reservation of the row, not the other one of the same client
      expect(preview().match(/Cancha:/g)).toHaveLength(1);
    });

    it('can include more reservations of the same client, and not those of other clients', async () => {
      mocks.rows = [IN_REVIEW, { ...UNPAID, user_id: 'user-2' }, { ...ANA_2, user_id: 'user-2' }];
      render(<PaymentManagement />);
      await screen.findAllByText('Ana Torres');
      fireEvent.click(screen.getAllByRole('button', { name: 'Escribir a Ana Torres sobre su pago' })[0]);
      const dialog = await screen.findByRole('dialog');

      const boxes = within(dialog).getAllByRole('checkbox');
      expect(boxes).toHaveLength(2); // Juan's reservation is not offered
      expect(boxes.filter((b) => (b as HTMLInputElement).checked)).toHaveLength(1);

      boxes.filter((b) => !(b as HTMLInputElement).checked).forEach((b) => fireEvent.click(b));
      expect(preview().match(/Cancha:/g)).toHaveLength(2);
      expect(preview()).toContain('Monto: S/ 40.00');

      fireEvent.click(boxes[0]);
      expect(preview().match(/Cancha:/g)).toHaveLength(1);
    });

    it('changes the text with the type of message, and lets the administrator edit it', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      const dialog = await open('Ana Torres');

      fireEvent.change(within(dialog).getByLabelText('Tipo de mensaje'), { target: { value: 'partial' } });
      expect(preview()).toContain('vemos que el monto es insuficiente');
      expect((within(dialog).getByLabelText('Texto del mensaje') as HTMLTextAreaElement).value).toContain(
        'vemos que el monto es insuficiente'
      );

      fireEvent.change(within(dialog).getByLabelText('Texto del mensaje'), {
        target: { value: 'Te esperamos el viernes.' },
      });
      expect(preview()).toContain(`${CLUB_NAME}. Te esperamos el viernes.`);
      expect(preview()).not.toContain('vemos que el monto es insuficiente');
    });

    it('suggests the rejected-payment text for a cancelled reservation', async () => {
      mocks.rows = [IN_REVIEW, CANCELLED];
      render(<PaymentManagement />);
      await screen.findByText('Pedro G\u00f3mez');
      const dialog = await open('Pedro G\u00f3mez');
      expect(within(dialog).getByLabelText('Tipo de mensaje')).toHaveValue('rejected');
      expect(preview()).toContain(
        'No pudimos validar tu pago. Por favor revisa tu comprobante y vuelve a subirlo en \u00abMis reservas\u00bb para regularizar las siguientes reservas:'
      );
    });

    it('opens WhatsApp with the message the administrator sees', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      const dialog = await open('Ana Torres');

      const link = within(dialog).getByRole('link', { name: /WhatsApp a Ana Torres/ }) as HTMLAnchorElement;
      expect(link.href).toContain('phone=51987654321');
      expect(decodeURIComponent(link.href.split('&text=')[1])).toBe(preview());
    });

    it('closes without sending anything', async () => {
      render(<PaymentManagement />);
      await screen.findByText('Ana Torres');
      const dialog = await open('Ana Torres');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cerrar' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });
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