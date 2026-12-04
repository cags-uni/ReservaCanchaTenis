import { describe, it, expect } from 'vitest';
import {
  COUNTRIES,
  DEFAULT_COUNTRY_ISO,
  buildInternationalPhone,
  maxLocalDigits,
  normalizeLocalNumber,
  splitInternationalPhone,
  validateLocalNumber,
} from '@/lib/phone';

describe('phone helpers', () => {
  it('defaults to Peru and lists it first', () => {
    expect(DEFAULT_COUNTRY_ISO).toBe('PE');
    expect(COUNTRIES[0]).toMatchObject({ iso: 'PE', dial: '51' });
  });

  it('has unique ISO codes', () => {
    const isos = COUNTRIES.map((c) => c.iso);
    expect(new Set(isos).size).toBe(isos.length);
  });

  describe('validateLocalNumber', () => {
    it('accepts a Peruvian mobile number', () => {
      expect(validateLocalNumber('PE', '987654321')).toBeNull();
      expect(validateLocalNumber('PE', '987 654 321')).toBeNull();
    });

    it('rejects Peruvian numbers that are short or do not start with 9', () => {
      expect(validateLocalNumber('PE', '98765432')).not.toBeNull();
      expect(validateLocalNumber('PE', '187654321')).not.toBeNull();
    });

    it('asks for a number when empty', () => {
      expect(validateLocalNumber('PE', '')).toMatch(/WhatsApp/);
      expect(validateLocalNumber('CO', '   ')).toMatch(/WhatsApp/);
    });

    it('accepts 6-14 digits for other countries', () => {
      expect(validateLocalNumber('CO', '3001234567')).toBeNull();
      expect(validateLocalNumber('US', '12345')).not.toBeNull();
      expect(validateLocalNumber('US', '1'.repeat(15))).not.toBeNull();
    });
  });

  describe('normalizeLocalNumber', () => {
    it('keeps digits only', () => {
      expect(normalizeLocalNumber('PE', '987-654 321')).toBe('987654321');
    });

    it('drops the trunk zero outside Peru', () => {
      expect(normalizeLocalNumber('AR', '011 5555 1234')).toBe('1155551234');
    });
  });

  describe('buildInternationalPhone', () => {
    it('prefixes the dialing code', () => {
      expect(buildInternationalPhone('PE', '987654321')).toBe('+51987654321');
      expect(buildInternationalPhone('CO', '300 123 4567')).toBe('+573001234567');
      expect(buildInternationalPhone('BO', '71234567')).toBe('+59171234567');
    });

    it('fits in the customer_phone column (varchar 20)', () => {
      expect(buildInternationalPhone('BO', '1'.repeat(14)).length).toBeLessThanOrEqual(20);
    });
  });

  describe('splitInternationalPhone', () => {
    it('round-trips what buildInternationalPhone produces', () => {
      for (const [iso, number] of [
        ['PE', '987654321'],
        ['CO', '3001234567'],
        ['BO', '71234567'],
        ['US', '2125550123'],
      ]) {
        expect(splitInternationalPhone(buildInternationalPhone(iso, number))).toEqual({
          iso,
          number,
        });
      }
    });

    it('reads legacy bare Peruvian numbers', () => {
      expect(splitInternationalPhone('987654321')).toEqual({ iso: 'PE', number: '987654321' });
    });

    it('returns null for unknown formats', () => {
      expect(splitInternationalPhone('')).toBeNull();
      expect(splitInternationalPhone('12345')).toBeNull();
      expect(splitInternationalPhone('+999123456')).toBeNull();
    });
  });

  it('limits Peruvian input to 9 digits and others to 14', () => {
    expect(maxLocalDigits('PE')).toBe(9);
    expect(maxLocalDigits('CO')).toBe(14);
  });
});