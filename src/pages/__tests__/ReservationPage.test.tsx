import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import ReservationPage from '../ReservationPage';

const mocks = vi.hoisted(() => ({
  createReservation: vi.fn(),
  showToast: vi.fn(),
  navigate: vi.fn(),
  user: { current: null as null | { id: string; full_name: string; phone: string | null } },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/api/reservation', () => ({ createReservation: mocks.createReservation }));

vi.mock('@/context/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/context/AuthContext')>()),
  default: () => ({ user: mocks.user.current }),
}));

vi.mock('@/hooks/useToast', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useToast')>()),
  default: () => ({ showToast: mocks.showToast }),
}));

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => mocks.navigate,
}));

const STORAGE_KEY = 'booking-selection-v1';

// Unsorted on purpose: the page sorts by date, then hour, then court
const selection = [
  { courtId: 2, date: '2026-06-17', hour: 18, price: 40 },
  { courtId: 1, date: '2026-06-19', hour: 19, price: 50 },
  { courtId: 1, date: '2026-06-17', hour: 8, price: 40 },
];

const seed = (items: unknown[] = selection) =>
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items));

const renderPage = () =>
  render(
    <MemoryRouter>
      <ReservationPage />
    </MemoryRouter>
  );

const nameInput = () => screen.getByLabelText('Nombre del tenista');
const phoneInput = () => screen.getByLabelText('N\u00famero de WhatsApp');
const countrySelect = () => screen.getByLabelText('C\u00f3digo de pa\u00eds');
const confirmButton = () => screen.getByRole('button', { name: /Confirmar reserva/ });

describe('ReservationPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    localStorage.clear();
    mocks.user.current = { id: 'user-1', full_name: 'Juan P\u00e9rez', phone: null };
    mocks.createReservation.mockResolvedValue({ success: true, reservationId: 'r1' });
    seed();
  });

  afterEach(() => {
    cleanup();
  });

  describe('Summary', () => {
    it('lists the chosen slots ordered by date, hour and court', () => {
      renderPage();

      const rows = screen.getAllByRole('article');
      expect(rows).toHaveLength(3);
      expect(rows[0]).toHaveTextContent('Cancha 1');
      expect(rows[0]).toHaveTextContent('JUN 17');
      expect(rows[0]).toHaveTextContent('08:00 \u2013 09:00');
      expect(rows[1]).toHaveTextContent('Cancha 2');
      expect(rows[1]).toHaveTextContent('18:00 \u2013 19:00');
      expect(rows[2]).toHaveTextContent('JUN 19');
      expect(rows[2]).toHaveTextContent('19:00 \u2013 20:00');
    });

    it('shows the day icon, the price and the duration of each slot', () => {
      renderPage();
      const first = screen.getAllByRole('article')[0];
      expect(first).toHaveTextContent('MI\u00c9');
      expect(first).toHaveTextContent('17');
      expect(first).toHaveTextContent('S/ 40.00');
      expect(first).toHaveTextContent('1 hora');
    });

    it('shows the count and the total', () => {
      renderPage();
      expect(screen.getByText('3 turnos')).toBeInTheDocument();
      expect(screen.getByText('3 turnos seleccionados')).toBeInTheDocument();
      expect(screen.getByText('S/ 130.00')).toBeInTheDocument();
    });

    it('uses the singular for one slot', () => {
      seed([selection[0]]);
      renderPage();
      expect(screen.getByText('1 turno')).toBeInTheDocument();
      expect(screen.getByText('1 turno seleccionado')).toBeInTheDocument();
    });

    it('removes a slot and updates the total and the stored selection', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.click(screen.getAllByRole('button', { name: /Quitar/ })[1]);

      expect(screen.getAllByRole('article')).toHaveLength(2);
      expect(screen.getByText('2 turnos')).toBeInTheDocument();
      expect(screen.getByText('S/ 90.00')).toBeInTheDocument();
      expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) as string)).toHaveLength(2);
    });

    it('shows an empty state, hides the player form and disables confirming', async () => {
      seed([]);
      renderPage();

      expect(screen.getByText('No tienes horarios seleccionados')).toBeInTheDocument();
      expect(screen.queryByLabelText('Nombre del tenista')).not.toBeInTheDocument();
      expect(confirmButton()).toBeDisabled();
      expect(screen.getByText('0 turnos')).toBeInTheDocument();
    });

    it('goes back to the calendar from both back buttons', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.click(screen.getByRole('button', { name: /Volver a elegir horarios/ }));
      await user.click(screen.getByRole('button', { name: /Regresar/ }));

      expect(mocks.navigate).toHaveBeenCalledTimes(2);
      expect(mocks.navigate).toHaveBeenCalledWith('/');
    });
  });

  describe('Player details', () => {
    it('shows the section with its explanation', () => {
      renderPage();
      expect(screen.getByRole('heading', { name: 'Datos del tenista' })).toBeInTheDocument();
      expect(screen.getByText(/identificar tu reserva y enviarte la confirmaci\u00f3n/)).toBeInTheDocument();
      expect(screen.getByText('Incluye un n\u00famero donde podamos contactarte.')).toBeInTheDocument();
    });

    it('prefills the name from the profile and defaults the country to Peru', () => {
      renderPage();
      expect(nameInput()).toHaveValue('Juan P\u00e9rez');
      expect(countrySelect()).toHaveValue('PE');
      expect(phoneInput()).toHaveValue('');
    });

    it('prefills the phone saved in the profile, split from its country code', () => {
      mocks.user.current = { id: 'user-1', full_name: 'Juan P\u00e9rez', phone: '+573001234567' };
      renderPage();
      expect(countrySelect()).toHaveValue('CO');
      expect(phoneInput()).toHaveValue('3001234567');
    });

    it('reads a legacy Peruvian number saved without the code', () => {
      mocks.user.current = { id: 'user-1', full_name: 'Juan P\u00e9rez', phone: '987654321' };
      renderPage();
      expect(countrySelect()).toHaveValue('PE');
      expect(phoneInput()).toHaveValue('987654321');
    });

    it('lets the name be changed (to book for somebody else)', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.clear(nameInput());
      await user.type(nameInput(), 'Mar\u00eda Castillo');
      expect(nameInput()).toHaveValue('Mar\u00eda Castillo');
    });
  });

  describe('Validation', () => {
    it('asks for the missing data, focuses the first problem and does not book', async () => {
      const user = userEvent.setup();
      renderPage();

      await user.clear(nameInput());
      await user.click(confirmButton());

      expect(mocks.showToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'warning', title: 'Completa tu nombre y n\u00famero de WhatsApp' })
      );
      expect(screen.getByText('Ingresa el nombre del tenista.')).toBeInTheDocument();
      expect(screen.getByText('Ingresa tu n\u00famero de WhatsApp.')).toBeInTheDocument();
      expect(nameInput()).toHaveFocus();
      expect(mocks.createReservation).not.toHaveBeenCalled();
    });

    it('focuses the phone when only the phone is missing', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(confirmButton());

      expect(phoneInput()).toHaveFocus();
      expect(nameInput()).toHaveAttribute('aria-invalid', 'false');
      expect(phoneInput()).toHaveAttribute('aria-invalid', 'true');
    });

    it('rejects a Peruvian number that does not start with 9', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.type(phoneInput(), '187654321');
      await user.click(confirmButton());

      expect(screen.getByText(/9 d\u00edgitos que empiecen con 9/)).toBeInTheDocument();
      expect(mocks.createReservation).not.toHaveBeenCalled();
    });

    it('clears an error as soon as the field is edited', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.click(confirmButton());
      expect(screen.getByText('Ingresa tu n\u00famero de WhatsApp.')).toBeInTheDocument();

      await user.type(phoneInput(), '9');
      expect(screen.queryByText('Ingresa tu n\u00famero de WhatsApp.')).not.toBeInTheDocument();
    });

    it('applies the generic rule outside Peru', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.selectOptions(countrySelect(), 'CO');
      await user.type(phoneInput(), '12345');
      await user.click(confirmButton());
      expect(screen.getByText('Ingresa entre 6 y 14 d\u00edgitos.')).toBeInTheDocument();
    });
  });

  describe('Confirming', () => {
    const fillAndConfirm = async (number = '987654321') => {
      const user = userEvent.setup();
      renderPage();
      await user.type(phoneInput(), number);
      await user.click(confirmButton());
      return user;
    };

    it('books every slot with the player data, the +51 number and the account', async () => {
      await fillAndConfirm();

      await waitFor(() => expect(mocks.createReservation).toHaveBeenCalledTimes(3));
      expect(mocks.createReservation.mock.calls.map(([arg]) => [arg.courtId, arg.date, arg.startHour])).toEqual([
        [1, '2026-06-17', 8],
        [2, '2026-06-17', 18],
        [1, '2026-06-19', 19],
      ]);
      expect(mocks.createReservation).toHaveBeenCalledWith(
        expect.objectContaining({
          customerName: 'Juan P\u00e9rez',
          customerPhone: '+51987654321',
          userId: 'user-1',
          price: 40,
          paymentMethod: 'yape',
        })
      );
    });

    it('books for a different player and country when the form is changed', async () => {
      const user = userEvent.setup();
      renderPage();
      await user.clear(nameInput());
      await user.type(nameInput(), '  Mar\u00eda Castillo ');
      await user.selectOptions(countrySelect(), 'CO');
      await user.type(phoneInput(), '300 123 4567');
      await user.click(confirmButton());

      await waitFor(() => expect(mocks.createReservation).toHaveBeenCalledTimes(3));
      expect(mocks.createReservation).toHaveBeenCalledWith(
        expect.objectContaining({ customerName: 'Mar\u00eda Castillo', customerPhone: '+573001234567' })
      );
    });

    it('thanks the user, clears the selection and opens "Mis reservas"', async () => {
      await fillAndConfirm();

      await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith('/my-reservations'));
      expect(mocks.showToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'success', title: '\u00a1Solicitud enviada!' })
      );
      expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) as string)).toEqual([]);
      expect(localStorage.getItem('customerPhone')).toBe('+51987654321');
    });

    it('disables the form while booking', async () => {
      let release: (value: unknown) => void = () => {};
      mocks.createReservation.mockReturnValue(new Promise((resolve) => (release = resolve)));

      await fillAndConfirm();

      expect(await screen.findByRole('button', { name: 'Reservando...' })).toBeDisabled();
      expect(nameInput()).toBeDisabled();
      expect(screen.getByRole('button', { name: /Regresar/ })).toBeDisabled();

      release({ success: true });
      await waitFor(() => expect(mocks.navigate).toHaveBeenCalled());
    });

    it('keeps only the failed slots and explains why when some cannot be booked', async () => {
      mocks.createReservation
        .mockResolvedValueOnce({ success: true })
        .mockResolvedValueOnce({ success: false, message: 'Este horario ya fue reservado.' })
        .mockResolvedValueOnce({ success: true });

      await fillAndConfirm();

      const alert = await screen.findByText('No se pudieron reservar estos horarios');
      const box = alert.closest('[role="alert"]') as HTMLElement;
      expect(within(box).getByText(/Cancha 2, JUN 17/)).toHaveTextContent('Este horario ya fue reservado.');

      expect(screen.getAllByRole('article')).toHaveLength(1);
      expect(screen.getByText('1 turno')).toBeInTheDocument();
      expect(mocks.navigate).not.toHaveBeenCalled();
      expect(mocks.showToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'warning', title: 'Se reservaron 2 de 3 turnos' })
      );
      // The two booked slots are gone from the stored selection, the failed one stays
      expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY) as string)).toEqual([selection[0]]);
      expect(localStorage.getItem('customerPhone')).toBe('+51987654321');
    });

    it('reports an error and keeps everything when nothing could be booked', async () => {
      mocks.createReservation.mockResolvedValue({ success: false, message: 'Sin conexi\u00f3n' });

      await fillAndConfirm();

      await screen.findByText('No se pudieron reservar estos horarios');
      expect(screen.getAllByRole('article')).toHaveLength(3);
      expect(mocks.showToast).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'error', title: 'No se pudo completar la reserva' })
      );
      expect(localStorage.getItem('customerPhone')).toBeNull();
    });

    it('treats a thrown error as a failed slot', async () => {
      mocks.createReservation.mockRejectedValue(new Error('boom'));
      await fillAndConfirm();
      // All three slots throw, so each one is listed with the message
      expect(await screen.findAllByText(/boom/)).toHaveLength(3);
    });

    it('asks to sign in when there is no account', async () => {
      mocks.user.current = null;
      const user = userEvent.setup();
      renderPage();
      await user.type(nameInput(), 'Ana');
      await user.type(phoneInput(), '987654321');
      await user.click(confirmButton());

      expect(mocks.showToast).toHaveBeenCalledWith(expect.objectContaining({ type: 'error', title: 'Inicia sesi\u00f3n' }));
      expect(mocks.createReservation).not.toHaveBeenCalled();
    });
  });
});