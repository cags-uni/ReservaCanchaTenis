import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CalendarPage from '../CalendarPage';

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks')>()),
  useOccupiedSlots: () => ({ occupied: new Map(), loading: false, error: null }),
  useFareRanges: () => ({ loading: false, getPriceForHour: () => 30 }),
}));

// Saturday, December 5, 2026, noon in Lima
const NOW = new Date('2026-12-05T17:00:00Z');

const renderPage = () =>
  render(
    <MemoryRouter>
      <CalendarPage />
    </MemoryRouter>
  );

const courtTitles = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
const monthButton = () => screen.getByRole('button', { name: /Abrir calendario del mes/ });
const calendar = () => screen.queryByRole('dialog', { name: 'Calendario del mes' });

describe('CalendarPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    sessionStorage.clear();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe('"Mis reservas" button', () => {
    it('replaces the "Reserva tu cancha" box and goes to Mis reservas', () => {
      renderPage();
      expect(screen.queryByText('Reserva tu cancha')).not.toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Mis reservas/ })).toHaveAttribute('href', '/my-reservations');
    });
  });

  describe('Court filter', () => {
    it('shows every court by default', () => {
      renderPage();
      expect(screen.getByRole('button', { name: 'Todas las canchas' })).toHaveAttribute('aria-pressed', 'true');
      expect(courtTitles()).toEqual(['Cancha 1', 'Cancha 2']);
    });

    it('shows only the chosen court', () => {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: 'Cancha 2' }));
      expect(courtTitles()).toEqual(['Cancha 2']);
      expect(screen.getByRole('button', { name: 'Cancha 2' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('button', { name: 'Todas las canchas' })).toHaveAttribute('aria-pressed', 'false');

      fireEvent.click(screen.getByRole('button', { name: 'Cancha 1' }));
      expect(courtTitles()).toEqual(['Cancha 1']);
    });

    it('goes back to every court', () => {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: 'Cancha 1' }));
      fireEvent.click(screen.getByRole('button', { name: 'Todas las canchas' }));
      expect(courtTitles()).toEqual(['Cancha 1', 'Cancha 2']);
    });

    it('keeps the turns already chosen when the court on screen changes', () => {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: /Cancha 1, 18:00 \u2013 19:00, disponible/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Cancha 2' }));
      fireEvent.click(screen.getByRole('button', { name: /Cancha 2, 19:00 \u2013 20:00, disponible/ }));
      expect(screen.getByRole('button', { name: /Continuar \u00b7 2 turnos/ })).toBeInTheDocument();
    });
  });

  describe('Month calendar', () => {
    it('is closed until the month is clicked', () => {
      renderPage();
      expect(calendar()).not.toBeInTheDocument();
      expect(monthButton()).toHaveAttribute('aria-expanded', 'false');

      fireEvent.click(monthButton());
      expect(calendar()).toBeInTheDocument();
      expect(monthButton()).toHaveAttribute('aria-expanded', 'true');
      expect(within(calendar()!).getByText('Diciembre 2026')).toBeInTheDocument();
    });

    it('jumps to a far date and brings its week into the strip', () => {
      renderPage();
      fireEvent.click(monthButton());
      fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
      fireEvent.click(screen.getByRole('button', { name: /^15 de enero de 2027/ }));

      expect(calendar()).not.toBeInTheDocument();
      expect(monthButton()).toHaveTextContent('Enero 2027');
      const selected = screen
        .getAllByRole('button', { pressed: true })
        .find((b) => /VIE\s*15/.test(b.textContent ?? ''));
      expect(selected).toBeDefined();
    });

    it('books the turns on the date chosen in the calendar', () => {
      renderPage();
      fireEvent.click(monthButton());
      fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
      fireEvent.click(screen.getByRole('button', { name: /^15 de enero de 2027/ }));
      fireEvent.click(screen.getByRole('button', { name: /Cancha 1, 07:00 \u2013 08:00, disponible/ }));

      const saved = JSON.parse(sessionStorage.getItem('booking-selection-v1') ?? '[]');
      expect(saved).toEqual([{ courtId: 1, date: '2027-01-15', hour: 7, price: 30 }]);
    });

    it('can reach the last day of the booking window', () => {
      renderPage();
      fireEvent.click(monthButton());
      const next = screen.getByRole('button', { name: 'Mes siguiente' });
      fireEvent.click(next);
      fireEvent.click(next);
      fireEvent.click(screen.getByRole('button', { name: /^3 de febrero de 2027/ }));
      expect(monthButton()).toHaveTextContent('Febrero 2027');
    });

    it('does not offer past days or days beyond the window', () => {
      renderPage();
      fireEvent.click(monthButton());
      expect(screen.getByRole('button', { name: /^4 de diciembre de 2026/ })).toBeDisabled();
      const next = screen.getByRole('button', { name: 'Mes siguiente' });
      fireEvent.click(next);
      fireEvent.click(next);
      expect(screen.getByRole('button', { name: /^4 de febrero de 2027/ })).toBeDisabled();
    });

    it('closes with Escape', () => {
      renderPage();
      fireEvent.click(monthButton());
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(calendar()).not.toBeInTheDocument();
    });

    it('closes when clicking outside', () => {
      renderPage();
      fireEvent.click(monthButton());
      fireEvent.mouseDown(screen.getByRole('heading', { name: 'Sistema de Reservas' }));
      expect(calendar()).not.toBeInTheDocument();
    });

    it('does not close when clicking inside', () => {
      renderPage();
      fireEvent.click(monthButton());
      fireEvent.mouseDown(screen.getByText('Diciembre 2026', { selector: 'strong' }));
      expect(calendar()).toBeInTheDocument();
    });

    it('closes when the month is clicked again', () => {
      renderPage();
      fireEvent.click(monthButton());
      fireEvent.click(monthButton());
      expect(calendar()).not.toBeInTheDocument();
    });
  });

  describe('Existing date strip still works', () => {
    it('selects a day of the strip', () => {
      renderPage();
      const monday = screen.getAllByRole('button').find((b) => /LUN\s*7/.test(b.textContent ?? ''))!;
      fireEvent.click(monday);
      expect(monday).toHaveAttribute('aria-pressed', 'true');
    });

    it('pages week by week', () => {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
      expect(screen.getAllByRole('button').some((b) => /SÁB\s*12/.test(b.textContent ?? ''))).toBe(true);
      expect(screen.getByRole('button', { name: 'Semana anterior' })).toBeEnabled();
    });
  });
});