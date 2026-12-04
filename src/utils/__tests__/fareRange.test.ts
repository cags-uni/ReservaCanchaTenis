// Tests for fareRange.ts

import {
  findFareRange,
  getPriceForHour,
  getPricesForHourRange,
  calculateReservationPrice,
  doFareRangesOverlap,
  findOverlappingFareRanges,
  toFareRangeLookup,
  toFareRangeLookupArray,
  validateFareRangeInput,
  hasOverlappingFareRanges,
  DEFAULT_PRICE,
  MIN_HOUR,
  MAX_HOUR,
} from '../../lib/fareRange';

describe('fareRange', () => {
  // ============================================
  // Test Data
  // ============================================

  const mockFareRanges = [
    { id: 1, court_id: null, start_hour: 7, end_hour: 16, price_per_hour: 60, is_active: true },      // Morning: 7-16, S/60
    { id: 2, court_id: null, start_hour: 16, end_hour: 21, price_per_hour: 80, is_active: true },     // Afternoon: 16-21, S/80
    { id: 3, court_id: 1, start_hour: 17, end_hour: 21, price_per_hour: 100, is_active: true },       // Cancha 1 prime: 17-21, S/100
    { id: 4, court_id: 2, start_hour: 15, end_hour: 22, price_per_hour: 90, is_active: true },       // Cancha 2 extended: 15-22, S/90
    { id: 5, court_id: null, start_hour: 21, end_hour: 23, price_per_hour: 70, is_active: true },     // Late: 21-23, S/70
    { id: 6, court_id: null, start_hour: 0, end_hour: 7, price_per_hour: 50, is_active: false },      // Night (inactive): 0-7, S/50
  ];

  const emptyFareRanges: typeof mockFareRanges = [];

  // ============================================
  // findFareRange Tests
  // ============================================

  describe('findFareRange', () => {
    it('returns matching court-specific fare range for court 1', () => {
      const result = findFareRange(18, 1, mockFareRanges);
      expect(result).not.toBeNull();
      expect(result?.id).toBe(3); // Court 1 prime time
      expect(result?.price_per_hour).toBe(100);
    });

    it('returns matching court-specific fare range for court 2', () => {
      const result = findFareRange(18, 2, mockFareRanges);
      expect(result).not.toBeNull();
      expect(result?.id).toBe(4); // Court 2 extended
      expect(result?.price_per_hour).toBe(90);
    });

    it('falls back to default range when no court-specific match', () => {
      const result = findFareRange(10, 1, mockFareRanges);
      expect(result).not.toBeNull();
      expect(result?.id).toBe(1); // Default morning range
      expect(result?.court_id).toBeNull();
    });

    it('returns default range when no court-specific range exists for that time', () => {
      const result = findFareRange(10, 2, mockFareRanges);
      expect(result).not.toBeNull();
      expect(result?.id).toBe(1); // Default morning range
      expect(result?.court_id).toBeNull();
    });

    it('returns null for hour outside any range', () => {
      const result = findFareRange(2, 1, mockFareRanges); // 2 AM - all inactive/outside
      expect(result).toBeNull();
    });

    it('returns null for invalid hour (negative)', () => {
      const result = findFareRange(-1, 1, mockFareRanges);
      expect(result).toBeNull();
    });

    it('returns null for invalid hour (greater than 23)', () => {
      const result = findFareRange(24, 1, mockFareRanges);
      expect(result).toBeNull();
    });

    it('returns null for non-integer hour', () => {
      const result = findFareRange(10.5, 1, mockFareRanges);
      expect(result).toBeNull();
    });

    it('returns null for empty fare ranges array', () => {
      const result = findFareRange(10, 1, emptyFareRanges);
      expect(result).toBeNull();
    });

    it('ignores inactive fare ranges', () => {
      const result = findFareRange(3, 1, mockFareRanges); // 3 AM - only inactive night range
      expect(result).toBeNull();
    });

    it('handles range boundaries correctly (inclusive start, exclusive end)', () => {
      // Hour 16 should match afternoon range (16-21)
      const result1 = findFareRange(16, 1, mockFareRanges);
      expect(result1).not.toBeNull();
      expect(result1?.id).toBe(2); // Afternoon range

      // Hour 15 should match morning range (7-16) - not afternoon
      const result2 = findFareRange(15, 1, mockFareRanges);
      expect(result2).not.toBeNull();
      expect(result2?.id).toBe(1); // Morning range
    });

    it('uses correct priority: court-specific over default', () => {
      const result = findFareRange(18, 1, mockFareRanges);
      expect(result?.id).toBe(3); // Court 1 specific, not default S/80
    });

    it('works with null courtId for default-only search', () => {
      const result = findFareRange(10, null, mockFareRanges);
      expect(result).not.toBeNull();
      expect(result?.court_id).toBeNull();
    });
  });

  // ============================================
  // getPriceForHour Tests
  // ============================================

  describe('getPriceForHour', () => {
    it('returns court-specific price for matching court', () => {
      expect(getPriceForHour(18, 1, mockFareRanges)).toBe(100);
    });

    it('returns court 2 specific price', () => {
      expect(getPriceForHour(18, 2, mockFareRanges)).toBe(90);
    });

    it('returns default price when no match found', () => {
      expect(getPriceForHour(2, 1, mockFareRanges)).toBe(DEFAULT_PRICE);
    });

    it('returns custom default price when specified', () => {
      expect(getPriceForHour(2, 1, mockFareRanges, 100)).toBe(100);
    });

    it('returns custom default price with empty array', () => {
      expect(getPriceForHour(10, 1, emptyFareRanges, 100)).toBe(100);
    });

    it('returns default price S/80.00 when no default specified', () => {
      expect(DEFAULT_PRICE).toBe(80);
    });

    it('returns 80 for afternoon default rate', () => {
      expect(getPriceForHour(17, null, mockFareRanges)).toBe(80); // All-courts afternoon rate (Court 1 has its own 17-21 rate)
    });

    it('returns 60 for morning rate', () => {
      expect(getPriceForHour(10, 1, mockFareRanges)).toBe(60);
    });

    it('returns 70 for late night rate', () => {
      expect(getPriceForHour(22, 1, mockFareRanges)).toBe(70);
    });

    it('handles empty undefined fare ranges', () => {
      expect(getPriceForHour(10, 1, undefined as any)).toBe(DEFAULT_PRICE);
    });

    it('handles null fare ranges', () => {
      expect(getPriceForHour(10, 1, null as any)).toBe(DEFAULT_PRICE);
    });
  });

  // ============================================
  // getPricesForHourRange Tests
  // ============================================

  describe('getPricesForHourRange', () => {
    it('returns prices for each hour in range', () => {
      const result = getPricesForHourRange(9, 12, 1, mockFareRanges);
      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({ hour: 9, price: 60 });
      expect(result[1]).toEqual({ hour: 10, price: 60 });
      expect(result[2]).toEqual({ hour: 11, price: 60 });
    });

    it('handles range spanning multiple fare ranges', () => {
      // 15:30 to 17:30 spans morning (ends at 16) and afternoon (starts at 16)
      const result = getPricesForHourRange(15, 18, null, mockFareRanges); // all-courts rates
      expect(result).toHaveLength(3);
      expect(result[0]).toEqual({ hour: 15, price: 60 }); // Morning rate
      expect(result[1]).toEqual({ hour: 16, price: 80 }); // Default afternoon rate
      expect(result[2]).toEqual({ hour: 17, price: 80 }); // Default afternoon rate
    });

    it('uses court-specific pricing when available', () => {
      // 18:00-20:00 on Court 1 should use court-specific rate
      const result = getPricesForHourRange(18, 20, 1, mockFareRanges);
      expect(result).toHaveLength(2);
      expect(result[0].price).toBe(100); // Court 1 prime time
      expect(result[1].price).toBe(100);
    });

    it('returns empty array for single hour range with no hours', () => {
      const result = getPricesForHourRange(10, 10, 1, mockFareRanges);
      expect(result).toHaveLength(0);
    });

    it('handles invalid hour range gracefully', () => {
      const result = getPricesForHourRange(12, 10, 1, mockFareRanges);
      expect(result).toHaveLength(0);
    });
  });

  // ============================================
  // calculateReservationPrice Tests
  // ============================================

  describe('calculateReservationPrice', () => {
    it('calculates total for single hour', () => {
      expect(calculateReservationPrice(10, 11, 1, mockFareRanges)).toBe(60);
    });

    it('calculates total for multiple hours same rate', () => {
      expect(calculateReservationPrice(9, 12, 1, mockFareRanges)).toBe(180); // 3 hours * 60
    });

    it('calculates total for hours with different rates', () => {
      // 15-18 spans 15-16 (S/60) and 16-18 (S/80)
      const total = calculateReservationPrice(15, 18, null, mockFareRanges); // all-courts rates
      expect(total).toBe(220); // 1*60 + 2*80
    });

    it('calculates with court-specific pricing', () => {
      // 18-20 on Court 1 should use S/100 rate
      expect(calculateReservationPrice(18, 20, 1, mockFareRanges)).toBe(200); // 2*100
    });

    it('uses default price for out-of-range hours', () => {
      expect(calculateReservationPrice(2, 4, 1, mockFareRanges)).toBe(160); // 2 * DEFAULT_PRICE (80)
    });

    it('rounds to 2 decimal places', () => {
      // This tests the rounding behavior
      const result = calculateReservationPrice(10, 14, 1, mockFareRanges);
      expect(result).toBe(240); // 4 * 60
      expect(result % 1).toBe(0);
    });
  });

  // ============================================
  // doFareRangesOverlap Tests
  // ============================================

  describe('doFareRangesOverlap', () => {
    it('returns true for overlapping ranges', () => {
      const range1 = { id: 1, court_id: null, start_hour: 7, end_hour: 16, price_per_hour: 60, is_active: true };
      const range2 = { id: 2, court_id: null, start_hour: 14, end_hour: 20, price_per_hour: 80, is_active: true };
      expect(doFareRangesOverlap(range1, range2)).toBe(true);
    });

    it('returns false for non-overlapping ranges', () => {
      const range1 = { id: 1, court_id: null, start_hour: 7, end_hour: 12, price_per_hour: 60, is_active: true };
      const range2 = { id: 2, court_id: null, start_hour: 12, end_hour: 16, price_per_hour: 80, is_active: true };
      expect(doFareRangesOverlap(range1, range2)).toBe(false); // 12 is end of range1, start of range2
    });

    it('returns true for same time range', () => {
      const range1 = { id: 1, court_id: null, start_hour: 7, end_hour: 12, price_per_hour: 60, is_active: true };
      const range2 = { id: 2, court_id: null, start_hour: 7, end_hour: 12, price_per_hour: 80, is_active: true };
      expect(doFareRangesOverlap(range1, range2)).toBe(true);
    });

    it('returns false for ranges on different courts (sameCourtOnly=true)', () => {
      const range1 = { id: 1, court_id: 1, start_hour: 7, end_hour: 12, price_per_hour: 60, is_active: true };
      const range2 = { id: 2, court_id: 2, start_hour: 7, end_hour: 12, price_per_hour: 80, is_active: true };
      expect(doFareRangesOverlap(range1, range2)).toBe(false);
    });

    it('returns true for ranges on different courts (sameCourtOnly=false)', () => {
      const range1 = { id: 1, court_id: 1, start_hour: 7, end_hour: 12, price_per_hour: 60, is_active: true };
      const range2 = { id: 2, court_id: 2, start_hour: 7, end_hour: 12, price_per_hour: 80, is_active: true };
      expect(doFareRangesOverlap(range1, range2, false)).toBe(true);
    });

    it('returns false for adjacent ranges (half-open interval)', () => {
      const range1 = { id: 1, court_id: null, start_hour: 7, end_hour: 12, price_per_hour: 60, is_active: true };
      const range2 = { id: 2, court_id: null, start_hour: 12, end_hour: 16, price_per_hour: 80, is_active: true };
      expect(doFareRangesOverlap(range1, range2)).toBe(false);
    });

    it('handles null court_id as default', () => {
      const range1 = { id: 1, court_id: null, start_hour: 7, end_hour: 12, price_per_hour: 60, is_active: true };
      const range2 = { id: 2, court_id: 1, start_hour: 10, end_hour: 14, price_per_hour: 80, is_active: true };
      // With sameCourtOnly=false, these should overlap in time
      expect(doFareRangesOverlap(range1, range2, false)).toBe(true);
    });
  });

  // ============================================
  // findOverlappingFareRanges Tests
  // ============================================

  describe('findOverlappingFareRanges', () => {
    it('returns empty array when no overlap', () => {
      const newRange = { id: 10, court_id: 3, start_hour: 12, end_hour: 15, price_per_hour: 70, is_active: true }; // court with no ranges
      const result = findOverlappingFareRanges(newRange, mockFareRanges);
      expect(result).toHaveLength(0);
    });

    it('returns overlapping ranges', () => {
      const newRange = { id: 10, court_id: null, start_hour: 10, end_hour: 18, price_per_hour: 75, is_active: true };
      const result = findOverlappingFareRanges(newRange, mockFareRanges);
      expect(result.length).toBeGreaterThan(0);
      // Should overlap with morning (7-16) and afternoon (16-21)
      const ids = result.map(r => r.id);
      expect(ids).toContain(1);
      expect(ids).toContain(2);
    });

    it('returns empty for new range outside all existing', () => {
      const newRange = { id: 10, court_id: null, start_hour: 23, end_hour: 24, price_per_hour: 70, is_active: true };
      const result = findOverlappingFareRanges(newRange, mockFareRanges);
      expect(result).toHaveLength(0);
    });
  });

  // ============================================
  // toFareRangeLookup Tests
  // ============================================

  describe('toFareRangeLookup', () => {
    it('converts database fare range to lookup format', () => {
      const dbFormat = {
        id: 1,
        start_hour: 7,
        end_hour: 16,
        price: 60,
        court_id: null,
        is_active: true
      };
      const result = toFareRangeLookup(dbFormat);
      expect(result.id).toBe(1);
      expect(result.start_hour).toBe(7);
      expect(result.end_hour).toBe(16);
      expect(result.price_per_hour).toBe(60);
      expect(result.court_id).toBeNull();
      expect(result.is_active).toBe(true);
    });

    it('defaults is_active to true if not provided', () => {
      const dbFormat = {
        id: 1,
        start_hour: 7,
        end_hour: 16,
        price: 60,
        court_id: null
        // is_active not provided
      };
      const result = toFareRangeLookup(dbFormat);
      expect(result.is_active).toBe(true);
    });

    it('handles court_id correctly', () => {
      const dbFormat = {
        id: 1,
        start_hour: 7,
        end_hour: 16,
        price: 60,
        court_id: 1,
        is_active: true
      };
      const result = toFareRangeLookup(dbFormat);
      expect(result.court_id).toBe(1);
      expect(result.price_per_hour).toBe(60);
    });
  });

  // ============================================
  // toFareRangeLookupArray Tests
  // ============================================

  describe('toFareRangeLookupArray', () => {
    it('converts array of database fare ranges', () => {
      const dbFormats = [
        { id: 1, start_hour: 7, end_hour: 16, price: 60, court_id: null, is_active: true },
        { id: 2, start_hour: 16, end_hour: 21, price: 80, court_id: null, is_active: true },
      ];
      const result = toFareRangeLookupArray(dbFormats);
      expect(result).toHaveLength(2);
      expect(result[0].id).toBe(1);
      expect(result[1].id).toBe(2);
    });

    it('returns empty array for empty input', () => {
      const result = toFareRangeLookupArray([]);
      expect(result).toHaveLength(0);
    });
  });

  // ============================================
  // validateFareRangeInput Tests
  // ============================================

  describe('validateFareRangeInput', () => {
    it('returns null for valid input', () => {
      const validInput = { start_hour: 7, end_hour: 16, price: 60 };
      expect(validateFareRangeInput(validInput)).toBeNull();
    });

    it('returns error for invalid start hour (negative)', () => {
      const invalidInput = { start_hour: -1, end_hour: 16, price: 60 };
      expect(validateFareRangeInput(invalidInput)).not.toBeNull();
    });

    it('returns error for invalid start hour (> 23)', () => {
      const invalidInput = { start_hour: 24, end_hour: 16, price: 60 };
      expect(validateFareRangeInput(invalidInput)).not.toBeNull();
    });

    it('returns error for invalid end hour', () => {
      const invalidInput = { start_hour: 7, end_hour: 25, price: 60 };
      expect(validateFareRangeInput(invalidInput)).not.toBeNull();
    });

    it('returns error for start >= end', () => {
      const invalidInput = { start_hour: 16, end_hour: 16, price: 60 };
      expect(validateFareRangeInput(invalidInput)).not.toBeNull();
    });

    it('returns error for start > end', () => {
      const invalidInput = { start_hour: 18, end_hour: 16, price: 60 };
      expect(validateFareRangeInput(invalidInput)).not.toBeNull();
    });

    it('returns error for zero price', () => {
      const invalidInput = { start_hour: 7, end_hour: 16, price: 0 };
      expect(validateFareRangeInput(invalidInput)).not.toBeNull();
    });

    it('returns error for negative price', () => {
      const invalidInput = { start_hour: 7, end_hour: 16, price: -10 };
      expect(validateFareRangeInput(invalidInput)).not.toBeNull();
    });

    it('returns error for price too high', () => {
      const invalidInput = { start_hour: 7, end_hour: 16, price: 1000000 };
      expect(validateFareRangeInput(invalidInput)).not.toBeNull();
    });

    it('accepts decimal prices', () => {
      const validInput = { start_hour: 7, end_hour: 16, price: 60.50 };
      expect(validateFareRangeInput(validInput)).toBeNull();
    });
  });

  // ============================================
  // hasOverlappingFareRanges Tests
  // ============================================

  describe('hasOverlappingFareRanges', () => {
    it('returns false when no overlaps', () => {
      const ranges = [
        { id: 1, court_id: null, start_hour: 7, end_hour: 12, price_per_hour: 60, is_active: true },
        { id: 2, court_id: null, start_hour: 12, end_hour: 16, price_per_hour: 80, is_active: true },
      ];
      expect(hasOverlappingFareRanges(null, ranges)).toBe(false);
    });

    it('returns true when overlaps exist', () => {
      const ranges = [
        { id: 1, court_id: null, start_hour: 7, end_hour: 16, price_per_hour: 60, is_active: true },
        { id: 2, court_id: null, start_hour: 14, end_hour: 20, price_per_hour: 80, is_active: true },
      ];
      expect(hasOverlappingFareRanges(null, ranges)).toBe(true);
    });

    it('returns false for empty array', () => {
      expect(hasOverlappingFareRanges(null, [])).toBe(false);
    });

    it('checks only relevant court when courtId specified', () => {
      const ranges = [
        { id: 1, court_id: 1, start_hour: 7, end_hour: 16, price_per_hour: 60, is_active: true },
        { id: 2, court_id: 1, start_hour: 14, end_hour: 20, price_per_hour: 80, is_active: true }, // Overlaps with 1
        { id: 3, court_id: 2, start_hour: 7, end_hour: 23, price_per_hour: 90, is_active: true },
      ];
      // Court 1 has overlap
      expect(hasOverlappingFareRanges(1, ranges)).toBe(true);
      // Court 2 has no overlap with itself
      expect(hasOverlappingFareRanges(2, ranges)).toBe(false);
    });

    it('ignores inactive ranges', () => {
      const ranges = [
        { id: 1, court_id: null, start_hour: 7, end_hour: 16, price_per_hour: 60, is_active: true },
        { id: 2, court_id: null, start_hour: 14, end_hour: 20, price_per_hour: 80, is_active: false }, // Inactive
      ];
      expect(hasOverlappingFareRanges(null, ranges)).toBe(false);
    });
  });

  // ============================================
  // Constants Tests
  // ============================================

  describe('constants', () => {
    it('has correct default price', () => {
      expect(DEFAULT_PRICE).toBe(80);
    });

    it('has correct minimum hour', () => {
      expect(MIN_HOUR).toBe(0);
    });

    it('has correct maximum hour', () => {
      expect(MAX_HOUR).toBe(23);
    });
  });

  // ============================================
  // Edge Cases
  // ============================================

  describe('edge cases', () => {
    it('handles midnight boundary correctly', () => {
      // Hour 0 should match night range if active
      const nightOnly = [
        { id: 1, court_id: null, start_hour: 0, end_hour: 7, price_per_hour: 50, is_active: true },
      ];
      expect(getPriceForHour(0, 1, nightOnly)).toBe(50);
      expect(getPriceForHour(6, 1, nightOnly)).toBe(50);
      expect(getPriceForHour(7, 1, nightOnly)).toBe(DEFAULT_PRICE); // Out of range
    });

    it('handles single hour ranges', () => {
      const singleHour = [
        { id: 1, court_id: null, start_hour: 10, end_hour: 11, price_per_hour: 100, is_active: true },
      ];
      expect(getPriceForHour(10, 1, singleHour)).toBe(100);
      expect(getPriceForHour(11, 1, singleHour)).toBe(DEFAULT_PRICE);
    });

    it('handles 24-hour range', () => {
      const fullDay = [
        { id: 1, court_id: null, start_hour: 0, end_hour: 24, price_per_hour: 75, is_active: true },
      ];
      expect(getPriceForHour(0, 1, fullDay)).toBe(75);
      expect(getPriceForHour(23, 1, fullDay)).toBe(75);
    });

    it('handles very small price', () => {
      const microPrice = [
        { id: 1, court_id: null, start_hour: 7, end_hour: 21, price_per_hour: 0.01, is_active: true },
      ];
      expect(getPriceForHour(10, 1, microPrice)).toBe(0.01);
    });
  });
});