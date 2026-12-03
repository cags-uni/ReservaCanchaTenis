import { describe, it, expect } from 'vitest';
import {
  validators,
  validateForm,
  validateReservationForm,
  validateCancellationReason,
  validateCustomerInfo,
  validateContactConfig,
  validateFareRange,
  getFieldError,
  getErrorsRecord,
  type ValidationError,
} from '../validation';

describe('Validation Utilities', () => {
  // ============================================
  // validators.required
  // ============================================
  describe('validators.required', () => {
    it('should return error for empty string', () => {
      const result = validators.required('', 'El campo');
      expect(result).not.toBeNull();
      expect(result?.message).toBe('El campo es requerido');
    });

    it('should return error for whitespace-only string', () => {
      const result = validators.required('   ', 'El campo');
      expect(result).not.toBeNull();
    });

    it('should return error for null', () => {
      const result = validators.required(null, 'El campo');
      expect(result).not.toBeNull();
    });

    it('should return error for undefined', () => {
      const result = validators.required(undefined, 'El campo');
      expect(result).not.toBeNull();
    });

    it('should return null for valid string', () => {
      const result = validators.required('valor', 'El campo');
      expect(result).toBeNull();
    });

    it('should return null for valid number', () => {
      const result = validators.required(0, 'El campo');
      expect(result).toBeNull();
    });

    it('should return null for valid boolean', () => {
      const result = validators.required(false, 'El campo');
      expect(result).toBeNull();
    });
  });

  // ============================================
  // validators.email
  // ============================================
  describe('validators.email', () => {
    it('should return null for empty string (let required handle it)', () => {
      const result = validators.email('', 'El email');
      expect(result).toBeNull();
    });

    it('should return null for valid email', () => {
      const result = validators.email('test@example.com', 'El email');
      expect(result).toBeNull();
    });

    it('should return error for invalid email without @', () => {
      const result = validators.email('testexample.com', 'El email');
      expect(result).not.toBeNull();
      expect(result?.message).toBe('Ingresa un email válido');
    });

    it('should return error for invalid email without domain', () => {
      const result = validators.email('test@', 'El email');
      expect(result).not.toBeNull();
    });

    it('should return error for email with spaces', () => {
      const result = validators.email('test @example.com', 'El email');
      expect(result).not.toBeNull();
    });
  });

  // ============================================
  // validators.phone
  // ============================================
  describe('validators.phone', () => {
    it('should return null for empty string', () => {
      const result = validators.phone('', 'El teléfono');
      expect(result).toBeNull();
    });

    it('should return null for valid 9-digit phone starting with 9', () => {
      const result = validators.phone('987654321', 'El teléfono');
      expect(result).toBeNull();
    });

    it('should return error for phone with less than 9 digits', () => {
      const result = validators.phone('98765432', 'El teléfono');
      expect(result).not.toBeNull();
    });

    it('should return error for phone starting with 8', () => {
      const result = validators.phone('887654321', 'El teléfono');
      expect(result).not.toBeNull();
    });

    it('should return error for phone starting with 7', () => {
      const result = validators.phone('787654321', 'El teléfono');
      expect(result).not.toBeNull();
    });

    it('should handle phone with spaces', () => {
      const result = validators.phone('987 654 321', 'El teléfono');
      expect(result).toBeNull();
    });
  });

  // ============================================
  // validators.minLength
  // ============================================
  describe('validators.minLength', () => {
    it('should return null for empty string', () => {
      const result = validators.minLength('', 'El campo', 3);
      expect(result).toBeNull();
    });

    it('should return null for string equal to min length', () => {
      const result = validators.minLength('abc', 'El campo', 3);
      expect(result).toBeNull();
    });

    it('should return null for string longer than min', () => {
      const result = validators.minLength('abcd', 'El campo', 3);
      expect(result).toBeNull();
    });

    it('should return error for string shorter than min', () => {
      const result = validators.minLength('ab', 'El campo', 3);
      expect(result).not.toBeNull();
      expect(result?.message).toBe('El campo debe tener al menos 3 caracteres');
    });

    it('should trim whitespace when checking length', () => {
      const result = validators.minLength('  ab  ', 'El campo', 3);
      expect(result).not.toBeNull();
    });
  });

  // ============================================
  // validators.maxLength
  // ============================================
  describe('validators.maxLength', () => {
    it('should return null for empty string', () => {
      const result = validators.maxLength('', 'El campo', 10);
      expect(result).toBeNull();
    });

    it('should return null for string equal to max length', () => {
      const result = validators.maxLength('abcde', 'El campo', 5);
      expect(result).toBeNull();
    });

    it('should return null for string shorter than max', () => {
      const result = validators.maxLength('abc', 'El campo', 5);
      expect(result).toBeNull();
    });

    it('should return error for string longer than max', () => {
      const result = validators.maxLength('abcdef', 'El campo', 5);
      expect(result).not.toBeNull();
      expect(result?.message).toBe('El campo no debe exceder 5 caracteres');
    });
  });

  // ============================================
  // validators.futureDate
  // ============================================
  describe('validators.futureDate', () => {
    it('should return null for empty value', () => {
      const result = validators.futureDate('', 'La fecha');
      expect(result).toBeNull();
    });

    it('should return null for future date as string', () => {
      const futureDate = new Date();
      futureDate.setDate(futureDate.getDate() + 1);
      const result = validators.futureDate(futureDate, 'La fecha');
      expect(result).toBeNull();
    });

    it('should return null for today as string', () => {
      const today = new Date();
      const result = validators.futureDate(today.toISOString(), 'La fecha');
      expect(result).toBeNull();
    });

    it('should return error for past date as Date object', () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);
      const result = validators.futureDate(pastDate, 'La fecha');
      expect(result).not.toBeNull();
      expect(result?.message).toBe('La fecha no puede ser en el pasado');
    });

    it('should return error for past date as string', () => {
      const pastDate = new Date();
      pastDate.setDate(pastDate.getDate() - 1);
      const result = validators.futureDate(pastDate.toISOString(), 'La fecha');
      expect(result).not.toBeNull();
    });
  });

  // ============================================
  // validators.positiveNumber
  // ============================================
  describe('validators.positiveNumber', () => {
    it('should return null for null', () => {
      const result = validators.positiveNumber(null as any, 'El precio');
      expect(result).toBeNull();
    });

    it('should return null for positive number', () => {
      const result = validators.positiveNumber(100, 'El precio');
      expect(result).toBeNull();
    });

    it('should return null for zero', () => {
      const result = validators.positiveNumber(0, 'El precio');
      expect(result).not.toBeNull();
    });

    it('should return error for negative number', () => {
      const result = validators.positiveNumber(-10, 'El precio');
      expect(result).not.toBeNull();
      expect(result?.message).toBe('El precio debe ser un número positivo');
    });
  });

  // ============================================
  // validators.pattern
  // ============================================
  describe('validators.pattern', () => {
    it('should return null for empty string', () => {
      const result = validators.pattern('', 'El campo', /^\d+$/, 'Solo números');
      expect(result).toBeNull();
    });

    it('should return null for matching pattern', () => {
      const result = validators.pattern('12345', 'El campo', /^\d+$/, 'Solo números');
      expect(result).toBeNull();
    });

    it('should return error for non-matching pattern', () => {
      const result = validators.pattern('abc', 'El campo', /^\d+$/, 'Solo números');
      expect(result).not.toBeNull();
      expect(result?.message).toBe('Solo números');
    });
  });

  // ============================================
  // validators.matches
  // ============================================
  describe('validators.matches', () => {
    it('should return null for matching values', () => {
      const result = validators.matches('password', 'password', 'La contraseña', 'confirmación');
      expect(result).toBeNull();
    });

    it('should return error for non-matching values', () => {
      const result = validators.matches('password', 'different', 'La contraseña', 'confirmación');
      expect(result).not.toBeNull();
      expect(result?.message).toBe('La contraseña debe ser igual a confirmación');
    });
  });

  // ============================================
  // validateForm
  // ============================================
  describe('validateForm', () => {
    it('should return valid result for passing validations', () => {
      const result = validateForm(
        { name: 'John', email: 'john@example.com' },
        {
          name: [(v) => validators.required(v, 'El nombre')],
          email: [(v) => validators.required(v, 'El email'), (v) => validators.email(v, 'El email')],
        }
      );
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should return invalid result with errors for failing validations', () => {
      const result = validateForm(
        { name: '', email: 'invalid' },
        {
          name: [(v) => validators.required(v, 'El nombre')],
          email: [(v) => validators.required(v, 'El email'), (v) => validators.email(v, 'El email')],
        }
      );
      expect(result.isValid).toBe(false);
      expect(result.errors.length).toBeGreaterThanOrEqual(1);
    });

    it('should collect all errors from all fields', () => {
      const result = validateForm(
        { name: '', email: '' },
        {
          name: [(v) => validators.required(v, 'El nombre')],
          email: [(v) => validators.required(v, 'El email')],
        }
      );
      expect(result.isValid).toBe(false);
      expect(result.errors).toHaveLength(2);
    });
  });

  // ============================================
  // validateReservationForm
  // ============================================
  describe('validateReservationForm', () => {
    it('should return valid for complete valid form', () => {
      const result = validateReservationForm({
        customerName: 'Juan Pérez',
        customerPhone: '987654321',
        customerEmail: 'juan@example.com',
        date: '2025-01-01',
        startHour: 10,
      });
      expect(result.isValid).toBe(true);
      expect(result.errors).toHaveLength(0);
    });

    it('should return error for empty name', () => {
      const result = validateReservationForm({
        customerName: '',
        customerPhone: '987654321',
        customerEmail: 'juan@example.com',
        date: '2025-01-01',
        startHour: 10,
      });
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.field.includes('nombre'))).toBe(true);
    });

    it('should return error for invalid phone', () => {
      const result = validateReservationForm({
        customerName: 'Juan',
        customerPhone: '123',
        customerEmail: 'juan@example.com',
        date: '2025-01-01',
        startHour: 10,
      });
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.field.includes('teléfono'))).toBe(true);
    });

    it('should return error for invalid email', () => {
      const result = validateReservationForm({
        customerName: 'Juan',
        customerPhone: '987654321',
        customerEmail: 'invalid',
        date: '2025-01-01',
        startHour: 10,
      });
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.field.includes('email'))).toBe(true);
    });

    it('should not require email when not provided', () => {
      const result = validateReservationForm({
        customerName: 'Juan',
        customerPhone: '987654321',
        customerEmail: undefined,
        date: '2025-01-01',
        startHour: 10,
      });
      expect(result.isValid).toBe(true);
    });
  });

  // ============================================
  // validateCancellationReason
  // ============================================
  describe('validateCancellationReason', () => {
    it('should return valid for adequate reason', () => {
      const result = validateCancellationReason('El cliente no asistió');
      expect(result.isValid).toBe(true);
    });

    it('should return error for empty reason', () => {
      const result = validateCancellationReason('');
      expect(result.isValid).toBe(false);
      expect(result.errors.some(e => e.field.includes('motivo'))).toBe(true);
    });

    it('should return error for too short reason', () => {
      const result = validateCancellationReason('abc');
      expect(result.isValid).toBe(false);
    });
  });

  // ============================================
  // validateCustomerInfo
  // ============================================
  describe('validateCustomerInfo', () => {
    it('should return valid for complete info', () => {
      const result = validateCustomerInfo({
        customerName: 'Juan Pérez',
        customerPhone: '987654321',
        customerEmail: 'juan@example.com',
      });
      expect(result.isValid).toBe(true);
    });

    it('should return error for missing name', () => {
      const result = validateCustomerInfo({
        customerName: '',
        customerPhone: '987654321',
        customerEmail: 'juan@example.com',
      });
      expect(result.isValid).toBe(false);
    });

    it('should return error for invalid phone', () => {
      const result = validateCustomerInfo({
        customerName: 'Juan',
        customerPhone: '123',
        customerEmail: 'juan@example.com',
      });
      expect(result.isValid).toBe(false);
    });
  });

  // ============================================
  // getFieldError
  // ============================================
  describe('getFieldError', () => {
    it('should return error message for matching field', () => {
      const errors: ValidationError[] = [
        { field: 'customerName', message: 'El nombre es requerido' },
        { field: 'customerPhone', message: 'El teléfono es requerido' },
      ];
      expect(getFieldError(errors, 'customerName')).toBe('El nombre es requerido');
    });

    it('should return null for non-matching field', () => {
      const errors: ValidationError[] = [
        { field: 'customerName', message: 'El nombre es requerido' },
      ];
      expect(getFieldError(errors, 'customerPhone')).toBeNull();
    });

    it('should return null for empty errors array', () => {
      expect(getFieldError([], 'customerName')).toBeNull();
    });
  });

  // ============================================
  // getErrorsRecord
  // ============================================
  describe('getErrorsRecord', () => {
    it('should convert errors to record', () => {
      const errors: ValidationError[] = [
        { field: 'El nombre', message: 'El nombre es requerido' },
        { field: 'El teléfono', message: 'El teléfono es requerido' },
      ];
      const record = getErrorsRecord(errors);
      expect(record.nombre).toBe('El nombre es requerido');
      expect(record.teléfono).toBe('El teléfono es requerido');
    });

    it('should handle empty errors', () => {
      const record = getErrorsRecord([]);
      expect(record).toEqual({});
    });
  });
});