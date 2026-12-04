import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import CalendarView from './CalendarView';
import type { Reservation, ReservationStatus, PaymentStatus } from '@/types';

// Fixed "today" so the tests do not depend on the day they run:
// Monday, June 15, 2026 (12:00 in Lima).
const NOW = new Date('2026-06-15T17:00:00Z');
const TODAY = '2026-06-15';

const makeReservation = (overrides: Partial<Reservation> = {}): Reservation => ({
  id: '1',
  court_id: 1,
  user_id: 'user-1',
  date: TODAY,
  start_hour: 10,
  status: 'pending_confirmation' as ReservationStatus,
  payment_status: 'pending' as PaymentStatus,
  price: 50,
  customer_name: 'Test User',
  customer_phone: '999999999',
  voucher_url: null,
  block_reason: null,
  created_by: null,
  created_at: '2026-06-01T10:00:00Z',
  updated_at: '2026-06-01T10:00:00Z',
  ...overrides,
});

// Day buttons are labelled "Lunes 15 de Jun"; the leading space avoids matching "15" when asking for "5"
const dayButton = (day: number, month = 'Jun') =>
  screen.getByRole('button', { name: new RegExp(`\\s${day} de ${month}$`, 'i') });

describe('CalendarView', () => {
  const onDateSelect = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    onDateSelect.mockClear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const renderCalendar = (props: Partial<React.ComponentProps<typeof CalendarView>> = {}) =>
    render(<CalendarView selectedDate="2026-06-20" onDateSelect={onDateSelect} {...props} />);

  it('shows the current month and year in the header', () => {
    renderCalendar();
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Junio de 2026');
  });

  it('displays the Spanish day headers (D L M M J V S)', () => {
    renderCalendar();
    for (const letter of ['D', 'L', 'J', 'V', 'S']) {
      expect(screen.getAllByText(letter)).toHaveLength(1);
    }
    // Martes and Miércoles share the letter M
    expect(screen.getAllByText('M')).toHaveLength(2);
  });

  it("highlights today's date", () => {
    renderCalendar();
    expect(dayButton(15).querySelector('span')).toHaveClass('bg-green-100');
  });

  it('highlights the selected date', () => {
    renderCalendar({ selectedDate: '2026-06-20' });
    const selected = dayButton(20);
    expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(selected.querySelector('span')).toHaveClass('bg-green-600');
    expect(dayButton(21)).toHaveAttribute('aria-pressed', 'false');
  });

  it('calls onDateSelect with the ISO date when clicking a day', () => {
    renderCalendar();
    fireEvent.click(dayButton(16));
    expect(onDateSelect).toHaveBeenCalledTimes(1);
    expect(onDateSelect).toHaveBeenCalledWith('2026-06-16');
  });

  it('navigates to the previous and next month', () => {
    renderCalendar();
    const heading = screen.getByRole('heading', { level: 2 });

    fireEvent.click(screen.getByLabelText('Mes anterior'));
    expect(heading).toHaveTextContent('Mayo de 2026');

    fireEvent.click(screen.getByLabelText('Mes siguiente'));
    fireEvent.click(screen.getByLabelText('Mes siguiente'));
    expect(heading).toHaveTextContent('Julio de 2026');
  });

  it('crosses the year boundary', () => {
    renderCalendar();
    const next = screen.getByLabelText('Mes siguiente');
    for (let i = 0; i < 7; i++) fireEvent.click(next);
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Enero de 2027');
  });

  it('returns to the current month when clicking "Hoy"', () => {
    renderCalendar();
    const heading = screen.getByRole('heading', { level: 2 });

    fireEvent.click(screen.getByLabelText('Mes siguiente'));
    fireEvent.click(screen.getByLabelText('Mes siguiente'));
    expect(heading).toHaveTextContent('Agosto de 2026');

    fireEvent.click(screen.getByText('Hoy'));
    expect(heading).toHaveTextContent('Junio de 2026');
  });

  describe('reservation indicators', () => {
    const indicator = (day: number) => dayButton(day).querySelector('.bg-orange-500');

    it('shows a dot on days that have reservations', () => {
      renderCalendar({ reservations: [makeReservation()] });
      expect(indicator(15)).not.toBeNull();
    });

    it('does not show a dot on days without reservations', () => {
      renderCalendar({ reservations: [makeReservation()] });
      expect(indicator(20)).toBeNull();
    });

    it('only counts reservations of the given court', () => {
      renderCalendar({ reservations: [makeReservation({ court_id: 2 })], courtId: 1 });
      expect(indicator(15)).toBeNull();

      cleanup();
      renderCalendar({ reservations: [makeReservation({ court_id: 2 })], courtId: 2 });
      expect(indicator(15)).not.toBeNull();
    });

    it('ignores reservations from other months', () => {
      renderCalendar({ reservations: [makeReservation({ date: '2026-07-15' })] });
      expect(indicator(15)).toBeNull();
    });
  });

  it('applies a custom className to the root', () => {
    const { container } = renderCalendar({ className: 'custom-calendar' });
    expect(container.firstElementChild).toHaveClass('custom-calendar');
  });

  it('disables dates before minDate', () => {
    renderCalendar({ minDate: '2026-06-10' });
    expect(dayButton(5)).toBeDisabled();
    expect(dayButton(9)).toBeDisabled();
    expect(dayButton(10)).toBeEnabled();
  });

  it('disables dates after maxDate', () => {
    renderCalendar({ maxDate: '2026-06-20' });
    expect(dayButton(25)).toBeDisabled();
    expect(dayButton(21)).toBeDisabled();
    expect(dayButton(20)).toBeEnabled();
  });

  it('does not call onDateSelect for a disabled date', () => {
    renderCalendar({ minDate: '2026-06-10' });
    fireEvent.click(dayButton(5));
    expect(onDateSelect).not.toHaveBeenCalled();
  });
});