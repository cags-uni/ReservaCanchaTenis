import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import PendingRequests from './PendingRequests';
import { PaymentStatus, ReservationStatus, type Reservation } from '@/types';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  confirmReservation: vi.fn(),
  rejectReservation: vi.fn(),
  markClientNotified: vi.fn(),
  rows: [] as unknown[],
  fetchError: null as null | { message: string },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: mocks.from, auth: { getSession: vi.fn() } } }));
vi.mock('@/api/reservation', () => ({
  confirmReservation: mocks.confirmReservation,
  rejectReservation: mocks.rejectReservation,
  markClientNotified: mocks.markClientNotified,
}));

// Chainable, awaitable stand-in for a Supabase query
const makeQuery = () => {
  const query: Record<string, unknown> = {};
  for (const m of ['select', 'or', 'eq', 'is', 'order']) query[m] = vi.fn(() => query);
  query.then = (resolve: (value: unknown) => unknown) =>
    resolve(
      mocks.fetchError
        ? { data: null, error: mocks.fetchError }
        : { data: mocks.rows, error: null }
    );
  return query as Record<string, ReturnType<typeof vi.fn>>;
};

const make = (overrides: Partial<Reservation> = {}): Reservation => ({
  id: 'res-1',
  court_id: 1,
  user_id: 'user-1',
  date: '2026-06-17',
  start_hour: 10,
  status: ReservationStatus.PENDING_CONFIRMATION,
  payment_status: PaymentStatus.PENDING,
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

// Juan asked for two turns in one request, Ana for one
const J1 = make({ id: 'j1', start_hour: 10 });
const J2 = make({ id: 'j2', court_id: 2, date: '2026-06-17', start_hour: 18, price: 40 });
const A1 = make({
  id: 'a1',
  user_id: 'user-2',
  customer_name: 'Ana Torres',
  customer_phone: '+51911222333',
  date: '2026-06-17',
  start_hour: 8,
  price: 30,
  created_at: '2026-06-11T09:00:00Z',
});
// A request for another day
const K1 = make({
  id: 'k1',
  user_id: 'user-3',
  customer_name: 'Luis Vega',
  customer_phone: '+51955444333',
  date: '2026-06-20',
  start_hour: 9,
  created_at: '2026-06-12T09:00:00Z',
});

let query: ReturnType<typeof makeQuery>;

const renderPage = (props: React.ComponentProps<typeof PendingRequests> = {}) =>
  render(<PendingRequests {...props} />);

describe('PendingRequests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rows = [J1, J2, A1];
    mocks.fetchError = null;
    query = makeQuery();
    mocks.from.mockImplementation(() => query);
    mocks.confirmReservation.mockResolvedValue({ success: true });
    mocks.rejectReservation.mockResolvedValue({ success: true });
    mocks.markClientNotified.mockResolvedValue({ success: true });
  });
  afterEach(cleanup);

  describe('Loading the requests', () => {
    it('asks for the reservations waiting for the administrator, oldest first', async () => {
      renderPage();
      await screen.findByText('Ana Torres');

      expect(mocks.from).toHaveBeenCalledWith('reservations');
      // Pending requests, plus the confirmed ones the client has not been told about
      expect(query.or).toHaveBeenCalledWith(
        'status.eq.pending_confirmation,and(status.eq.confirmed,confirmation_notified_at.is.null)'
      );
      expect(query.is).toHaveBeenCalledWith('block_reason', null);
      expect(query.order).toHaveBeenCalledWith('created_at', { ascending: true });
      // Not filtered by payment: payment happens after the confirmation
      expect(query.eq).not.toHaveBeenCalledWith('payment_status', expect.anything());
    });

    it('titles the page "Reservas por Confirmar", so it does not repeat the menu entry', async () => {
      renderPage();
      expect(screen.getByRole('heading', { level: 2, name: 'Reservas por Confirmar' })).toBeInTheDocument();
      await screen.findByText('Ana Torres');
      expect(screen.getByRole('heading', { level: 2, name: 'Reservas por Confirmar' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Solicitudes Pendientes' })).not.toBeInTheDocument();
    });

    it('shows a skeleton while loading', () => {
      const { container } = renderPage();
      expect(container.querySelector('[class*="animate-pulse"]')).toBeInTheDocument();
    });

    it('shows an error when the requests cannot be loaded', async () => {
      mocks.fetchError = { message: 'permission denied' };
      renderPage();
      expect(await screen.findByText('permission denied')).toBeInTheDocument();
    });

    it('shows an empty state', async () => {
      mocks.rows = [];
      renderPage();
      expect(
        await screen.findByText('No hay solicitudes pendientes de confirmaci\u00f3n')
      ).toBeInTheDocument();
    });
  });

  describe('Rendering', () => {
    it('groups the requests of each client', async () => {
      renderPage();
      await screen.findByText('Ana Torres');

      expect(screen.getByText('3 solicitudes')).toBeInTheDocument();
      expect(screen.getAllByText('Esperando confirmaci\u00f3n')).toHaveLength(2);
      expect(screen.getByText(/2 turnos/)).toBeInTheDocument();
      expect(screen.getByText(/1 turno\b/)).toBeInTheDocument();
      expect(screen.getByText('S/ 90.00')).toBeInTheDocument();
    });

    it('shows the court, date, time and price of each turn', async () => {
      renderPage();
      await screen.findByText('Ana Torres');

      expect(screen.getByText('Cancha 2')).toBeInTheDocument();
      expect(screen.getAllByText('17 de junio 2026')).toHaveLength(3);
      expect(screen.getByText('18:00 \u2013 19:00')).toBeInTheDocument();
      expect(screen.getByText('S/ 40.00')).toBeInTheDocument();
    });

    it('lists the oldest request first', async () => {
      renderPage();
      await screen.findByText('Ana Torres');
      const names = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
      expect(names).toEqual(['Juan P\u00e9rez', 'Ana Torres']);
    });

    it('explains that payment comes after the confirmation', async () => {
      renderPage();
      expect(
        await screen.findByText(/El pago se sube\s+despu\u00e9s de confirmar/)
      ).toBeInTheDocument();
      expect(screen.queryByText(/Aprobar Pago/i)).not.toBeInTheDocument();
    });

    it('names the tenista when it differs from the client', async () => {
      mocks.rows = [J1, make({ id: 'j3', customer_name: 'Pedro Gómez', start_hour: 12 })];
      renderPage();
      expect(await screen.findByText('Tenista: Pedro Gómez')).toBeInTheDocument();
    });
  });

  describe('Filters', () => {
    it('filters by name', async () => {
      renderPage();
      await screen.findByText('Ana Torres');
      fireEvent.change(screen.getByLabelText('Buscar por cliente'), { target: { value: 'ana' } });
      expect(screen.queryByText('Juan P\u00e9rez')).not.toBeInTheDocument();
      expect(screen.getByText('Ana Torres')).toBeInTheDocument();
    });

    it('filters by phone', async () => {
      renderPage();
      await screen.findByText('Ana Torres');
      fireEvent.change(screen.getByLabelText('Buscar por cliente'), { target: { value: '987654' } });
      expect(screen.getByText('Juan P\u00e9rez')).toBeInTheDocument();
      expect(screen.queryByText('Ana Torres')).not.toBeInTheDocument();
    });

    it('filters by date', async () => {
      mocks.rows = [J1, A1, K1];
      renderPage();
      await screen.findByText('Ana Torres');
      fireEvent.change(screen.getByLabelText('Filtrar por fecha'), { target: { value: '2026-06-20' } });
      expect(screen.queryByText('Juan P\u00e9rez')).not.toBeInTheDocument();
      expect(screen.getByText('Luis Vega')).toBeInTheDocument();
    });

    describe('Date filter', () => {
      it('starts without a date, listing every date, and says so', async () => {
        mocks.rows = [J1, A1, K1];
        renderPage();
        await screen.findByText('Ana Torres');

        expect(screen.getByLabelText('Filtrar por fecha')).toHaveValue('');
        expect(screen.getByText('Luis Vega')).toBeInTheDocument();
        expect(screen.getByText('3 solicitudes')).toBeInTheDocument();
        expect(
          screen.getByText('Se muestran las solicitudes de todas las fechas. Elige una fecha para filtrar.')
        ).toBeInTheDocument();
      });

      it('names the date when one is chosen and goes back to the note when it is cleared', async () => {
        mocks.rows = [J1, A1, K1];
        renderPage();
        await screen.findByText('Ana Torres');

        fireEvent.change(screen.getByLabelText('Filtrar por fecha'), { target: { value: '2026-06-20' } });
        expect(screen.getByText('Mostrando solo las solicitudes del 20/06/2026.')).toBeInTheDocument();
        expect(screen.queryByText(/de todas las fechas/)).not.toBeInTheDocument();

        fireEvent.change(screen.getByLabelText('Filtrar por fecha'), { target: { value: '' } });
        expect(screen.getByText(/de todas las fechas/)).toBeInTheDocument();
        expect(screen.getByText('Ana Torres')).toBeInTheDocument();
      });
    });
  });
  describe('Confirming', () => {
    it('confirms a single turn, reloads and notifies', async () => {
      const onRefresh = vi.fn();
      renderPage({ onRefresh });
      await screen.findByText('Ana Torres');

      mocks.rows = [J2, A1]; // the list after J1 was confirmed
      fireEvent.click(screen.getByRole('button', { name: /^Confirmar Cancha 1 2026-06-17 10:00/ }));

      await waitFor(() => expect(mocks.confirmReservation).toHaveBeenCalledWith('j1'));
      expect(mocks.confirmReservation).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(screen.getByText('2 solicitudes')).toBeInTheDocument());
    });

    it('confirms every turn of a client at once', async () => {
      renderPage();
      await screen.findByText('Ana Torres');

      mocks.rows = [A1];
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar todas (2)' }));

      await waitFor(() => expect(mocks.confirmReservation).toHaveBeenCalledTimes(2));
      expect(mocks.confirmReservation.mock.calls.map(([id]) => id)).toEqual(['j1', 'j2']);
    });

    it('only offers "all" when the client has several turns', async () => {
      renderPage();
      await screen.findByText('Ana Torres');
      expect(screen.getAllByRole('button', { name: /Confirmar todas/ })).toHaveLength(1);
    });

    it('shows why a confirmation failed', async () => {
      mocks.confirmReservation.mockResolvedValue({
        success: false,
        error: 'Esta solicitud ya fue atendida o cancelada.',
      });
      renderPage();
      await screen.findByText('Ana Torres');
      fireEvent.click(screen.getByRole('button', { name: /^Confirmar Cancha 1 2026-06-17 10:00/ }));
      expect(
        await screen.findByText('Esta solicitud ya fue atendida o cancelada.')
      ).toBeInTheDocument();
    });

    it('reports how many failed when confirming several', async () => {
      mocks.confirmReservation
        .mockResolvedValueOnce({ success: true })
        .mockResolvedValueOnce({ success: false, error: 'Ya cancelada.' });
      renderPage();
      await screen.findByText('Ana Torres');
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar todas (2)' }));
      expect(await screen.findByText(/1 de 2 solicitudes fallaron: Ya cancelada\./)).toBeInTheDocument();
    });
  });

  describe('WhatsApp to the client', () => {
    // J1 and J2 as the database returns them once the administrator confirmed them
    const J1c = { ...J1, status: ReservationStatus.CONFIRMED };
    const J2c = { ...J2, status: ReservationStatus.CONFIRMED };

    const whatsappHref = (name: string) =>
      (screen.getByRole('link', { name: new RegExp('WhatsApp a ' + name) }) as HTMLAnchorElement).href;
    const whatsappText = (name: string) =>
      decodeURIComponent(whatsappHref(name).split('&text=')[1]);

    it('does not offer it until a request of the client is confirmed', async () => {
      renderPage();
      await screen.findByText('Ana Torres');
      expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument();
    });

    it('shows the confirmed requests that were not announced yet, even right after loading the page', async () => {
      mocks.rows = [J1c, J2c, A1];
      renderPage();

      await screen.findByText('2 reservas confirmadas');
      const text = whatsappText('Juan');
      expect(text).toContain('Tus reservas est\u00e1n confirmadas:');
      expect(text).toContain('Hora: 10:00 - 11:00 AM');
      expect(text).toContain('Hora: 6:00 - 7:00 PM');
      // Ana's request is still pending: nothing to tell her yet
      expect(screen.getAllByRole('link', { name: /WhatsApp/ })).toHaveLength(1);
    });

    it('tells the client about every request confirmed one by one', async () => {
      renderPage();
      await screen.findByText('Ana Torres');

      mocks.rows = [J1c, J2, A1];
      fireEvent.click(screen.getByRole('button', { name: /^Confirmar Cancha 1 2026-06-17 10:00/ }));
      await screen.findByText('Reserva confirmada');
      expect(whatsappText('Juan')).toContain('Tu reserva est\u00e1 confirmada:');
      expect(whatsappText('Juan')).toContain('Hora: 10:00 - 11:00 AM');
      expect(whatsappText('Juan')).not.toContain('6:00 - 7:00 PM');

      mocks.rows = [J1c, J2c, A1];
      fireEvent.click(screen.getByRole('button', { name: /^Confirmar Cancha 2 2026-06-17 18:00/ }));
      await screen.findByText('2 reservas confirmadas');

      const text = whatsappText('Juan');
      expect(text).toContain('Tus reservas est\u00e1n confirmadas:');
      expect(text).toContain('Cancha: Cancha 1');
      expect(text).toContain('Hora: 10:00 - 11:00 AM');
      expect(text).toContain('Cancha: Cancha 2');
      expect(text).toContain('Hora: 6:00 - 7:00 PM');
      expect(text.match(/Fecha: 17\/06\/2026/g)).toHaveLength(2);
    });

    it('tells the client about every request confirmed at once', async () => {
      renderPage();
      await screen.findByText('Ana Torres');

      mocks.rows = [J1c, J2c, A1];
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar todas (2)' }));
      await screen.findByText('2 reservas confirmadas');

      const text = whatsappText('Juan');
      expect(text).toContain('Hora: 10:00 - 11:00 AM');
      expect(text).toContain('Hora: 6:00 - 7:00 PM');
      expect(screen.getAllByRole('link', { name: /WhatsApp/ })).toHaveLength(1);
    });

    it('leaves out the requests that are still pending', async () => {
      mocks.rows = [J1c, J2, A1];
      renderPage();
      await screen.findByText('Reserva confirmada');

      // J2 (6:00 PM) is still waiting for the administrator
      expect(whatsappText('Juan')).not.toContain('Cancha 2');
      expect(screen.getByRole('button', { name: /^Confirmar Cancha 2 2026-06-17 18:00/ })).toBeInTheDocument();
    });

    it('does not include a request whose confirmation failed', async () => {
      mocks.confirmReservation.mockResolvedValue({ success: false, error: 'Ya cancelada.' });
      renderPage();
      await screen.findByText('Ana Torres');
      fireEvent.click(screen.getByRole('button', { name: /^Confirmar Cancha 1 2026-06-17 10:00/ }));
      await screen.findByText('Ya cancelada.');
      expect(screen.queryByRole('link', { name: /WhatsApp/ })).not.toBeInTheDocument();
    });

    it('keeps the requests after opening WhatsApp, until the administrator says the message was sent', async () => {
      mocks.rows = [J1c, J2c, A1];
      renderPage();
      await screen.findByText('2 reservas confirmadas');

      fireEvent.click(screen.getByRole('link', { name: /WhatsApp a Juan/ }));
      expect(mocks.markClientNotified).not.toHaveBeenCalled();
      expect(screen.getByText('2 reservas confirmadas')).toBeInTheDocument();
    });

    it('calls the button "Mensaje Enviado" and records the confirmation of that client only', async () => {
      mocks.rows = [J1c, J2c, A1];
      renderPage();
      await screen.findByText('2 reservas confirmadas');
      expect(screen.queryByRole('button', { name: 'Ocultar' })).not.toBeInTheDocument();

      mocks.rows = [A1]; // after saving, the database no longer returns them
      fireEvent.click(screen.getByRole('button', { name: 'Mensaje Enviado' }));

      await waitFor(() => expect(mocks.markClientNotified).toHaveBeenCalledWith(['j1', 'j2'], 'confirmation'));
      await waitFor(() => expect(screen.queryByText('2 reservas confirmadas')).not.toBeInTheDocument());
      expect(screen.queryByText('Juan P\u00e9rez')).not.toBeInTheDocument();
    });

    it('keeps the requests and says why when it could not be recorded', async () => {
      mocks.markClientNotified.mockResolvedValue({ success: false, error: 'Sin permiso.' });
      mocks.rows = [J1c, J2c, A1];
      renderPage();
      await screen.findByText('2 reservas confirmadas');

      fireEvent.click(screen.getByRole('button', { name: 'Mensaje Enviado' }));
      expect(await screen.findByText('Sin permiso.')).toBeInTheDocument();
      expect(screen.getByText('2 reservas confirmadas')).toBeInTheDocument();
    });

    it('does not count the confirmed requests as pending', async () => {
      mocks.rows = [J1c, J2c, A1];
      renderPage();
      await screen.findByText('2 reservas confirmadas');
      expect(screen.getByText('1 solicitud')).toBeInTheDocument();
    });
  });

  describe('Rejecting', () => {
    const openReject = async (name: RegExp | string) => {
      renderPage();
      await screen.findByText('Ana Torres');
      fireEvent.click(screen.getByRole('button', { name }));
      return screen.findByRole('dialog');
    };

    it('requires a reason', async () => {
      const dialog = await openReject(/^Rechazar Cancha 1 2026-06-17 10:00/);
      expect(within(dialog).getByRole('button', { name: 'Rechazar' })).toBeDisabled();
      fireEvent.change(within(dialog).getByLabelText(/Motivo del rechazo/), {
        target: { value: '   ' },
      });
      expect(within(dialog).getByRole('button', { name: 'Rechazar' })).toBeDisabled();
    });

    it('rejects a turn with the trimmed reason', async () => {
      const dialog = await openReject(/^Rechazar Cancha 1 2026-06-17 10:00/);
      fireEvent.change(within(dialog).getByLabelText(/Motivo del rechazo/), {
        target: { value: '  Cancha en mantenimiento  ' },
      });
      mocks.rows = [J2, A1];
      fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));

      await waitFor(() =>
        expect(mocks.rejectReservation).toHaveBeenCalledWith('j1', 'Cancha en mantenimiento')
      );
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('rejects every turn of a client with one reason', async () => {
      const dialog = await openReject('Rechazar todas');
      expect(within(dialog).getByText(/Vas a rechazar 2 solicitudes/)).toBeInTheDocument();
      fireEvent.change(within(dialog).getByLabelText(/Motivo del rechazo/), {
        target: { value: 'Torneo' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));

      await waitFor(() => expect(mocks.rejectReservation).toHaveBeenCalledTimes(2));
      expect(mocks.rejectReservation.mock.calls).toEqual([
        ['j1', 'Torneo'],
        ['j2', 'Torneo'],
      ]);
    });

    it('does nothing when the modal is cancelled', async () => {
      const dialog = await openReject(/^Rechazar Cancha 1 2026-06-17 10:00/);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mocks.rejectReservation).not.toHaveBeenCalled();
    });

    it('shows why a rejection failed', async () => {
      mocks.rejectReservation.mockResolvedValue({ success: false, error: 'Sin permisos' });
      const dialog = await openReject(/^Rechazar Cancha 1 2026-06-17 10:00/);
      fireEvent.change(within(dialog).getByLabelText(/Motivo del rechazo/), {
        target: { value: 'Motivo' },
      });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Rechazar' }));
      expect(await screen.findByText('Sin permisos')).toBeInTheDocument();
    });
  });
});