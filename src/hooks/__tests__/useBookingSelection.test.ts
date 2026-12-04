import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
  useBookingSelection,
  bookingKey,
  sortBookings,
  type BookingItem,
} from '../useBookingSelection';

const slot = (courtId: number, date: string, hour: number, price = 40): BookingItem => ({
  courtId,
  date,
  hour,
  price,
});

describe('useBookingSelection', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('starts empty', () => {
    const { result } = renderHook(() => useBookingSelection());
    expect(result.current.items).toEqual([]);
    expect(result.current.count).toBe(0);
    expect(result.current.total).toBe(0);
  });

  it('adds slots from different days and courts and sums their prices', () => {
    const { result } = renderHook(() => useBookingSelection());

    act(() => result.current.toggle(slot(1, '2026-06-17', 8, 40)));
    act(() => result.current.toggle(slot(2, '2026-06-17', 18, 50)));
    act(() => result.current.toggle(slot(1, '2026-06-19', 19, 60)));

    expect(result.current.count).toBe(3);
    expect(result.current.total).toBe(150);
    expect(result.current.has(2, '2026-06-17', 18)).toBe(true);
    expect(result.current.has(2, '2026-06-17', 8)).toBe(false);
  });

  it('toggling the same slot twice removes it', () => {
    const { result } = renderHook(() => useBookingSelection());

    act(() => result.current.toggle(slot(1, '2026-06-17', 8)));
    act(() => result.current.toggle(slot(1, '2026-06-17', 8)));

    expect(result.current.count).toBe(0);
  });

  it('treats the same hour on another court or day as a different slot', () => {
    const { result } = renderHook(() => useBookingSelection());

    act(() => result.current.toggle(slot(1, '2026-06-17', 8)));
    act(() => result.current.toggle(slot(2, '2026-06-17', 8)));
    act(() => result.current.toggle(slot(1, '2026-06-18', 8)));

    expect(result.current.count).toBe(3);
  });

  it('removes one slot by key and several at once', () => {
    const { result } = renderHook(() => useBookingSelection());
    act(() => result.current.toggle(slot(1, '2026-06-17', 8)));
    act(() => result.current.toggle(slot(1, '2026-06-17', 9)));
    act(() => result.current.toggle(slot(2, '2026-06-17', 10)));

    act(() => result.current.remove(bookingKey(slot(1, '2026-06-17', 8))));
    expect(result.current.count).toBe(2);

    act(() =>
      result.current.removeMany([
        bookingKey(slot(1, '2026-06-17', 9)),
        bookingKey(slot(2, '2026-06-17', 10)),
      ])
    );
    expect(result.current.count).toBe(0);
  });

  it('clear empties the selection', () => {
    const { result } = renderHook(() => useBookingSelection());
    act(() => result.current.toggle(slot(1, '2026-06-17', 8)));
    act(() => result.current.clear());
    expect(result.current.count).toBe(0);
  });

  it('keeps the selection when the page remounts (calendar -> summary)', () => {
    const first = renderHook(() => useBookingSelection());
    act(() => first.result.current.toggle(slot(1, '2026-06-17', 8, 45)));
    first.unmount();

    const second = renderHook(() => useBookingSelection());
    expect(second.result.current.count).toBe(1);
    expect(second.result.current.total).toBe(45);
  });

  it('ignores corrupted storage', () => {
    sessionStorage.setItem('booking-selection-v1', '{not json');
    const { result } = renderHook(() => useBookingSelection());
    expect(result.current.items).toEqual([]);
  });

  it('drops malformed entries from storage', () => {
    sessionStorage.setItem(
      'booking-selection-v1',
      JSON.stringify([slot(1, '2026-06-17', 8), { courtId: 'x' }, null])
    );
    const { result } = renderHook(() => useBookingSelection());
    expect(result.current.count).toBe(1);
  });
});

describe('sortBookings', () => {
  it('orders by date, then hour, then court without mutating the input', () => {
    const input = [
      slot(2, '2026-06-19', 10),
      slot(2, '2026-06-17', 18),
      slot(1, '2026-06-17', 18),
      slot(1, '2026-06-17', 8),
    ];
    const copy = [...input];

    expect(sortBookings(input).map(bookingKey)).toEqual([
      '1|2026-06-17|8',
      '1|2026-06-17|18',
      '2|2026-06-17|18',
      '2|2026-06-19|10',
    ]);
    expect(input).toEqual(copy);
  });
});