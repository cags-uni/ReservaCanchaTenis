import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import MyReservationsPage from '../MyReservationsPage';
import type { Reservation, ReservationStatus, PaymentStatus } from '@/types';

const mocks = vi.hoisted(() => ({
  cancelReservation: vi.fn(),
  getComprobantes: vi.fn(),
  getComprobanteUrl: vi.fn(),
  uploadComprobante: vi.fn(),
  paymentInfo: vi.fn(),
  refresh: vi.fn(),
  hook: {
    reservations: [] as unknown[],
    loading: false,
    error: null as string | null,
  },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/api/reservation', () => ({ cancelReservation: mocks.cancelReservation }));
vi.mock('@/api/comprobantes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/comprobantes')>()),
  getComprobantesByReservation: mocks.getComprobantes,
  getComprobanteUrl: mocks.getComprobanteUrl,
  uploadComprobante: mocks.uploadComprobante,
}));
vi.mock('@/hooks/usePaymentInfo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/usePaymentInfo')>()),
  usePaymentInfo: (enabled: boolean) => mocks.paymentInfo(enabled),
}));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({ user: { id: 'user-1', full_name: 'Juan P\u00e9rez' } }),
}));
vi.mock('@/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks')>()),
  useUserReservations: () => ({ ...mocks.hook, refresh: mocks.refresh }),
}));

// Fixed "now": Monday, June 15, 2026, 12:00 in Lima
const NOW = new Date('2026-06-15T17:00:00Z');

const make = (overrides: Partial<Reservation>): Reservation => ({
  id: 'x',
  court_id: 1,
  user_id: 'user-1',
  date: '2026-06-17',
  start_hour: 8,
  status: 'pending_confirmation' as ReservationStatus,
  payment_status: 'pending' as PaymentStatus,
  price: 40,
  customer_name: 'Juan P\u00e9rez',
  customer_phone: '+51987654321',
  voucher_url: null,
  block_reason: null,
  created_by: null,
  created_at: '2026-06-01T10:00:00Z',
  updated_at: '2026-06-01T10:00:00Z',
  ...overrides,
});

// Upcoming (sorted): B today 18:00, A Jun 17, F Jun 19
const A = make({ id: 'a', court_id: 1, date: '2026-06-17', start_hour: 8 });
const B = make({
  id: 'b',
  court_id: 2,
  date: '2026-06-15',
  start_hour: 18,
  price: 50,
  status: 'confirmed' as ReservationStatus,
  payment_status: 'paid' as PaymentStatus,
});
const F = make({
  id: 'f',
  court_id: 2,
  date: '2026-06-19',
  start_hour: 7,
  status: 'confirmed' as ReservationStatus,
  payment_status: 'voucher_received' as PaymentStatus,
  voucher_url: 'https://example.com/voucher.jpg',
});
// Past: C (today 10:00, already started), D (Jun 10)
const C = make({ id: 'c', court_id: 1, date: '2026-06-15', start_hour: 10, status: 'confirmed' as ReservationStatus });
const D = make({ id: 'd', court_id: 2, date: '2026-06-10', start_hour: 9, status: 'paid' as ReservationStatus, payment_status: 'paid' as PaymentStatus });
// Cancelled
const E = make({
  id: 'e',
  court_id: 1,
  date: '2026-06-20',
  start_hour: 19,
  status: 'rejected' as ReservationStatus,
  rejection_reason: 'Cancelada por el cliente',
});

const ALL = [A, B, C, D, E, F];

const renderPage = () =>
  render(
    <MemoryRouter>
      <MyReservationsPage />
    </MemoryRouter>
  );

const rows = () => screen.getAllByRole('article');
const tab = (name: RegExp) => screen.getByRole('tab', { name });

describe('MyReservationsPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    vi.clearAllMocks();
    mocks.hook.reservations = ALL;
    mocks.hook.loading = false;
    mocks.hook.error = null;
    mocks.refresh.mockResolvedValue(undefined);
    mocks.cancelReservation.mockResolvedValue({ success: true, message: 'ok' });
    mocks.getComprobantes.mockResolvedValue({});
    mocks.getComprobanteUrl.mockResolvedValue('https://signed.example/c.jpg');
    mocks.uploadComprobante.mockResolvedValue({ success: true });
    mocks.paymentInfo.mockReturnValue({ info: null, loading: false, error: false });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe('Loading and errors', () => {
    it('shows a skeleton and no tabs while loading', () => {
      mocks.hook.loading = true;
      renderPage();
      expect(screen.getByRole('status', { name: /Cargando tus reservas/ })).toBeInTheDocument();
      expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    });

    it('shows the error returned by the hook', () => {
      mocks.hook.error = 'Sin conexi\u00f3n';
      renderPage();
      expect(screen.getByText('No pudimos cargar tus reservas')).toBeInTheDocument();
      expect(screen.getByText('Sin conexi\u00f3n')).toBeInTheDocument();
    });
  });

  describe('Tabs', () => {
    it('shows the three tabs with their counts, starting on "Pr\u00f3ximas"', () => {
      renderPage();
      expect(tab(/Pr\u00f3ximas \(3\)/)).toHaveAttribute('aria-selected', 'true');
      expect(tab(/Pasadas \(2\)/)).toHaveAttribute('aria-selected', 'false');
      expect(tab(/Canceladas \(1\)/)).toHaveAttribute('aria-selected', 'false');
    });

    it('keeps cancelled reservations out of upcoming and past', () => {
      renderPage();
      expect(rows()).toHaveLength(3);
      expect(screen.queryByRole('button', { name: /JUN 20/ })).not.toBeInTheDocument();

      fireEvent.click(tab(/Pasadas/));
      expect(rows()).toHaveLength(2);
    });

    it('switches the list and the selected tab', () => {
      renderPage();
      fireEvent.click(tab(/Canceladas/));

      expect(tab(/Canceladas/)).toHaveAttribute('aria-selected', 'true');
      expect(rows()).toHaveLength(1);
      expect(rows()[0]).toHaveTextContent('JUN 20');
      expect(rows()[0]).toHaveTextContent('Cancelada');
    });
  });

  describe('Upcoming list', () => {
    it('is ordered from the nearest turn to the furthest', () => {
      renderPage();
      const [first, second, third] = rows();
      expect(first).toHaveTextContent('Cancha 2');
      expect(first).toHaveTextContent('JUN 15');
      expect(first).toHaveTextContent('18:00 \u2013 19:00');
      expect(second).toHaveTextContent('JUN 17');
      expect(second).toHaveTextContent('08:00 \u2013 09:00');
      expect(third).toHaveTextContent('JUN 19');
      expect(third).toHaveTextContent('07:00 \u2013 08:00');
    });

    it('shows the weekday icon, price and duration of each row', () => {
      renderPage();
      expect(rows()[1]).toHaveTextContent('MI\u00c9');
      expect(rows()[1]).toHaveTextContent('S/ 40.00');
      expect(rows()[1]).toHaveTextContent('1 hora');
    });

    it('shows the count and the total of the tab', () => {
      renderPage();
      expect(screen.getAllByText('3 turnos').length).toBeGreaterThan(0);
      expect(screen.getByText('Total de las reservas')).toBeInTheDocument();
      expect(screen.getByText('S/ 130.00')).toBeInTheDocument();
    });

    it('shows one status badge per reservation', () => {
      renderPage();
      expect(within(rows()[0]).getByText('Pagada')).toBeInTheDocument();
      expect(within(rows()[1]).getByText('Pendiente de confirmaci\u00f3n')).toBeInTheDocument();
      expect(within(rows()[2]).getByText('Comprobante enviado')).toBeInTheDocument();
    });

    it('labels the cancelled total separately', () => {
      renderPage();
      fireEvent.click(tab(/Canceladas/));
      expect(screen.getByText('Total cancelado')).toBeInTheDocument();
    });
  });

  describe('Past list', () => {
    it('is ordered from the most recent one and cannot be cancelled', () => {
      renderPage();
      fireEvent.click(tab(/Pasadas/));

      expect(rows()[0]).toHaveTextContent('JUN 15');
      expect(rows()[0]).toHaveTextContent('10:00 \u2013 11:00');
      expect(rows()[1]).toHaveTextContent('JUN 10');
      expect(screen.queryByRole('button', { name: /Cancelar reserva/ })).not.toBeInTheDocument();
    });
  });

  describe('Cancel permission', () => {
    it('offers cancelling for every turn that has not started', () => {
      renderPage();
      expect(screen.getAllByRole('button', { name: /Cancelar reserva/ })).toHaveLength(3);
    });

    it('allows cancelling a turn later today (it used to be impossible)', () => {
      renderPage();
      expect(
        screen.getByRole('button', { name: 'Cancelar reserva Cancha 2, JUN 15, 18:00 \u2013 19:00' })
      ).toBeInTheDocument();
    });

    it('does not allow cancelling a turn that already started today', () => {
      mocks.hook.reservations = [C];
      renderPage();
      fireEvent.click(tab(/Pasadas/));
      expect(screen.queryByRole('button', { name: /Cancelar reserva/ })).not.toBeInTheDocument();
    });
  });

  describe('Cancelling', () => {
    const askToCancelA = async () => {
      const user = userEvent.setup({ advanceTimers: () => {} });
      renderPage();
      await user.click(
        screen.getByRole('button', { name: 'Cancelar reserva Cancha 1, JUN 17, 08:00 \u2013 09:00' })
      );
      return { user, dialog: await screen.findByRole('dialog') };
    };

    it('asks for confirmation showing the reservation', async () => {
      const { dialog } = await askToCancelA();
      expect(within(dialog).getByText('Cancelar reserva')).toBeInTheDocument();
      expect(within(dialog).getByText(/Cancha 1/)).toHaveTextContent('JUN 17');
      expect(mocks.cancelReservation).not.toHaveBeenCalled();
    });

    it('keeps the reservation when the user changes their mind', async () => {
      const { user, dialog } = await askToCancelA();
      await user.click(within(dialog).getByRole('button', { name: 'No, mantener' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(mocks.cancelReservation).not.toHaveBeenCalled();
    });

    it('cancels through the API, refreshes the list and confirms', async () => {
      const { user, dialog } = await askToCancelA();
      await user.click(within(dialog).getByRole('button', { name: 'S\u00ed, cancelar' }));

      await waitFor(() => expect(mocks.cancelReservation).toHaveBeenCalledWith('a'));
      expect(await screen.findByText('Reserva cancelada')).toBeInTheDocument();
      expect(mocks.refresh).toHaveBeenCalled();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('disables the buttons while cancelling', async () => {
      let release: (value: unknown) => void = () => {};
      mocks.cancelReservation.mockReturnValue(new Promise((resolve) => (release = resolve)));
      const { user, dialog } = await askToCancelA();

      await user.click(within(dialog).getByRole('button', { name: 'S\u00ed, cancelar' }));

      const busy = await within(dialog).findByRole('button', { name: 'Cancelando...' });
      expect(busy).toBeDisabled();
      expect(within(dialog).getByRole('button', { name: 'No, mantener' })).toBeDisabled();

      release({ success: true });
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('shows the reason when the API refuses to cancel', async () => {
      mocks.cancelReservation.mockResolvedValue({
        success: false,
        message: 'No se puede cancelar una reserva que ya comenz\u00f3.',
      });
      const { user, dialog } = await askToCancelA();
      await user.click(within(dialog).getByRole('button', { name: 'S\u00ed, cancelar' }));

      expect(await screen.findByText('No se pudo cancelar')).toBeInTheDocument();
      expect(screen.getByText('No se puede cancelar una reserva que ya comenz\u00f3.')).toBeInTheDocument();
      expect(mocks.refresh).not.toHaveBeenCalled();
      expect(screen.queryByText('Reserva cancelada')).not.toBeInTheDocument();
    });

    it('shows a generic error when the request throws', async () => {
      mocks.cancelReservation.mockRejectedValue(new Error('boom'));
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { user, dialog } = await askToCancelA();
      await user.click(within(dialog).getByRole('button', { name: 'S\u00ed, cancelar' }));

      expect(await screen.findByText('No se pudo cancelar la reserva. Intenta de nuevo.')).toBeInTheDocument();
      consoleError.mockRestore();
    });
  });

  describe('Detail', () => {
    const openDetail = async (name: RegExp) => {
      const user = userEvent.setup({ advanceTimers: () => {} });
      renderPage();
      await user.click(screen.getByRole('button', { name }));
      return screen.findByRole('dialog');
    };

    it('shows the status, payment, price and the tenista data', async () => {
      const dialog = await openDetail(/Ver detalle de Cancha 1, JUN 17/);

      expect(within(dialog).getByText('Detalle de la reserva')).toBeInTheDocument();
      expect(within(dialog).getAllByText('Pendiente de confirmaci\u00f3n')).toHaveLength(2);
      expect(within(dialog).getByText('Pendiente de pago', { selector: 'span.text-right' })).toBeInTheDocument();
      expect(within(dialog).getByText('S/ 40.00')).toBeInTheDocument();
      expect(within(dialog).getByText('Nombre del tenista')).toBeInTheDocument();
      expect(within(dialog).getByText('Juan P\u00e9rez')).toBeInTheDocument();
      expect(within(dialog).getByText('+51987654321')).toBeInTheDocument();
    });

    it('links to a legacy comprobante when there is one', async () => {
      const dialog = await openDetail(/Ver detalle de Cancha 2, JUN 19/);
      expect(within(dialog).getByRole('link', { name: /Ver comprobante/ })).toHaveAttribute(
        'href',
        'https://example.com/voucher.jpg'
      );
    });

    it('shows why a reservation was cancelled', async () => {
      const user = userEvent.setup({ advanceTimers: () => {} });
      renderPage();
      await user.click(tab(/Canceladas/));
      await user.click(screen.getByRole('button', { name: /Ver detalle de Cancha 1, JUN 20/ }));

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Cancelada por el cliente')).toBeInTheDocument();
    });

    it('closes with the close button', async () => {
      await openDetail(/Ver detalle de Cancha 1, JUN 17/);
      fireEvent.click(screen.getByRole('button', { name: 'Cerrar modal' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('Comprobantes', () => {
    // Confirmed by the administrator, not paid yet
    const G = make({
      id: 'g',
      court_id: 1,
      date: '2026-06-18',
      start_hour: 20,
      price: 60,
      status: 'confirmed' as ReservationStatus,
      payment_status: 'pending' as PaymentStatus,
    });
    // Confirmed, the previous comprobante was rejected
    const H = make({
      id: 'h',
      court_id: 2,
      date: '2026-06-21',
      start_hour: 9,
      status: 'confirmed' as ReservationStatus,
      payment_status: 'rejected' as PaymentStatus,
      rejection_reason: 'La captura no se ve',
    });

    beforeEach(() => {
      URL.createObjectURL = vi.fn(() => 'blob:preview');
      URL.revokeObjectURL = vi.fn();
    });

    it('does not offer to pay while nothing is confirmed and unpaid', () => {
      // A: waiting for the administrator, B and D: paid, E: cancelled, F: comprobante in review
      mocks.hook.reservations = [A, B, D, E, F];
      renderPage();
      expect(screen.queryByText(/confirmadas? por pagar/)).not.toBeInTheDocument();
    });

    it('invites to upload a comprobante when a reservation was confirmed', () => {
      // C (confirmed, unpaid) is already in ALL; G is a second one
      mocks.hook.reservations = [A, B, D, E, F, G];
      renderPage();
      expect(screen.getByText('Tienes 1 reserva confirmada por pagar')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Subir comprobante' })).toBeInTheDocument();
      expect(within(screen.getByRole('button', { name: /Ver detalle de Cancha 1, JUN 18/ })).getByText(
        'Confirmada \u00b7 por pagar'
      )).toBeInTheDocument();
    });

    it('counts every confirmed reservation that still needs a comprobante', () => {
      // C and G were never paid; H had its comprobante rejected
      mocks.hook.reservations = [...ALL, G, H];
      renderPage();
      expect(screen.getByText('Tienes 3 reservas confirmadas por pagar')).toBeInTheDocument();
    });

    describe('How to pay', () => {
      const INFO = {
        yapeNumber: '987654321',
        plinNumber: '911222333',
        yapeQrUrl: 'https://example.com/qr.png',
        bankName: 'Banco de la Naci\u00f3n',
        bankAccount: '123-4567890',
        bankCci: '002-123-456789',
        whatsappNumber: '51999888777',
      };

      it('shows the amount still to pay and the accounts of the club', () => {
        mocks.paymentInfo.mockReturnValue({ info: INFO, loading: false, error: false });
        // Only G (S/ 60) is confirmed and unpaid
        mocks.hook.reservations = [A, B, D, E, F, G];
        renderPage();

        const section = screen.getByRole('region', { name: 'C\u00f3mo pagar' });
        expect(within(section).getByText(/S\/\s*60\.00/)).toBeInTheDocument();
        expect(within(section).getByText('987 654 321')).toBeInTheDocument();
        expect(within(section).getByText('911 222 333')).toBeInTheDocument();
        expect(within(section).getByAltText('C\u00f3digo QR de Yape')).toHaveAttribute('src', 'https://example.com/qr.png');
        expect(within(section).getByText('123-4567890')).toBeInTheDocument();
      });

      it('adds up every reservation that still needs a comprobante', () => {
        mocks.paymentInfo.mockReturnValue({ info: INFO, loading: false, error: false });
        // C (S/ 40), G (S/ 60) and H (S/ 40, its comprobante was rejected)
        mocks.hook.reservations = [...ALL, G, H];
        renderPage();
        const section = screen.getByRole('region', { name: 'C\u00f3mo pagar' });
        expect(within(section).getByText(/S\/\s*140\.00/)).toBeInTheDocument();
        expect(section).toHaveTextContent('(3 reservas)');
      });

      it('asks for the accounts only while there is something to pay', () => {
        mocks.hook.reservations = [A, B, D, E, F]; // nothing confirmed and unpaid
        renderPage();
        expect(mocks.paymentInfo).toHaveBeenCalledWith(false);
        expect(screen.queryByRole('region', { name: 'C\u00f3mo pagar' })).not.toBeInTheDocument();

        cleanup();
        mocks.paymentInfo.mockClear();
        mocks.hook.reservations = [A, B, D, E, F, G];
        renderPage();
        expect(mocks.paymentInfo).toHaveBeenCalledWith(true);
      });

      it('does not show it for reservations whose comprobante is already in review', () => {
        mocks.hook.reservations = [F]; // voucher_received
        renderPage();
        expect(screen.queryByRole('region', { name: 'C\u00f3mo pagar' })).not.toBeInTheDocument();
      });
    });

    it('marks a rejected comprobante and shows why', async () => {
      mocks.hook.reservations = [...ALL, H];
      const user = userEvent.setup({ advanceTimers: () => {} });
      renderPage();
      const row = screen.getByRole('button', { name: /Ver detalle de Cancha 2, JUN 21/ });
      expect(within(row).getByText('Comprobante rechazado')).toBeInTheDocument();
      await user.click(row);
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('La captura no se ve')).toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Subir comprobante' })).toBeInTheDocument();
    });

    it('does not allow uploading before the administrator confirms', async () => {
      const user = userEvent.setup({ advanceTimers: () => {} });
      renderPage();
      await user.click(screen.getByRole('button', { name: /Ver detalle de Cancha 1, JUN 17/ }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText(/Cuando la confirme podr\u00e1s subir tu comprobante/)).toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: 'Subir comprobante' })).not.toBeInTheDocument();
    });

    it('shows the comprobantes already sent', async () => {
      mocks.getComprobantes.mockResolvedValue({
        f: [
          {
            id: 'v1',
            user_id: 'user-1',
            file_path: 'user-1/a.jpg',
            note: null,
            created_at: '2026-06-16T10:00:00Z',
            reservation_count: 2,
          },
        ],
      });
      const dialog = await (async () => {
        const user = userEvent.setup({ advanceTimers: () => {} });
        renderPage();
        await user.click(screen.getByRole('button', { name: /Ver detalle de Cancha 2, JUN 19/ }));
        return screen.findByRole('dialog');
      })();
      expect(await within(dialog).findByText('Comprobantes enviados')).toBeInTheDocument();
      expect(
        await within(dialog).findByRole('button', { name: /Ver comprobante 1 \(cubre 2 reservas\)/ })
      ).toBeInTheDocument();
    });

    it('opens the upload form from the banner with the confirmed reservations', async () => {
      mocks.hook.reservations = [...ALL, G];
      const user = userEvent.setup({ advanceTimers: () => {} });
      renderPage();
      await user.click(screen.getByRole('button', { name: 'Subir comprobante' }));
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText('Comprobante 1')).toBeInTheDocument();
      // Payable: C and G (unpaid) and F (comprobante under review), plus the "all" checkbox
      expect(within(dialog).getAllByRole('checkbox', { name: /^Cancha .* en el comprobante 1/ })).toHaveLength(3);
      expect(within(dialog).getByRole('checkbox', { name: /^Todas las reservas \(3\)/ })).toBeChecked();
    });

    it('opens the upload form from the detail with that reservation selected', async () => {
      mocks.hook.reservations = [...ALL, G];
      const user = userEvent.setup({ advanceTimers: () => {} });
      renderPage();
      await user.click(screen.getByRole('button', { name: /Ver detalle de Cancha 1, JUN 18/ }));
      const detail = await screen.findByRole('dialog');
      await user.click(within(detail).getByRole('button', { name: 'Subir comprobante' }));

      const dialog = await screen.findByRole('dialog', { name: undefined });
      expect(within(dialog).getByRole('checkbox', { name: /Cancha 1 \u00b7 JUN 18 .* en el comprobante 1/ })).toBeChecked();
      expect(within(dialog).getByRole('checkbox', { name: /Cancha 2 \u00b7 JUN 19 .* en el comprobante 1/ })).not.toBeChecked();
    });

    it('refreshes the list and confirms after sending a comprobante', async () => {
      mocks.hook.reservations = [...ALL, G];
      const user = userEvent.setup({ advanceTimers: () => {} });
      renderPage();
      await user.click(screen.getByRole('button', { name: 'Subir comprobante' }));
      const dialog = await screen.findByRole('dialog');

      const file = new File(['x'], 'yape.png', { type: 'image/png' });
      await user.upload(within(dialog).getByLabelText('Imagen del comprobante 1'), file);
      await user.click(within(dialog).getByRole('button', { name: 'Enviar comprobante' }));

      await waitFor(() => expect(mocks.uploadComprobante).toHaveBeenCalledTimes(1));
      expect(mocks.uploadComprobante.mock.calls[0][0]).toMatchObject({ userId: 'user-1', file });
      await waitFor(() => expect(mocks.refresh).toHaveBeenCalled());
      expect(await screen.findByText(/El administrador revisar\u00e1 tu pago/)).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('Empty states and actions', () => {
    it('invites to book when there are no upcoming reservations', () => {
      mocks.hook.reservations = [];
      renderPage();

      expect(screen.getByText('No tienes reservas pr\u00f3ximas')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Reservar una cancha/ })).toHaveAttribute('href', '/');
      expect(screen.getByText('S/ 0.00')).toBeInTheDocument();
      expect(screen.getAllByText('0 turnos').length).toBeGreaterThan(0);
    });

    it('has a message for the past and cancelled tabs', () => {
      mocks.hook.reservations = [];
      renderPage();

      fireEvent.click(tab(/Pasadas/));
      expect(screen.getByText('Todav\u00eda no tienes reservas pasadas')).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /Reservar una cancha/ })).not.toBeInTheDocument();

      fireEvent.click(tab(/Canceladas/));
      expect(screen.getByText('No tienes reservas canceladas')).toBeInTheDocument();
    });

    it('has a working "Nueva reserva" link and back link', () => {
      renderPage();
      expect(screen.getByRole('link', { name: /Nueva reserva/ })).toHaveAttribute('href', '/');
      expect(screen.getByRole('link', { name: /Volver a la agenda/ })).toHaveAttribute('href', '/');
    });

    it('refreshes the list on demand', () => {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
      expect(mocks.refresh).toHaveBeenCalledTimes(1);
    });
  });
});