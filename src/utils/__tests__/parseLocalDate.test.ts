import { describe, it, expect } from 'vitest';
import { format } from 'date-fns';
import { parseLocalDate, formatDateToDD_MM_AAAA } from '@/lib/dateUtils';

describe('parseLocalDate', () => {
  it('keeps the calendar day of a YYYY-MM-DD string', () => {
    const d = parseLocalDate('2026-06-17');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(5);
    expect(d.getDate()).toBe(17);
  });

  it('is local midnight, so formatting never shifts the day', () => {
    expect(parseLocalDate('2026-06-17').getHours()).toBe(0);
    expect(format(parseLocalDate('2026-01-01'), 'yyyy-MM-dd')).toBe('2026-01-01');
    expect(format(parseLocalDate('2026-12-31'), 'yyyy-MM-dd')).toBe('2026-12-31');
  });

  it('ignores a time part when the database returns a timestamp', () => {
    expect(format(parseLocalDate('2026-06-17T00:00:00+00:00'), 'yyyy-MM-dd')).toBe('2026-06-17');
  });

  it('matches formatDateToDD_MM_AAAA', () => {
    expect(formatDateToDD_MM_AAAA('2026-06-17')).toBe('17/06/2026');
    expect(format(parseLocalDate('2026-06-17'), 'dd/MM/yyyy')).toBe('17/06/2026');
  });

  it('differs from new Date(string) in timezones behind UTC (the bug it fixes)', () => {
    const offsetMinutes = new Date(2026, 5, 17).getTimezoneOffset();
    const viaString = new Date('2026-06-17').getDate();
    if (offsetMinutes > 0) {
      // Behind UTC (Lima is UTC-5): the plain constructor lands on the 16th
      expect(viaString).toBe(16);
    }
    expect(parseLocalDate('2026-06-17').getDate()).toBe(17);
  });
});