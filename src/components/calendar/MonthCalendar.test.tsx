import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import MonthCalendar from './MonthCalendar';

// Today is Saturday, December 5, 2026; bookings open for 60 days (until February 3, 2027)
const MIN = '2026-12-05';
const MAX = '2027-02-03';

const renderCalendar = (props: Partial<React.ComponentProps<typeof MonthCalendar>> = {}) => {
  const onSelect = vi.fn();
  render(<MonthCalendar selected={MIN} min={MIN} max={MAX} onSelect={onSelect} {...props} />);
  return { onSelect };
};

const day = (label: RegExp) => screen.getByRole('button', { name: label });

describe('MonthCalendar', () => {
  afterEach(cleanup);

  it('shows the whole month of the selected date', () => {
    renderCalendar();
    expect(screen.getByText('Diciembre 2026')).toBeInTheDocument();
    expect(within(screen.getByRole('grid')).getAllByRole('button')).toHaveLength(31);
  });

  it('starts weeks on Monday', () => {
    renderCalendar();
    expect(screen.getAllByText(/^[LMJVSD]$/).map((e) => e.textContent).join('')).toBe('LMMJVSD');
    // December 1, 2026 is a Tuesday: one empty cell before it
    expect(screen.getByRole('grid').querySelectorAll('[aria-hidden="true"]')).toHaveLength(1);
  });

  it('marks today and the selected date', () => {
    renderCalendar({ selected: '2026-12-12' });
    expect(day(/^5 de diciembre de 2026, hoy/)).toHaveAttribute('aria-pressed', 'false');
    expect(day(/^12 de diciembre de 2026/)).toHaveAttribute('aria-pressed', 'true');
  });

  it('does not allow past days', () => {
    renderCalendar();
    expect(day(/^4 de diciembre de 2026/)).toBeDisabled();
    expect(day(/^1 de diciembre de 2026/)).toBeDisabled();
    expect(day(/^5 de diciembre de 2026/)).toBeEnabled();
    expect(day(/^31 de diciembre de 2026/)).toBeEnabled();
  });

  it('does not allow days beyond the booking window', () => {
    renderCalendar({ selected: '2027-02-03' });
    expect(screen.getByText('Febrero 2027')).toBeInTheDocument();
    expect(day(/^3 de febrero de 2027/)).toBeEnabled();
    expect(day(/^4 de febrero de 2027/)).toBeDisabled();
    expect(day(/^28 de febrero de 2027/)).toBeDisabled();
  });

  it('reports the chosen date as YYYY-MM-DD', () => {
    const { onSelect } = renderCalendar();
    fireEvent.click(day(/^9 de diciembre de 2026/));
    expect(onSelect).toHaveBeenCalledWith('2026-12-09');
  });

  it('does not report a disabled day', () => {
    const { onSelect } = renderCalendar();
    fireEvent.click(day(/^2 de diciembre de 2026/));
    expect(onSelect).not.toHaveBeenCalled();
  });

  describe('Paging', () => {
    it('moves to the next and previous months', () => {
      const { onSelect } = renderCalendar();
      fireEvent.click(screen.getByRole('button', { name: 'Mes siguiente' }));
      expect(screen.getByText('Enero 2027')).toBeInTheDocument();
      fireEvent.click(day(/^15 de enero de 2027/));
      expect(onSelect).toHaveBeenCalledWith('2027-01-15');

      fireEvent.click(screen.getByRole('button', { name: 'Mes anterior' }));
      expect(screen.getByText('Diciembre 2026')).toBeInTheDocument();
    });

    it('cannot go before the current month', () => {
      renderCalendar();
      expect(screen.getByRole('button', { name: 'Mes anterior' })).toBeDisabled();
    });

    it('cannot go past the last month of the booking window', () => {
      renderCalendar();
      const next = screen.getByRole('button', { name: 'Mes siguiente' });
      fireEvent.click(next);
      fireEvent.click(next);
      expect(screen.getByText('Febrero 2027')).toBeInTheDocument();
      expect(next).toBeDisabled();
    });

    it('opens on the month of the selected date', () => {
      renderCalendar({ selected: '2027-01-20' });
      expect(screen.getByText('Enero 2027')).toBeInTheDocument();
    });
  });

  it('tells which days already have chosen turns', () => {
    renderCalendar({ marked: new Set(['2026-12-10']) });
    expect(day(/^10 de diciembre de 2026, tiene horarios elegidos/)).toBeInTheDocument();
    expect(day(/^11 de diciembre de 2026$/)).toBeInTheDocument();
  });
});