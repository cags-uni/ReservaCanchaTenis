import { describe, it, expect } from 'vitest';
import { validateCustomerInfoIntl } from '@/utils/validation';

const valid = { customerName: 'Juan P\u00e9rez', phoneIso: 'PE', phoneNumber: '987654321' };

describe('validateCustomerInfoIntl', () => {
  it('accepts valid data', () => {
    expect(validateCustomerInfoIntl(valid)).toEqual({});
  });

  it('keys errors by form field name', () => {
    const errors = validateCustomerInfoIntl({
      customerName: '',
      customerEmail: 'no-es-un-email',
      phoneIso: 'PE',
      phoneNumber: '123',
    });
    expect(Object.keys(errors).sort()).toEqual(['customerEmail', 'customerName', 'customerPhone']);
  });

  it('requires a name of at least 2 characters', () => {
    expect(validateCustomerInfoIntl({ ...valid, customerName: '   ' }).customerName).toBeDefined();
    expect(validateCustomerInfoIntl({ ...valid, customerName: 'A' }).customerName).toBeDefined();
    expect(validateCustomerInfoIntl({ ...valid, customerName: 'Al' }).customerName).toBeUndefined();
  });

  it('applies the Peruvian rule only to Peru', () => {
    expect(validateCustomerInfoIntl({ ...valid, phoneNumber: '3001234567' }).customerPhone).toBeDefined();
    expect(
      validateCustomerInfoIntl({ ...valid, phoneIso: 'CO', phoneNumber: '3001234567' }).customerPhone
    ).toBeUndefined();
  });

  it('requires a phone number', () => {
    expect(validateCustomerInfoIntl({ ...valid, phoneNumber: '' }).customerPhone).toMatch(/WhatsApp/);
  });

  it('treats the email as optional', () => {
    expect(validateCustomerInfoIntl({ ...valid, customerEmail: '' }).customerEmail).toBeUndefined();
    expect(validateCustomerInfoIntl({ ...valid, customerEmail: 'a@b.co' }).customerEmail).toBeUndefined();
  });
});