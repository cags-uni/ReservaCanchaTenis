// Tests for dateUtils.ts

import {
  formatDateToDD_MM_AAAA,
  formatDateToISO,
  formatHourTo12Hour,
  formatTimeTo12Hour,
  formatTimeSlotRange,
  formatDateTimeFull,
  localToUtc,
  utcToLocal,
  getTodayInLima,
  getCurrentHourInLima,
  isDateNotInPast,
  isToday,
  isSlotInPast,
  isValidDate,
  isValidHour,
  getTimeSlots,
  getAvailableSlotsCount,
  getSlotIndex,
  getHourFromIndex,
  getMonthName,
  getShortMonthName,
  getDayName,
  formatCalendarHeader,
  getFirstDayOfMonth,
  getLastDayOfMonth,
  getDaysInMonth,
  addMonths,
  addDays,
  getCalendarDays,
  compareDates,
  areDatesEqual,
  DEFAULT_OPENING_HOUR,
  DEFAULT_CLOSING_HOUR,
} from '../lib/dateUtils';

describe('dateUtils', () => {
  // ============================================
  // Date Formatting Tests
  // ============================================

  describe('formatDateToDD_MM_AAAA', () => {
    it('formats a string date correctly', () => {
      expect(formatDateToDD_MM_AAAA('2024-01-15')).toBe('15/01/2024');
    });

    it('formats a Date object correctly', () => {
      const date = new Date('2024-01-15T00:00:00');
      expect(formatDateToDD_MM_AAAA(date)).toBe('15/01/2024');
    });

    it('handles dates at end of month', () => {
      expect(formatDateToDD_MM_AAAA('2024-02-29')).toBe('29/02/2024');
    });

    it('handles single digit day and month', () => {
      expect(formatDateToDD_MM_AAAA('2024-05-03')).toBe('03/05/2024');
    });
  });

  describe('formatDateToISO', () => {
    it('formats a string date to ISO format', () => {
      expect(formatDateToISO('2024-01-15')).toBe('2024-01-15');
    });

    it('handles Date objects', () => {
      const date = new Date('2024-01-15T00:00:00');
      expect(formatDateToISO(date)).toBe('2024-01-15');
    });
  });

  describe('formatHourTo12Hour', () => {
    it('formats morning hours correctly', () => {
      expect(formatHourTo12Hour(7)).toBe('7:00 AM');
      expect(formatHourTo12Hour(8)).toBe('8:00 AM');
      expect(formatHourTo12Hour(11)).toBe('11:00 AM');
    });

    it('formats noon hour correctly', () => {
      expect(formatHourTo12Hour(12)).toBe('12:00 PM');
    });

    it('formats afternoon hours correctly', () => {
      expect(formatHourTo12Hour(13)).toBe('1:00 PM');
      expect(formatHourTo12Hour(17)).toBe('5:00 PM');
    });

    it('formats evening hours correctly', () => {
      expect(formatHourTo12Hour(21)).toBe('9:00 PM');
    });

    it('formats midnight hour edge case', () => {
      expect(formatHourTo12Hour(0)).toBe('12:00 AM');
    });
  });

  describe('formatTimeTo12Hour', () => {
    it('formats hour with minutes', () => {
      expect(formatTimeTo12Hour(14, 30)).toBe('2:30 PM');
      expect(formatTimeTo12Hour(9, 0)).toBe('9:00 AM');
    });
  });

  describe('formatTimeSlotRange', () => {
    it('formats time slot range correctly', () => {
      expect(formatTimeSlotRange(7)).toBe('07:00 - 08:00');
      expect(formatTimeSlotRange(14)).toBe('14:00 - 15:00');
    });
  });

  // ============================================
  // Time Zone Conversion Tests
  // ============================================

  describe('localToUtc', () => {
    it('converts local date to UTC', () => {
      const result = localToUtc('2024-01-15', '10:30');
      expect(result).toContain('2024-01-15');
    });
  });

  describe('utcToLocal', () => {
    it('converts UTC to local Lima time', () => {
      const result = utcToLocal('2024-01-15T15:30:00Z');
      expect(result).toHaveProperty('date');
      expect(result).toHaveProperty('time');
    });
  });

  describe('getTodayInLima', () => {
    it('returns a valid date string', () => {
      const today = getTodayInLima();
      expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });
  });

  describe('getCurrentHourInLima', () => {
    it('returns current hour as number', () => {
      const hour = getCurrentHourInLima();
      expect(hour).toBeGreaterThanOrEqual(0);
      expect(hour).toBeLessThanOrEqual(23);
    });
  });

  // ============================================
  // Date Validation Tests
  // ============================================

  describe('isDateNotInPast', () => {
    it('returns true for today', () => {
      const today = getTodayInLima();
      expect(isDateNotInPast(today)).toBe(true);
    });

    it('returns true for future dates', () => {
      const futureDate = addDays(new Date(), 5).toISOString().split('T')[0];
      expect(isDateNotInPast(futureDate)).toBe(true);
    });

    it('returns false for past dates', () => {
      const pastDate = addDays(new Date(), -5).toISOString().split('T')[0];
      expect(isDateNotInPast(pastDate)).toBe(false);
    });
  });

  describe('isToday', () => {
    it('returns true for today date', () => {
      const today = getTodayInLima();
      expect(isToday(today)).toBe(true);
    });

    it('returns false for other dates', () => {
      expect(isToday('2020-01-01')).toBe(false);
    });
  });

  describe('isSlotInPast', () => {
    it('returns false for future dates', () => {
      const futureDate = addDays(new Date(), 1).toISOString().split('T')[0];
      expect(isSlotInPast(futureDate, 10)).toBe(false);
    });

    it('returns true for past hour on today', () => {
      const today = getTodayInLima();
      const currentHour = getCurrentHourInLima();
      if (currentHour > 7) {
        expect(isSlotInPast(today, 7)).toBe(true);
      }
    });
  });

  describe('isValidDate', () => {
    it('returns true for valid date format', () => {
      expect(isValidDate('2024-01-15')).toBe(true);
    });

    it('returns false for invalid format', () => {
      expect(isValidDate('15/01/2024')).toBe(false);
      expect(isValidDate('2024/01/15')).toBe(false);
    });
  });

  describe('isValidHour', () => {
    it('returns true for valid hours', () => {
      expect(isValidHour(7)).toBe(true);
      expect(isValidHour(12)).toBe(true);
      expect(isValidHour(21)).toBe(true);
    });

    it('returns false for invalid hours', () => {
      expect(isValidHour(6)).toBe(false);
      expect(isValidHour(22)).toBe(false);
      expect(isValidHour(0)).toBe(false);
    });

    it('uses custom operating hours', () => {
      expect(isValidHour(6, 6, 22)).toBe(true);
      expect(isValidHour(22, 6, 22)).toBe(false);
    });
  });

  // ============================================
  // Time Slot Calculation Tests
  // ============================================

  describe('getTimeSlots', () => {
    it('returns correct time slots', () => {
      const slots = getTimeSlots();
      expect(slots).toHaveLength(15); // 7 to 21 = 15 slots
      expect(slots[0]).toBe(7);
      expect(slots[slots.length - 1]).toBe(21);
    });

    it('uses custom operating hours', () => {
      const slots = getTimeSlots(8, 20);
      expect(slots).toHaveLength(12);
      expect(slots[0]).toBe(8);
      expect(slots[slots.length - 1]).toBe(19);
    });
  });

  describe('getAvailableSlotsCount', () => {
    it('returns correct count', () => {
      expect(getAvailableSlotsCount()).toBe(15);
      expect(getAvailableSlotsCount(7, 22)).toBe(15);
    });
  });

  describe('getSlotIndex', () => {
    it('returns correct index', () => {
      expect(getSlotIndex(7)).toBe(0);
      expect(getSlotIndex(14)).toBe(7);
      expect(getSlotIndex(21)).toBe(14);
    });

    it('uses custom opening hour', () => {
      expect(getSlotIndex(8, 8)).toBe(0);
      expect(getSlotIndex(14, 8)).toBe(6);
    });
  });

  describe('getHourFromIndex', () => {
    it('returns correct hour', () => {
      expect(getHourFromIndex(0)).toBe(7);
      expect(getHourFromIndex(7)).toBe(14);
      expect(getHourFromIndex(14)).toBe(21);
    });

    it('uses custom opening hour', () => {
      expect(getHourFromIndex(0, 8)).toBe(8);
      expect(getHourFromIndex(6, 8)).toBe(14);
    });
  });

  // ============================================
  // Calendar Navigation Tests
  // ============================================

  describe('getMonthName', () => {
    it('returns month names in Spanish', () => {
      expect(getMonthName(new Date(2024, 0))).toBe('Enero');
      expect(getMonthName(new Date(2024, 11))).toBe('Diciembre');
    });
  });

  describe('getShortMonthName', () => {
    it('returns short month names in Spanish', () => {
      expect(getShortMonthName(new Date(2024, 0))).toBe('Ene');
      expect(getShortMonthName(new Date(2024, 6))).toBe('Jul');
    });
  });

  describe('getDayName', () => {
    it('returns day names in Spanish', () => {
      const sunday = new Date(2024, 0, 7); // January 7, 2024 is Sunday
      expect(getDayName(sunday)).toBe('Domingo');
    });
  });

  describe('formatCalendarHeader', () => {
    it('formats calendar header correctly', () => {
      expect(formatCalendarHeader(new Date(2024, 0))).toBe('Enero de 2024');
    });
  });

  describe('getFirstDayOfMonth', () => {
    it('returns first day of month', () => {
      const first = getFirstDayOfMonth(new Date(2024, 0));
      expect(first.getDate()).toBe(1);
      expect(first.getMonth()).toBe(0);
    });
  });

  describe('getLastDayOfMonth', () => {
    it('returns last day of month', () => {
      const last = getLastDayOfMonth(new Date(2024, 0)); // January
      expect(last.getDate()).toBe(31);
    });

    it('handles leap year', () => {
      const last = getLastDayOfMonth(new Date(2024, 1)); // February
      expect(last.getDate()).toBe(29);
    });

    it('handles non-leap year', () => {
      const last = getLastDayOfMonth(new Date(2023, 1)); // February
      expect(last.getDate()).toBe(28);
    });
  });

  describe('getDaysInMonth', () => {
    it('returns correct day count', () => {
      expect(getDaysInMonth(new Date(2024, 0))).toBe(31);
      expect(getDaysInMonth(new Date(2024, 1))).toBe(29);
      expect(getDaysInMonth(new Date(2023, 1))).toBe(28);
    });
  });

  describe('addMonths', () => {
    it('adds months correctly', () => {
      const date = new Date(2024, 0, 15);
      const result = addMonths(date, 1);
      expect(result.getMonth()).toBe(1);
      expect(result.getDate()).toBe(15);
    });

    it('handles year boundary', () => {
      const date = new Date(2024, 11, 15);
      const result = addMonths(date, 1);
      expect(result.getFullYear()).toBe(2025);
      expect(result.getMonth()).toBe(0);
    });
  });

  describe('addDays', () => {
    it('adds days correctly', () => {
      const result = addDays('2024-01-15', 5);
      expect(result.getDate()).toBe(20);
    });

    it('handles month boundary', () => {
      const result = addDays('2024-01-30', 5);
      expect(result.getMonth()).toBe(1); // February
      expect(result.getDate()).toBe(4);
    });
  });

  describe('getCalendarDays', () => {
    it('returns 42 days for calendar grid', () => {
      const days = getCalendarDays(2024, 0); // January 2024
      expect(days).toHaveLength(42);
    });

    it('includes days from previous and next months', () => {
      const days = getCalendarDays(2024, 0);
      // First day is Sunday (day 0)
      // Days before January 1 should be from December
      expect(days[0].getMonth()).toBe(11); // December
      // Last days should be from February
      expect(days[days.length - 1].getMonth()).toBe(1); // February
    });
  });

  // ============================================
  // Date Comparison Tests
  // ============================================

  describe('compareDates', () => {
    it('returns -1 when date1 < date2', () => {
      expect(compareDates('2024-01-01', '2024-01-15')).toBe(-1);
    });

    it('returns 0 when dates are equal', () => {
      expect(compareDates('2024-01-15', '2024-01-15')).toBe(0);
    });

    it('returns 1 when date1 > date2', () => {
      expect(compareDates('2024-01-15', '2024-01-01')).toBe(1);
    });
  });

  describe('areDatesEqual', () => {
    it('returns true for equal dates', () => {
      expect(areDatesEqual('2024-01-15', '2024-01-15')).toBe(true);
    });

    it('returns false for different dates', () => {
      expect(areDatesEqual('2024-01-15', '2024-01-16')).toBe(false);
    });
  });

  // ============================================
  // Constants Tests
  // ============================================

  describe('constants', () => {
    it('has correct default opening hour', () => {
      expect(DEFAULT_OPENING_HOUR).toBe(7);
    });

    it('has correct default closing hour', () => {
      expect(DEFAULT_CLOSING_HOUR).toBe(22);
    });
  });
});