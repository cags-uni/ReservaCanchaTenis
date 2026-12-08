import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminCalendar from './AdminCalendar';
import type { Reservation, Court, ReservationStatus, PaymentStatus } from '@/types';

// Queries the component runs:
//   courts       -> select('*').eq('is_active', true).order('id')
//   reservations -> select('*').order('date').order('start_hour') | update({ status }).eq('id', id)
const mocks = vi.hoisted(() => {
  const db = {
    courts: [] as unknown[],
    reservations: [] as unknown[],
    reservationsError: null as null | { message: string },
  };
  const eqUpdate = vi.fn();
  const update = vi.fn(() => ({ eq: eqUpdate }));
  const reservationsSelect = vi.fn(() => ({
    order: () => ({
      order: () =>
        Promise.resolve({
          data: db.reservationsError ? null : db.reservations,
          error: db.reservationsError,
        }),
    }),
  }));
  const courtsSelect = vi.fn(() => ({
    eq: () => ({ order: () => Promise.resolve({ data: db.courts, error: null }) }),
  }));
  const from = vi.fn((table: string) =>
    table === 'courts' ? { select: courtsSelect } : { select: reservationsSelect, update }
  );
  return {
    db,
    eqUpdate,
    update,
    from,
    reservationsSelect,
    blockSlot: vi.fn(),
    confirmReservation: vi.fn(),
    cancelReservationAsAdmin: vi.fn(),
    refreshBlocked: vi.fn(),
  };
});

vi.mock('@/lib/supabase', () => ({ supabase: { from: mocks.from } }));

vi.mock('@/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks')>()),
  useBlockedSlots: () => ({ refresh: mocks.refreshBlocked, blockedSlots: [] }),
}));

vi.mock('@/api/reservation', () => ({
  blockSlot: mocks.blockSlot,
  confirmReservation: mocks.confirmReservation,
  cancelReservationAsAdmin: mocks.cancelReservationAsAdmin,
}));

vi.mock('@/api/auditLog', () => ({
  createAuditLog: vi.fn().mockResolvedValue({ success: true }),
  getCurrentAdminUser: vi.fn().mockResolvedValue({ id: 'admin-1', name: 'Admin' }),
}));

// Fixed "today": Monday, June 15, 2026 (12:00 in Lima)
const NOW = new Date('2026-06-15T17:00:00Z');
const TODAY = '2026-06-15';

const mockCourts: Court[] = [
  { id: 1, name: 'Cancha 1', is_active: true, created_at: '2026-01-01T00:00:00Z' },
  { id: 2, name: 'Cancha 2', is_active: true, created_at: '2026-01-01T00:00:00Z' },
];

const makeReservation = (overrides: Partial<Reservation> = {}): Reservation => ({
  id: '1',
  court_id: 1,
  user_id: 'user-1',
  date: TODAY,
  start_hour: 10,
  status: 'pending_confirmation' as ReservationStatus,
  payment_status: 'pending' as PaymentStatus,
  price: 50,
  customer_name: 'Juan P\u00e9rez',
  customer_phone: '999999999',
  voucher_url: null,
  block_reason: null,
  created_by: null,
  created_at: '2026-06-01T10:00:00Z',
  updated_at: '2026-06-01T10:00:00Z',
  ...overrides,
});

const pendingJuan = makeReservation();
const confirmedMaria = makeReservation({
  id: '2',
  court_id: 2,
  start_hour: 14,
  status: 'confirmed' as ReservationStatus,
  payment_status: 'paid' as PaymentStatus,
  price: 60,
  customer_name: 'Mar\u00eda Garc\u00eda',
  customer_phone: '888888888',
});

const renderCalendar = async (reservations: Reservation[] = [pendingJuan, confirmedMaria]) => {
  mocks.db.reservations = reservations;
  const view = render(<AdminCalendar />);
  await screen.findByRole('heading', { level: 2 });
  return view;
};

/** Grid cell of a day of the month (June 2026 has no repeated numbers above 4). */
const cell = (day: number, nth = 0) =>
  screen.getAllByText(String(day), { selector: 'span' })[nth].closest('div[class*="min-h-"]') as HTMLElement;

const heading = () => screen.getByRole('heading', { level: 2 });
const money = (amount: string) => new RegExp(`S/\\s*${amount.replace('.', '\\.')}`);

describe('AdminCalendar', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    vi.clearAllMocks();
    mocks.db.courts = mockCourts;
    mocks.db.reservations = [];
    mocks.db.reservationsError = null;
    mocks.eqUpdate.mockResolvedValue({ error: null });
    mocks.blockSlot.mockResolvedValue({ success: true, error: null });
    mocks.confirmReservation.mockResolvedValue({ success: true });
    mocks.cancelReservationAsAdmin.mockResolvedValue({ success: true });
    mocks.refreshBlocked.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe('Loading and errors', () => {
    it('shows a skeleton while the data loads', async () => {
      let resolveReservations: (value: { data: unknown[]; error: null }) => void = () => {};
      mocks.reservationsSelect.mockImplementationOnce(() => ({
        order: () => ({ order: () => new Promise((resolve) => (resolveReservations = resolve)) }),
      }));

      const { container } = render(<AdminCalendar />);
      expect(container.querySelector('.animate-pulse')).not.toBeNull();
      expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument();

      // Let the courts query finish, then release the reservations one
      await waitFor(() => expect(mocks.reservationsSelect).toHaveBeenCalled());
      resolveReservations({ data: [], error: null });
      expect(await screen.findByRole('heading', { level: 2 })).toBeInTheDocument();
    });

    it('shows the error with a retry button', async () => {
      mocks.db.reservationsError = { message: 'Sin conexi\u00f3n' };
      render(<AdminCalendar />);

      expect(await screen.findByText(/Sin conexi\u00f3n/)).toBeInTheDocument();

      mocks.db.reservationsError = null;
      fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
      expect(await screen.findByRole('heading', { level: 2 })).toBeInTheDocument();
    });
  });

  describe('Calendar display', () => {
    it('shows the current month and year', async () => {
      await renderCalendar();
      expect(heading()).toHaveTextContent('Junio de 2026');
    });

    it('shows the day headers (D L M M J V S)', async () => {
      await renderCalendar();
      for (const letter of ['D', 'L', 'J', 'V', 'S']) {
        expect(screen.getAllByText(letter, { selector: 'div' })).toHaveLength(1);
      }
      expect(screen.getAllByText('M', { selector: 'div' })).toHaveLength(2);
    });

    it('has navigation buttons and a "Hoy" button', async () => {
      await renderCalendar();
      expect(screen.getByLabelText('Mes anterior')).toBeInTheDocument();
      expect(screen.getByLabelText('Mes siguiente')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Hoy' })).toBeInTheDocument();
    });

    it('navigates between months and back to today', async () => {
      await renderCalendar();

      fireEvent.click(screen.getByLabelText('Mes anterior'));
      expect(heading()).toHaveTextContent('Mayo de 2026');

      fireEvent.click(screen.getByLabelText('Mes siguiente'));
      fireEvent.click(screen.getByLabelText('Mes siguiente'));
      expect(heading()).toHaveTextContent('Julio de 2026');

      fireEvent.click(screen.getByRole('button', { name: 'Hoy' }));
      expect(heading()).toHaveTextContent('Junio de 2026');
    });

    it('draws at least five weeks of days', async () => {
      const { container } = await renderCalendar();
      expect(container.querySelectorAll('div[class*="min-h-"]').length).toBeGreaterThanOrEqual(35);
    });

    it("highlights today's date", async () => {
      await renderCalendar();
      expect(screen.getByText('15', { selector: 'span' })).toHaveClass('bg-green-600');
    });
  });

  describe('Reservations on the calendar', () => {
    it("shows each day's reservations as events with court and time", async () => {
      await renderCalendar();
      const events = within(cell(15)).getAllByRole('button');
      expect(events).toHaveLength(2);
      expect(events[0]).toHaveTextContent('Cancha 1');
      expect(events[0]).toHaveTextContent('10:00 - 11:00 AM');
      expect(events[1]).toHaveTextContent('Cancha 2');
      expect(events[1]).toHaveTextContent('2:00 - 3:00 PM');
    });

    it('shows the whole hour range, also when it crosses noon', async () => {
      await renderCalendar([makeReservation({ id: 'noon', start_hour: 11 })]);
      expect(within(cell(15)).getByRole('button')).toHaveTextContent('11:00 AM - 12:00 PM');
    });

    it('lists the courts in order within each hour, whatever the order they came in', async () => {
      await renderCalendar([
        makeReservation({ id: 'c2-10', court_id: 2, start_hour: 10, customer_name: 'Ana Dos' }),
        makeReservation({ id: 'c1-11', court_id: 1, start_hour: 11, customer_name: 'Beto Uno' }),
        makeReservation({ id: 'c1-10', court_id: 1, start_hour: 10, customer_name: 'Carla Uno' }),
        makeReservation({ id: 'c2-11', court_id: 2, start_hour: 11, customer_name: 'Dino Dos' }),
      ]);

      const labels = within(cell(15))
        .getAllByRole('button')
        .map((b) => b.textContent ?? '');
      expect(labels[0]).toContain('Cancha 1');
      expect(labels[0]).toContain('10:00 - 11:00 AM');
      expect(labels[1]).toContain('Cancha 2');
      expect(labels[1]).toContain('10:00 - 11:00 AM');
      expect(labels[2]).toContain('Cancha 1');
      expect(labels[2]).toContain('11:00 AM - 12:00 PM');

      // Same order in the detail of the day
      const names = ['Carla Uno', 'Ana Dos', 'Beto Uno', 'Dino Dos'];
      const positions = names.map((n) => document.body.innerHTML.indexOf(n));
      expect(positions).toEqual([...positions].sort((a, b) => a - b));
    });

    it('colors events by status', async () => {
      const blocked = makeReservation({
        id: '3',
        start_hour: 16,
        customer_name: 'BLOQUEADO',
        block_reason: 'Mantenimiento',
      });
      await renderCalendar([pendingJuan, confirmedMaria, blocked]);

      const [pending, confirmed, blockedEvent] = within(cell(15)).getAllByRole('button');
      expect(pending).toHaveClass('bg-yellow-100');
      expect(confirmed).toHaveClass('bg-green-100');
      expect(blockedEvent).toHaveClass('bg-red-100');
    });

    it('shows only three events per day and counts the rest', async () => {
      const many = [8, 9, 10, 11, 12].map((hour) => makeReservation({ id: `r${hour}`, start_hour: hour }));
      await renderCalendar(many);

      expect(within(cell(15)).getAllByRole('button')).toHaveLength(3);
      expect(within(cell(15)).getByText('+2 m\u00e1s')).toBeInTheDocument();
    });

    it('ignores reservations of other months', async () => {
      await renderCalendar([makeReservation({ date: '2026-07-15' })]);
      expect(within(cell(15)).queryAllByRole('button')).toHaveLength(0);
    });

    it('has a color legend', async () => {
      await renderCalendar();
      expect(screen.getByText('Confirmado/Pagado')).toBeInTheDocument();
      expect(screen.getByText('Rechazado/Bloqueado')).toBeInTheDocument();
      // "Completado" is also an option of the status filter, so scope it to the legend
      expect(screen.getByText('Completado', { selector: 'span' })).toBeInTheDocument();
    });
  });

  describe('Filtering', () => {
    it('offers the court filters and selects "Todas las canchas" by default', async () => {
      await renderCalendar();
      expect(screen.getByRole('button', { name: 'Todas las canchas' })).toHaveClass('bg-green-600');
      expect(screen.getByRole('button', { name: 'Cancha 1' })).not.toHaveClass('bg-green-600');
      expect(screen.getByRole('button', { name: 'Cancha 2' })).not.toHaveClass('bg-green-600');
    });

    it('filters the events by court', async () => {
      await renderCalendar();

      fireEvent.click(screen.getByRole('button', { name: 'Cancha 1' }));
      let events = within(cell(15)).getAllByRole('button');
      expect(events).toHaveLength(1);
      expect(events[0]).toHaveTextContent('Cancha 1');

      fireEvent.click(screen.getByRole('button', { name: 'Cancha 2' }));
      events = within(cell(15)).getAllByRole('button');
      expect(events).toHaveLength(1);
      expect(events[0]).toHaveTextContent('Cancha 2');

      fireEvent.click(screen.getByRole('button', { name: 'Todas las canchas' }));
      expect(within(cell(15)).getAllByRole('button')).toHaveLength(2);
    });

    it('filters the events by status', async () => {
      await renderCalendar();
      const select = screen.getByRole('combobox');

      expect(within(select).getAllByRole('option').map((o) => o.textContent)).toEqual([
        'Todos los estados',
        'Pendiente',
        'Confirmado',
        'Pagado',
        'Rechazado',
        'Bloqueado',
        'Completado',
      ]);

      // María is confirmed and already paid
      fireEvent.change(select, { target: { value: 'paid' } });
      const events = within(cell(15)).getAllByRole('button');
      expect(events).toHaveLength(1);
      expect(events[0]).toHaveTextContent('Cancha 2');

      fireEvent.change(select, { target: { value: 'pending_confirmation' } });
      expect(within(cell(15)).getAllByRole('button')).toHaveLength(1);
      expect(within(cell(15)).getByRole('button')).toHaveTextContent('Cancha 1');

      fireEvent.change(select, { target: { value: 'all' } });
      expect(within(cell(15)).getAllByRole('button')).toHaveLength(2);
    });

    describe('every status of the filter finds its reservations', () => {
      const confirmedUnpaid = makeReservation({
        id: 'confirmed',
        status: 'confirmed' as ReservationStatus,
        start_hour: 16,
        customer_name: 'Confirmado Cliente',
      });
      const paid = makeReservation({
        id: 'paid',
        status: 'confirmed' as ReservationStatus,
        payment_status: 'paid' as PaymentStatus,
        start_hour: 17,
        customer_name: 'Pagado Cliente',
      });
      const rejected = makeReservation({
        id: 'rejected',
        status: 'rejected' as ReservationStatus,
        start_hour: 18,
        customer_name: 'Rechazado Cliente',
      });
      // A rejected payment keeps its reason in block_reason: it is rejected, not blocked
      const rejectedPayment = makeReservation({
        id: 'rejected-payment',
        status: 'rejected' as ReservationStatus,
        payment_status: 'rejected' as PaymentStatus,
        block_reason: 'Comprobante ilegible',
        start_hour: 19,
        customer_name: 'Pago Rechazado',
      });
      const blocked = makeReservation({
        id: 'blocked',
        status: 'confirmed' as ReservationStatus,
        block_reason: 'Mantenimiento',
        start_hour: 20,
        customer_name: 'BLOQUEADO',
      });
      const finished = makeReservation({
        id: 'finished',
        status: 'confirmed' as ReservationStatus,
        payment_status: 'paid' as PaymentStatus,
        date: '2026-06-10',
        start_hour: 9,
        customer_name: 'Ya Jugado',
      });
      const pending = makeReservation({ id: 'pending', start_hour: 15, customer_name: 'Pendiente Cliente' });
      const all = [pending, confirmedUnpaid, paid, rejected, rejectedPayment, blocked, finished];

      const eventsOf = (day: number) =>
        within(cell(day))
          .queryAllByRole('button')
          .map((b) => b.textContent ?? '');

      it.each([
        ['pending_confirmation', 15, 1, '3:00 - 4:00 PM'],
        ['confirmed', 15, 1, '4:00 - 5:00 PM'],
        ['paid', 15, 1, '5:00 - 6:00 PM'],
        ['rejected', 15, 2, '6:00 - 7:00 PM'],
        ['blocked', 15, 1, '8:00 - 9:00 PM'],
        ['completed', 10, 1, '9:00 - 10:00 AM'],
      ])('"%s" on day %i', async (status, day, count, expectedText) => {
        await renderCalendar(all);
        fireEvent.change(screen.getByRole('combobox'), { target: { value: status } });
        const events = eventsOf(day as number);
        expect(events).toHaveLength(count as number);
        expect(events.join(' ')).toContain(expectedText as string);
      });

      it('does not mix a rejected payment with the blocked hours', async () => {
        await renderCalendar(all);
        fireEvent.change(screen.getByRole('combobox'), { target: { value: 'blocked' } });
        expect(screen.queryByText('Pago Rechazado')).not.toBeInTheDocument();
        expect(screen.getByText('BLOQUEADO')).toBeInTheDocument();
      });

      it('does not list the finished reservation as confirmed or paid', async () => {
        await renderCalendar(all);
        fireEvent.change(screen.getByRole('combobox'), { target: { value: 'paid' } });
        expect(eventsOf(10)).toHaveLength(0);
        fireEvent.change(screen.getByRole('combobox'), { target: { value: 'confirmed' } });
        expect(eventsOf(10)).toHaveLength(0);
      });

      it('also filters the detail of the selected day', async () => {
        await renderCalendar(all);
        fireEvent.change(screen.getByRole('combobox'), { target: { value: 'paid' } });
        expect(screen.getByText('Pagado Cliente')).toBeInTheDocument();
        expect(screen.queryByText('Confirmado Cliente')).not.toBeInTheDocument();
        expect(screen.queryByText('Pendiente Cliente')).not.toBeInTheDocument();
      });

      it('colors the finished reservations gray', async () => {
        await renderCalendar(all);
        expect(within(cell(10)).getByRole('button')).toHaveClass('bg-gray-100');
      });
    });

    it('also filters the selected day detail', async () => {
      await renderCalendar();
      fireEvent.click(screen.getByRole('button', { name: 'Cancha 2' }));

      expect(screen.queryByText('Juan P\u00e9rez')).not.toBeInTheDocument();
      expect(screen.getByText('Mar\u00eda Garc\u00eda')).toBeInTheDocument();
    });
  });

  describe('Selected day detail', () => {
    it('titles the detail with the day name and date', async () => {
      await renderCalendar();
      expect(screen.getByText('Detalles del Lunes 15/06/2026')).toBeInTheDocument();
    });

    it('changes the detail when another day is clicked', async () => {
      await renderCalendar();
      fireEvent.click(screen.getByText('20', { selector: 'span' }));
      expect(screen.getByText('Detalles del S\u00e1bado 20/06/2026')).toBeInTheDocument();
    });

    it('lists the hours from 7:00 AM to 9:00 PM', async () => {
      await renderCalendar([]);
      expect(screen.getAllByText('Disponible')).toHaveLength(15);
      expect(screen.getByText('7:00 - 8:00 AM')).toBeInTheDocument();
      expect(screen.getByText('11:00 AM - 12:00 PM')).toBeInTheDocument();
      expect(screen.getByText('9:00 - 10:00 PM')).toBeInTheDocument();
    });

    it('shows who booked each hour and keeps free hours as "Disponible"', async () => {
      await renderCalendar();
      expect(screen.getByText('Juan P\u00e9rez')).toBeInTheDocument();
      expect(screen.getByText('Mar\u00eda Garc\u00eda')).toBeInTheDocument();
      expect(screen.getAllByText('Disponible')).toHaveLength(13);
    });

    it('shows the block reason of blocked hours', async () => {
      await renderCalendar([
        makeReservation({ customer_name: 'BLOQUEADO', block_reason: 'Mantenimiento' }),
      ]);
      expect(screen.getByText('Bloqueado: Mantenimiento')).toBeInTheDocument();
    });
  });

  describe('Reservation detail', () => {
    const openJuan = async () => {
      await renderCalendar();
      fireEvent.click(within(cell(15)).getAllByRole('button')[0]);
      return screen.findByRole('dialog');
    };

    it('opens with the customer, date, time and price', async () => {
      const dialog = await openJuan();

      expect(within(dialog).getByText('Detalles de Reserva')).toBeInTheDocument();
      expect(within(dialog).getByText('Juan P\u00e9rez')).toBeInTheDocument();
      expect(within(dialog).getByText('999999999')).toBeInTheDocument();
      expect(within(dialog).getByText('15/06/2026')).toBeInTheDocument();
      expect(within(dialog).getByText('10:00 - 11:00')).toBeInTheDocument();
      expect(within(dialog).getByText(money('50.00'))).toBeInTheDocument();
    });

    it('shows the reservation and payment status', async () => {
      const dialog = await openJuan();
      expect(within(dialog).getAllByText('Pendiente')).toHaveLength(2);
    });

    it('closes with the close button', async () => {
      await openJuan();
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar modal' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('offers confirm and cancel for a pending reservation', async () => {
      const dialog = await openJuan();
      expect(within(dialog).getByRole('button', { name: 'Confirmar' })).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    });

    it('offers only cancel for a reservation the administrator already confirmed', async () => {
      await renderCalendar();
      fireEvent.click(within(cell(15)).getAllByRole('button')[1]); // Mar\u00eda, confirmed and paid
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    });

    it.each<[string, Partial<Reservation>]>([
      ['a blocked hour', { status: 'confirmed' as ReservationStatus, block_reason: 'Mantenimiento' }],
      ['a cancelled reservation', { status: 'rejected' as ReservationStatus }],
      ['a confirmed reservation that already finished', { status: 'confirmed' as ReservationStatus, date: '2026-06-10' }],
    ])('does not offer cancel for %s', async (_name, overrides) => {
      await renderCalendar([makeReservation(overrides)]);
      fireEvent.click(within(cell(overrides.date ? 10 : 15)).getAllByRole('button')[0]);
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: 'Confirmar' })).not.toBeInTheDocument();
    });

    it('confirms the reservation', async () => {
      const dialog = await openJuan();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }));

      await waitFor(() => expect(mocks.confirmReservation).toHaveBeenCalledWith('1'));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('requires a reason before cancelling', async () => {
      const user = userEvent.setup();
      const dialog = await openJuan();
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

      const confirmCancel = within(dialog).getByRole('button', { name: 'S\u00ed, cancelar reserva' });
      expect(confirmCancel).toBeDisabled();

      await user.type(within(dialog).getByPlaceholderText('Motivo de la cancelaci\u00f3n'), 'No asisti\u00f3');
      expect(confirmCancel).toBeEnabled();
      await user.click(confirmCancel);

      await waitFor(() => expect(mocks.cancelReservationAsAdmin).toHaveBeenCalledWith('1', 'No asisti\u00f3'));
    });

    it('cancels a confirmed reservation with a reason and warns when it was already paid', async () => {
      const user = userEvent.setup();
      await renderCalendar();
      fireEvent.click(within(cell(15)).getAllByRole('button')[1]); // Mar\u00eda, confirmed and paid
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

      expect(within(dialog).getByText(/El pago de esta reserva ya fue confirmado/)).toBeInTheDocument();
      await user.type(within(dialog).getByPlaceholderText('Motivo de la cancelaci\u00f3n'), 'Cancha en reparaci\u00f3n');
      await user.click(within(dialog).getByRole('button', { name: 'S\u00ed, cancelar reserva' }));

      await waitFor(() =>
        expect(mocks.cancelReservationAsAdmin).toHaveBeenCalledWith('2', 'Cancha en reparaci\u00f3n')
      );
      expect(mocks.confirmReservation).not.toHaveBeenCalled();
    });

    it('does not warn about a payment when the reservation was not paid', async () => {
      const user = userEvent.setup();
      const dialog = await openJuan();
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      expect(within(dialog).queryByText(/El pago de esta reserva ya fue confirmado/)).not.toBeInTheDocument();
    });

    it('shows the reason when the reservation could not be cancelled', async () => {
      const user = userEvent.setup();
      mocks.cancelReservationAsAdmin.mockResolvedValue({
        success: false,
        error: 'Esta reserva ya fue cancelada o ya no se puede cancelar.',
      });
      const dialog = await openJuan();
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      await user.type(within(dialog).getByPlaceholderText('Motivo de la cancelaci\u00f3n'), 'Motivo');
      await user.click(within(dialog).getByRole('button', { name: 'S\u00ed, cancelar reserva' }));

      expect(
        await screen.findByText(/Esta reserva ya fue cancelada o ya no se puede cancelar/)
      ).toBeInTheDocument();
    });

    it('can back out of the cancellation', async () => {
      const dialog = await openJuan();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      fireEvent.click(within(dialog).getByRole('button', { name: 'No, mantener' }));

      expect(within(dialog).getByRole('button', { name: 'Confirmar' })).toBeInTheDocument();
      expect(mocks.cancelReservationAsAdmin).not.toHaveBeenCalled();
    });

    it('shows the block reason and the voucher link when present', async () => {
      await renderCalendar([
        makeReservation({
          block_reason: 'Mantenimiento',
          voucher_url: 'https://example.com/voucher.jpg',
        }),
      ]);
      fireEvent.click(within(cell(15)).getAllByRole('button')[0]);
      const dialog = await screen.findByRole('dialog');

      expect(within(dialog).getByText('Mantenimiento')).toBeInTheDocument();
      expect(within(dialog).getByRole('link', { name: /Ver comprobante/ })).toHaveAttribute(
        'href',
        'https://example.com/voucher.jpg'
      );
    });
  });

  describe('Blocking a slot', () => {
    const openBlockModal = async (reservations: Reservation[] = []) => {
      await renderCalendar(reservations);
      // The 7:00 AM row is free: clicking it opens the block form
      fireEvent.click(screen.getAllByText('Disponible')[0]);
      return screen.findByRole('dialog');
    };

    it('opens the block form for the clicked hour (court 1 when no court is filtered)', async () => {
      const dialog = await openBlockModal();
      expect(within(dialog).getByText('Bloquear horario - Cancha 1')).toBeInTheDocument();
      expect(within(dialog).getByText('Fecha: 15/06/2026')).toBeInTheDocument();
      expect(within(dialog).getByText('Hora: 7:00 AM')).toBeInTheDocument();
    });

    it('uses the filtered court', async () => {
      await renderCalendar([]);
      fireEvent.click(screen.getByRole('button', { name: 'Cancha 2' }));
      fireEvent.click(screen.getAllByText('Disponible')[0]);

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Bloquear horario - Cancha 2')).toBeInTheDocument();
    });

    it('does not open for an hour that already has a reservation', async () => {
      await renderCalendar();
      fireEvent.click(screen.getByText('Juan P\u00e9rez'));
      // The click opens the reservation detail, not the block form
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Detalles de Reserva')).toBeInTheDocument();
    });

    it('requires a reason', async () => {
      const dialog = await openBlockModal();
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);

      expect(await within(dialog).findByText('El motivo es obligatorio')).toBeInTheDocument();
      expect(mocks.blockSlot).not.toHaveBeenCalled();
    });

    it('blocks the slot, refreshes the data and closes', async () => {
      const user = userEvent.setup();
      const dialog = await openBlockModal();

      await user.type(within(dialog).getByPlaceholderText('Ej: Mantenimiento...'), '  Torneo  ');
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);

      await waitFor(() => {
        expect(mocks.blockSlot).toHaveBeenCalledWith({
          courtId: 1,
          date: '2026-06-15',
          startHour: 7,
          endHour: 8,
          reason: 'Torneo',
        });
      });
      await waitFor(() => expect(mocks.refreshBlocked).toHaveBeenCalled());
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('shows the error when blocking fails', async () => {
      mocks.blockSlot.mockResolvedValue({ success: false, error: 'Horario ocupado' });
      const user = userEvent.setup();
      const dialog = await openBlockModal();

      await user.type(within(dialog).getByPlaceholderText('Ej: Mantenimiento...'), 'Torneo');
      fireEvent.submit(dialog.querySelector('form') as HTMLFormElement);

      expect(await screen.findByText(/Horario ocupado/)).toBeInTheDocument();
    });

    it('closes without blocking when cancelled', async () => {
      const dialog = await openBlockModal();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mocks.blockSlot).not.toHaveBeenCalled();
    });
  });
});