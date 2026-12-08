import { describe, it, expect } from 'vitest';
import { formatHourRange12 } from '@/lib/dateUtils';

describe('formatHourRange12', () => {
  it('writes the period once when the range stays in the morning or the afternoon', () => {
    expect(formatHourRange12(9)).toBe('9:00 - 10:00 AM');
    expect(formatHourRange12(14)).toBe('2:00 - 3:00 PM');
    expect(formatHourRange12(21)).toBe('9:00 - 10:00 PM');
  });

  it('writes both periods when the range crosses noon', () => {
    expect(formatHourRange12(11)).toBe('11:00 AM - 12:00 PM');
  });

  it('writes 12 for noon, not 0', () => {
    expect(formatHourRange12(12)).toBe('12:00 - 1:00 PM');
  });

  it('covers every opening hour from 7 to 21 with a range that ends one hour later', () => {
    for (let hour = 7; hour <= 21; hour++) {
      const range = formatHourRange12(hour);
      const [start, end] = range.split(' - ');
      expect(parseInt(start, 10)).toBe(hour % 12 || 12);
      expect(parseInt(end, 10)).toBe((hour + 1) % 12 || 12);
    }
  });
});