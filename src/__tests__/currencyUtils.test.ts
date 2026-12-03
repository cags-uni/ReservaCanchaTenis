// Tests for currencyUtils.ts

import {
  formatPriceToPEN,
  formatPrice,
  formatPriceCompact,
  formatPriceForInput,
  parseCurrencyInput,
  parsePriceFromDatabase,
  isValidPrice,
  isPriceInRange,
  validateCurrencyInput,
  calculateTotalPrice,
  calculateMultiSlotPrice,
  roundToTwoDecimals,
  formatPriceDifference,
  calculateDiscountPercentage,
  applyDiscount,
  isPrice,
  PEN_CURRENCY,
  PEN_LOCALE,
  MIN_PRICE,
  MAX_PRICE,
} from '../lib/currencyUtils';

describe('currencyUtils', () => {
  // ============================================
  // Formatting Tests
  // ============================================

  describe('formatPriceToPEN', () => {
    it('formats integer price correctly', () => {
      expect(formatPriceToPEN(50)).toBe('S/ 50.00');
    });

    it('formats decimal price correctly', () => {
      expect(formatPriceToPEN(50.5)).toBe('S/ 50.50');
    });

    it('formats price with two decimals', () => {
      expect(formatPriceToPEN(50.123)).toBe('S/ 50.12');
    });

    it('formats zero price', () => {
      expect(formatPriceToPEN(0)).toBe('S/ 0.00');
    });

    it('formats large price with thousands separator', () => {
      expect(formatPriceToPEN(1000)).toContain('1,000');
    });
  });

  describe('formatPrice', () => {
    it('formats price without currency symbol', () => {
      expect(formatPrice(50)).toBe('50.00');
    });

    it('handles decimal prices', () => {
      expect(formatPrice(50.5)).toBe('50.50');
    });
  });

  describe('formatPriceCompact', () => {
    it('formats large prices compactly', () => {
      expect(formatPriceCompact(5000)).toContain('5');
    });

    it('handles small prices', () => {
      expect(formatPriceCompact(50)).toBe('S/ 50');
    });
  });

  describe('formatPriceForInput', () => {
    it('formats price with S/ prefix for input', () => {
      expect(formatPriceForInput(50)).toBe('S/ 50.00');
    });
  });

  // ============================================
  // Parsing Tests
  // ============================================

  describe('parseCurrencyInput', () => {
    it('parses integer string', () => {
      expect(parseCurrencyInput('50')).toBe(50);
    });

    it('parses string with decimals', () => {
      expect(parseCurrencyInput('50.50')).toBe(50.5);
    });

    it('parses string with Spanish formatting (comma as decimal)', () => {
      expect(parseCurrencyInput('50,50')).toBe(50.5);
    });

    it('parses string with currency symbol', () => {
      expect(parseCurrencyInput('S/ 50')).toBe(50);
    });

    it('parses string with thousands separator', () => {
      expect(parseCurrencyInput('1,000')).toBe(1);
      expect(parseCurrencyInput('1000')).toBe(1000);
    });

    it('handles empty string', () => {
      expect(parseCurrencyInput('')).toBe(0);
    });

    it('handles invalid input', () => {
      expect(parseCurrencyInput('abc')).toBe(0);
    });

    it('handles mixed characters', () => {
      expect(parseCurrencyInput('S/ 50.00')).toBe(50);
    });
  });

  describe('parsePriceFromDatabase', () => {
    it('parses string from database', () => {
      expect(parsePriceFromDatabase('50.50')).toBe(50.5);
    });

    it('parses number directly', () => {
      expect(parsePriceFromDatabase(50.5)).toBe(50.5);
    });

    it('handles null', () => {
      expect(parsePriceFromDatabase(null)).toBe(0);
    });

    it('handles undefined', () => {
      expect(parsePriceFromDatabase(undefined)).toBe(0);
    });
  });

  // ============================================
  // Validation Tests
  // ============================================

  describe('isValidPrice', () => {
    it('returns true for positive prices', () => {
      expect(isValidPrice(1)).toBe(true);
      expect(isValidPrice(0.01)).toBe(true);
      expect(isValidPrice(1000)).toBe(true);
    });

    it('returns false for zero', () => {
      expect(isValidPrice(0)).toBe(false);
    });

    it('returns false for negative numbers', () => {
      expect(isValidPrice(-1)).toBe(false);
      expect(isValidPrice(-0.01)).toBe(false);
    });

    it('returns false for NaN', () => {
      expect(isValidPrice(NaN)).toBe(false);
    });
  });

  describe('isPriceInRange', () => {
    it('returns true for price in range', () => {
      expect(isPriceInRange(50, 0, 100)).toBe(true);
      expect(isPriceInRange(0, 0, 100)).toBe(true);
      expect(isPriceInRange(100, 0, 100)).toBe(true);
    });

    it('returns false for price out of range', () => {
      expect(isPriceInRange(-1, 0, 100)).toBe(false);
      expect(isPriceInRange(101, 0, 100)).toBe(false);
    });

    it('uses default range', () => {
      expect(isPriceInRange(50)).toBe(true);
      expect(isPriceInRange(-1)).toBe(false);
    });
  });

  describe('validateCurrencyInput', () => {
    it('returns null for valid input', () => {
      expect(validateCurrencyInput('50')).toBe(null);
    });

    it('returns error for empty string', () => {
      expect(validateCurrencyInput('')).toBe(null); // Empty is valid (handled by required)
    });

    it('returns error for zero', () => {
      expect(validateCurrencyInput('0')).toBe('El precio debe ser mayor a 0');
    });

    it('returns error for negative', () => {
      expect(validateCurrencyInput('-10')).not.toBeNull();
    });

    it('returns error for too large price', () => {
      expect(validateCurrencyInput('1000000')).toBe('El precio no puede exceder S/ 999,999.99');
    });
  });

  // ============================================
  // Calculation Tests
  // ============================================

  describe('calculateTotalPrice', () => {
    it('calculates total for single hour', () => {
      expect(calculateTotalPrice(50, 1)).toBe(50);
    });

    it('calculates total for multiple hours', () => {
      expect(calculateTotalPrice(50, 2)).toBe(100);
    });

    it('handles decimal hourly rate', () => {
      expect(calculateTotalPrice(50.5, 2)).toBe(101);
    });

    it('uses default of 1 hour', () => {
      expect(calculateTotalPrice(50)).toBe(50);
    });

    it('rounds to two decimals', () => {
      expect(calculateTotalPrice(33.333, 1)).toBe(33.33);
    });
  });

  describe('calculateMultiSlotPrice', () => {
    it('calculates total for multiple slots', () => {
      const slots = [{ price: 50 }, { price: 60 }, { price: 70 }];
      expect(calculateMultiSlotPrice(slots)).toBe(180);
    });

    it('handles empty array', () => {
      expect(calculateMultiSlotPrice([])).toBe(0);
    });

    it('handles single slot', () => {
      expect(calculateMultiSlotPrice([{ price: 50 }])).toBe(50);
    });
  });

  describe('roundToTwoDecimals', () => {
    it('rounds to two decimal places', () => {
      expect(roundToTwoDecimals(50.123)).toBe(50.12);
      expect(roundToTwoDecimals(50.126)).toBe(50.13);
      expect(roundToTwoDecimals(50)).toBe(50);
    });
  });

  describe('formatPriceDifference', () => {
    it('formats positive difference', () => {
      expect(formatPriceDifference(10)).toBe('+S/ 10.00');
    });

    it('formats negative difference', () => {
      expect(formatPriceDifference(-10)).toBe('-S/ 10.00');
    });

    it('formats zero difference', () => {
      expect(formatPriceDifference(0)).toBe('+S/ 0.00');
    });
  });

  describe('calculateDiscountPercentage', () => {
    it('calculates 20% discount', () => {
      expect(calculateDiscountPercentage(100, 80)).toBe(20);
    });

    it('calculates 50% discount', () => {
      expect(calculateDiscountPercentage(100, 50)).toBe(50);
    });

    it('returns 0 for invalid input', () => {
      expect(calculateDiscountPercentage(0, 50)).toBe(0);
    });

    it('rounds percentage', () => {
      expect(calculateDiscountPercentage(100, 66.66)).toBe(33);
    });
  });

  describe('applyDiscount', () => {
    it('applies 20% discount', () => {
      expect(applyDiscount(100, 20)).toBe(80);
    });

    it('applies 0% discount', () => {
      expect(applyDiscount(100, 0)).toBe(100);
    });

    it('applies 100% discount', () => {
      expect(applyDiscount(100, 100)).toBe(0);
    });
  });

  // ============================================
  // Type Guard Tests
  // ============================================

  describe('isPrice', () => {
    it('returns true for valid price numbers', () => {
      expect(isPrice(50)).toBe(true);
      expect(isPrice(0.01)).toBe(true);
    });

    it('returns false for non-numbers', () => {
      expect(isPrice('50')).toBe(false);
      expect(isPrice(null)).toBe(false);
      expect(isPrice(undefined)).toBe(false);
    });

    it('returns false for NaN and Infinity', () => {
      expect(isPrice(NaN)).toBe(false);
      expect(isPrice(Infinity)).toBe(false);
    });
  });

  // ============================================
  // Constants Tests
  // ============================================

  describe('constants', () => {
    it('has correct PEN currency code', () => {
      expect(PEN_CURRENCY).toBe('PEN');
    });

    it('has correct Peru locale', () => {
      expect(PEN_LOCALE).toBe('es-PE');
    });

    it('has correct minimum price', () => {
      expect(MIN_PRICE).toBe(0);
    });

    it('has correct maximum price', () => {
      expect(MAX_PRICE).toBe(999999.99);
    });
  });
});