// Tests for pricing.ts

import {
  calculateHourPrice,
  calculateReservationPrice,
  calculateDeposit,
  formatPriceToPEN,
  formatPriceNumber,
  ReservationDetails
} from '../pricing';
import type { FareRange } from '@/types';

describe('pricing utilities', () => {
  // ============================================
  // Test Data
  // ============================================

  const mockFareRanges: FareRange[] = [
    {
      id: 1,
      start_hour: 7,
      end_hour: 12,
      price: 80,
      court_id: null,
      is_active: true,
      created_at: '2024-01-01T00:00:00Z'
    },
    {
      id: 2,
      start_hour: 12,
      end_hour: 17,
      price: 100,
      court_id: null,
      is_active: true,
      created_at: '2024-01-01T00:00:00Z'
    },
    {
      id: 3,
      start_hour: 17,
      end_hour: 22,
      price: 120,
      court_id: null,
      is_active: true,
      created_at: '2024-01-01T00:00:00Z'
    }
  ];

  const courtSpecificFareRanges: FareRange[] = [
    {
      id: 1,
      start_hour: 7,
      end_hour: 12,
      price: 100,
      court_id: 1,
      is_active: true,
      created_at: '2024-01-01T00:00:00Z'
    },
    {
      id: 2,
      start_hour: 7,
      end_hour: 12,
      price: 80,
      court_id: null,
      is_active: true,
      created_at: '2024-01-01T00:00:00Z'
    }
  ];

  // ============================================
  // calculateHourPrice Tests
  // ============================================

  describe('calculateHourPrice', () => {
    it('returns 0 for empty fare ranges', () => {
      expect(calculateHourPrice(10, 1, [])).toBe(0);
    });

    it('returns 0 for null fare ranges', () => {
      expect(calculateHourPrice(10, 1, null as unknown as FareRange[])).toBe(0);
    });

    it('returns correct price for morning hour', () => {
      expect(calculateHourPrice(8, 1, mockFareRanges)).toBe(80);
    });

    it('returns correct price for afternoon hour', () => {
      expect(calculateHourPrice(14, 1, mockFareRanges)).toBe(100);
    });

    it('returns correct price for evening hour', () => {
      expect(calculateHourPrice(19, 1, mockFareRanges)).toBe(120);
    });

    it('returns 0 for hour outside any range', () => {
      expect(calculateHourPrice(6, 1, mockFareRanges)).toBe(0);
      expect(calculateHourPrice(22, 1, mockFareRanges)).toBe(0);
    });

    it('prefers court-specific fare over global fare', () => {
      expect(calculateHourPrice(8, 1, courtSpecificFareRanges)).toBe(100);
      expect(calculateHourPrice(8, 2, courtSpecificFareRanges)).toBe(80);
    });
  });

  // ============================================
  // calculateReservationPrice Tests
  // ============================================

  describe('calculateReservationPrice', () => {
    it('calculates total for single hour reservation', () => {
      const details: ReservationDetails = {
        startHour: 8,
        endHour: 9,
        courtId: 1
      };

      const result = calculateReservationPrice(details, mockFareRanges);

      expect(result.breakdown).toHaveLength(1);
      expect(result.breakdown[0]).toEqual({
        hour: 8,
        rate: 80,
        subtotal: 80
      });
      expect(result.total).toBe(80);
    });

    it('calculates total for 2-hour reservation with same rate', () => {
      const details: ReservationDetails = {
        startHour: 8,
        endHour: 10,
        courtId: 1
      };

      const result = calculateReservationPrice(details, mockFareRanges);

      expect(result.breakdown).toHaveLength(2);
      expect(result.total).toBe(160);
    });

    it('calculates total for 2-hour reservation with different rates', () => {
      // 11 AM to 1 PM: 11 AM is S/80, 12 PM is S/100
      const details: ReservationDetails = {
        startHour: 11,
        endHour: 13,
        courtId: 1
      };

      const result = calculateReservationPrice(details, mockFareRanges);

      expect(result.breakdown).toHaveLength(2);
      expect(result.breakdown[0]).toEqual({
        hour: 11,
        rate: 80,
        subtotal: 80
      });
      expect(result.breakdown[1]).toEqual({
        hour: 12,
        rate: 100,
        subtotal: 100
      });
      expect(result.total).toBe(180);
    });

    it('calculates total for 3-hour reservation spanning multiple rate periods', () => {
      // 10 AM to 1 PM: S/80 + S/80 + S/100 = S/260
      const details: ReservationDetails = {
        startHour: 10,
        endHour: 13,
        courtId: 1
      };

      const result = calculateReservationPrice(details, mockFareRanges);

      expect(result.breakdown).toHaveLength(3);
      expect(result.total).toBe(260);
    });

    it('handles reservation with no fare ranges', () => {
      const details: ReservationDetails = {
        startHour: 8,
        endHour: 10,
        courtId: 1
      };

      const result = calculateReservationPrice(details, []);

      expect(result.breakdown).toHaveLength(2);
      expect(result.total).toBe(0);
    });

    it('handles court-specific rates', () => {
      const details: ReservationDetails = {
        startHour: 8,
        endHour: 10,
        courtId: 1
      };

      const result = calculateReservationPrice(details, courtSpecificFareRanges);

      // Court 1 has S/100 for morning
      expect(result.total).toBe(200);
    });

    it('uses global rates when court has no specific rate', () => {
      const details: ReservationDetails = {
        startHour: 8,
        endHour: 10,
        courtId: 999 // Non-existent court
      };

      const result = calculateReservationPrice(details, courtSpecificFareRanges);

      // Falls back to global rate of S/80
      expect(result.total).toBe(160);
    });
  });

  // ============================================
  // calculateDeposit Tests
  // ============================================

  describe('calculateDeposit', () => {
    it('calculates 50% deposit by default', () => {
      expect(calculateDeposit(100)).toBe(50);
    });

    it('calculates 100% deposit', () => {
      expect(calculateDeposit(100, 100)).toBe(100);
    });

    it('calculates 25% deposit', () => {
      expect(calculateDeposit(160, 25)).toBe(40);
    });

    it('handles decimal totals', () => {
      expect(calculateDeposit(85.50, 50)).toBe(42.75);
    });

    it('rounds to two decimal places', () => {
      expect(calculateDeposit(100, 33)).toBe(33);
    });

    it('handles zero total', () => {
      expect(calculateDeposit(0)).toBe(0);
    });
  });

  // ============================================
  // formatPriceToPEN Tests
  // ============================================

  describe('formatPriceToPEN', () => {
    it('formats integer price correctly', () => {
      expect(formatPriceToPEN(80)).toBe('S/ 80.00');
    });

    it('formats decimal price correctly', () => {
      expect(formatPriceToPEN(80.50)).toBe('S/ 80.50');
    });

    it('formats price with three decimals correctly', () => {
      expect(formatPriceToPEN(80.999)).toBe('S/ 81.00');
    });

    it('formats zero price', () => {
      expect(formatPriceToPEN(0)).toBe('S/ 0.00');
    });

    it('formats large price with thousands separator', () => {
      expect(formatPriceToPEN(1000)).toContain('1,000');
      expect(formatPriceToPEN(10000)).toContain('10,000');
    });
  });

  // ============================================
  // formatPriceNumber Tests
  // ============================================

  describe('formatPriceNumber', () => {
    it('formats integer price correctly', () => {
      expect(formatPriceNumber(80)).toBe('80.00');
    });

    it('formats decimal price correctly', () => {
      expect(formatPriceNumber(80.50)).toBe('80.50');
    });

    it('formats zero price', () => {
      expect(formatPriceNumber(0)).toBe('0.00');
    });

    it('formats large price with thousands separator', () => {
      expect(formatPriceNumber(1000)).toContain('1,000');
    });
  });

  // ============================================
  // Integration Tests
  // ============================================

  describe('integration scenarios', () => {
    it('calculates and formats complete reservation', () => {
      // 2-hour reservation from 10 AM to 12 PM
      // 10 AM: S/80, 11 AM: S/80, 12 PM: S/100
      const details: ReservationDetails = {
        startHour: 10,
        endHour: 13,
        courtId: 1
      };

      const price = calculateReservationPrice(details, mockFareRanges);
      const deposit = calculateDeposit(price.total);

      expect(price.total).toBe(260);
      expect(deposit).toBe(130);
      expect(formatPriceToPEN(price.total)).toBe('S/ 260.00');
      expect(formatPriceToPEN(deposit)).toBe('S/ 130.00');
    });

    it('calculates 1-hour reservation at S/80: total = S/80', () => {
      const details: ReservationDetails = {
        startHour: 8,
        endHour: 9,
        courtId: 1
      };

      const result = calculateReservationPrice(details, mockFareRanges);

      expect(result.total).toBe(80);
      expect(formatPriceToPEN(result.total)).toBe('S/ 80.00');
    });

    it('calculates 2-hour reservation with S/80 + S/100: total = S/180', () => {
      const details: ReservationDetails = {
        startHour: 11,
        endHour: 13,
        courtId: 1
      };

      const result = calculateReservationPrice(details, mockFareRanges);

      expect(result.total).toBe(180);
      expect(formatPriceToPEN(result.total)).toBe('S/ 180.00');
    });

    it('calculates 50% deposit of S/160: S/80', () => {
      const deposit = calculateDeposit(160, 50);

      expect(deposit).toBe(80);
      expect(formatPriceToPEN(deposit)).toBe('S/ 80.00');
    });
  });
});