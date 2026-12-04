import { useCallback, useMemo, useState } from 'react';

export interface BookingItem {
  courtId: number;
  date: string; // YYYY-MM-DD
  hour: number;
  price: number;
}

const STORAGE_KEY = 'booking-selection-v1';

/** Same format as occupiedSlotKey() so both can be compared directly. */
export const bookingKey = (item: Pick<BookingItem, 'courtId' | 'date' | 'hour'>) =>
  `${item.courtId}|${item.date}|${item.hour}`;

export const sortBookings = (items: BookingItem[]) =>
  [...items].sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.hour - b.hour || a.courtId - b.courtId
  );

const isValidItem = (value: unknown): value is BookingItem => {
  const v = value as Partial<BookingItem> | null;
  return (
    !!v &&
    typeof v.courtId === 'number' &&
    typeof v.date === 'string' &&
    typeof v.hour === 'number' &&
    typeof v.price === 'number'
  );
};

const readStorage = (): BookingItem[] => {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(isValidItem) : [];
  } catch {
    return [];
  }
};

const writeStorage = (items: BookingItem[]) => {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* storage unavailable: the selection simply will not survive a reload */
  }
};

/**
 * Slots chosen by the client across days and courts. Kept in sessionStorage so
 * it survives navigating between the calendar and the summary page.
 */
export function useBookingSelection() {
  const [items, setItems] = useState<BookingItem[]>(readStorage);

  // Persist synchronously (idempotent) so a navigation right after an update
  // never loses it.
  const update = useCallback((fn: (current: BookingItem[]) => BookingItem[]) => {
    setItems((current) => {
      const next = fn(current);
      writeStorage(next);
      return next;
    });
  }, []);

  const keys = useMemo(() => new Set(items.map(bookingKey)), [items]);

  const has = useCallback(
    (courtId: number, date: string, hour: number) =>
      keys.has(bookingKey({ courtId, date, hour })),
    [keys]
  );

  const toggle = useCallback(
    (item: BookingItem) =>
      update((current) =>
        current.some((i) => bookingKey(i) === bookingKey(item))
          ? current.filter((i) => bookingKey(i) !== bookingKey(item))
          : [...current, item]
      ),
    [update]
  );

  const removeMany = useCallback(
    (toRemove: string[]) => {
      if (toRemove.length === 0) return;
      const set = new Set(toRemove);
      update((current) => current.filter((i) => !set.has(bookingKey(i))));
    },
    [update]
  );

  const remove = useCallback((key: string) => removeMany([key]), [removeMany]);
  const clear = useCallback(() => update(() => []), [update]);

  const total = useMemo(() => items.reduce((sum, i) => sum + i.price, 0), [items]);

  return { items, count: items.length, total, has, toggle, remove, removeMany, clear };
}

export default useBookingSelection;