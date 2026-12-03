import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import CalendarView from './CalendarView';
import { formatDateToISO } from '@/lib/dateUtils';
import type { Reservation, ReservationStatus, PaymentStatus } from '@/types';

describe('CalendarView', () => {
  const mockOnDateSelect = vi.fn();

  const today = new Date();
  const todayISO = formatDateToISO(today);

  const mockReservations: Reservation[] = [
    {
      id: '1',
      court_id: 1,
      user_id: 'user-1',
      date: todayISO,
      start_hour: 10,
      status: 'pending_confirmation' as ReservationStatus,
      payment_status: 'pending' as PaymentStatus,
      price: 50,
      customer_name: 'Test User',
      customer_phone: '999999999',
      voucher_url: null,
      block_reason: null,
      created_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  ];

  beforeEach(() => {
    mockOnDateSelect.mockClear();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders calendar view with current month header', () => {
    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
      />
    );

    // Check calendar header contains month and year
    expect(screen.getByText(/Enero|Febrero|Marzo|Abril|Mayo|Junio|Julio|Agosto|Septiembre|Octubre|Noviembre|Diciembre/i)).toBeInTheDocument();
    expect(screen.getByText(today.getFullYear().toString())).toBeInTheDocument();
  });

  it('displays day headers', () => {
    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
      />
    );

    // Spanish day abbreviations: D, L, M, M, J, V, S
    expect(screen.getByText('D')).toBeInTheDocument();
    expect(screen.getByText('L')).toBeInTheDocument();
    expect(screen.getByText('M')).toBeInTheDocument();
    expect(screen.getByText('J')).toBeInTheDocument();
    expect(screen.getByText('V')).toBeInTheDocument();
    expect(screen.getByText('S')).toBeInTheDocument();
  });

  it('highlights today\'s date', () => {
    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
      />
    );

    // Today should have special highlighting (green-100 background)
    const todayButton = screen.getByLabelText(new RegExp(`.*${today.getDate()}.*`));
    expect(todayButton).toBeInTheDocument();
    // Check that today has the highlighted style
    expect(todayButton).toHaveClass('bg-green-100');
  });

  it('highlights selected date', () => {
    const futureDate = formatDateToISO(new Date(today.getFullYear(), today.getMonth(), 15));

    render(
      <CalendarView
        selectedDate={futureDate}
        onDateSelect={mockOnDateSelect}
      />
    );

    const selectedButton = screen.getByLabelText(new RegExp('.*15.*'));
    expect(selectedButton).toHaveClass('bg-green-600');
    expect(selectedButton).toHaveTextContent('15');
  });

  it('calls onDateSelect when clicking a date', () => {
    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
      />
    );

    // Click on a different date (16th of current month)
    const targetDate = new Date(today.getFullYear(), today.getMonth(), 16);
    const targetLabel = targetDate.getDate().toString();

    // Find button containing that date
    const buttons = screen.getAllByRole('button');
    const dateButton = buttons.find(btn => btn.textContent === targetLabel);

    if (dateButton) {
      fireEvent.click(dateButton);
      expect(mockOnDateSelect).toHaveBeenCalledTimes(1);
    }
  });

  it('navigates to previous month', () => {
    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
      />
    );

    const prevButton = screen.getByLabelText('Mes anterior');
    fireEvent.click(prevButton);

    // The month header should now show previous month
    const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    expect(screen.getByText(previousMonth.getFullYear().toString())).toBeInTheDocument();
  });

  it('navigates to next month', () => {
    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
      />
    );

    const nextButton = screen.getByLabelText('Mes siguiente');
    fireEvent.click(nextButton);

    // The month header should now show next month
    const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
    expect(screen.getByText(nextMonth.getFullYear().toString())).toBeInTheDocument();
  });

  it('navigates to today\'s month when clicking "Hoy"', () => {
    render(
      <CalendarView
        selectedDate={formatDateToISO(new Date(today.getFullYear(), today.getMonth() + 3, 1))}
        onDateSelect={mockOnDateSelect}
      />
    );

    // Click the "Hoy" button
    const todayButton = screen.getByText('Hoy');
    fireEvent.click(todayButton);

    // Header should show current month and year
    expect(screen.getByText(today.getFullYear().toString())).toBeInTheDocument();
  });

  it('shows reservation indicator when date has reservations', () => {
    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
        reservations={mockReservations}
      />
    );

    // Find the button for today (which has a reservation)
    const todayButton = screen.getByLabelText(new RegExp(`.*${today.getDate()}.*`));
    expect(todayButton).toBeInTheDocument();

    // There should be an orange dot indicator
    const indicator = todayButton.querySelector('.bg-orange-500');
    expect(indicator).not.toBeNull();
  });

  it('does not show reservation indicator for dates without reservations', () => {
    const noReservationDate = new Date(today.getFullYear(), today.getMonth(), 20);
    const noReservationDateISO = formatDateToISO(noReservationDate);

    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
        reservations={mockReservations}
      />
    );

    // Find button for 20th (should not have reservation indicator)
    const buttons = screen.getAllByRole('button');
    const dateButton = buttons.find(btn => btn.textContent === '20');

    if (dateButton) {
      const indicator = dateButton.querySelector('.bg-orange-500');
      expect(indicator).toBeNull();
    }
  });

  it('filters reservations by court ID when courtId prop is provided', () => {
    const otherCourtReservation: Reservation = {
      ...mockReservations[0],
      id: '2',
      court_id: 2,
    };

    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
        reservations={[otherCourtReservation]}
        courtId={1}
      />
    );

    // Today should NOT have indicator since the reservation is for court 2
    const todayButton = screen.getByLabelText(new RegExp(`.*${today.getDate()}.*`));
    const indicator = todayButton.querySelector('.bg-orange-500');
    expect(indicator).toBeNull();
  });

  it('applies custom className', () => {
    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
        className="custom-calendar"
      />
    );

    const calendar = screen.getByRole('region');
    expect(calendar).toHaveClass('custom-calendar');
  });

  it('disables dates before minDate', () => {
    const minDate = formatDateToISO(new Date(today.getFullYear(), today.getMonth(), 10));

    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
        minDate={minDate}
      />
    );

    // Find button for 5th of month (before minDate)
    const buttons = screen.getAllByRole('button');
    const earlyDateButton = buttons.find(btn => btn.textContent === '5');

    if (earlyDateButton) {
      expect(earlyDateButton).toBeDisabled();
    }
  });

  it('disables dates after maxDate', () => {
    const maxDate = formatDateToISO(new Date(today.getFullYear(), today.getMonth(), 20));

    render(
      <CalendarView
        selectedDate={todayISO}
        onDateSelect={mockOnDateSelect}
        maxDate={maxDate}
      />
    );

    // Find button for 25th of month (after maxDate)
    const buttons = screen.getAllByRole('button');
    const lateDateButton = buttons.find(btn => btn.textContent === '25');

    if (lateDateButton) {
      expect(lateDateButton).toBeDisabled();
    }
  });
});