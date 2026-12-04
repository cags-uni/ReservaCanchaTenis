import { validateLocalNumber } from '@/lib/phone';

// ============================================
// Validation Utilities
// ============================================

export interface ValidationError {
  field: string;
  message: string;
}

export interface ValidationResult {
  isValid: boolean;
  errors: ValidationError[];
}

// ============================================
// Common Validators
// ============================================

export const validators = {
  /**
   * Validates that a value is not empty
   */
  required: (value: any, field: string): ValidationError | null => {
    if (
      value === null ||
      value === undefined ||
      value === '' ||
      (typeof value === 'string' && !value.trim())
    ) {
      return { field, message: `${field} es requerido` };
    }
    return null;
  },

  /**
   * Validates email format
   */
  email: (value: string, field: string): ValidationError | null => {
    if (!value || value.trim() === '') {
      return null; // Let required validator handle empty values
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(value)) {
      return { field, message: 'Ingresa un email válido' };
    }
    return null;
  },

  /**
   * Validates Peruvian phone format (9 digits starting with 9)
   */
  phone: (value: string, field: string): ValidationError | null => {
    if (!value || value.trim() === '') {
      return null; // Let required validator handle empty values
    }
    // Remove any spaces or special characters
    const cleanPhone = value.replace(/\D/g, '');
    const phoneRegex = /^9\d{8}$/;
    if (!phoneRegex.test(cleanPhone)) {
      return { field, message: 'Teléfono debe tener 9 dígitos y empezar con 9' };
    }
    return null;
  },

  /**
   * Validates minimum string length
   */
  minLength: (value: string, field: string, min: number): ValidationError | null => {
    if (!value || value.trim() === '') {
      return null; // Let required validator handle empty values
    }
    if (value.trim().length < min) {
      return { field, message: `${field} debe tener al menos ${min} caracteres` };
    }
    return null;
  },

  /**
   * Validates maximum string length
   */
  maxLength: (value: string, field: string, max: number): ValidationError | null => {
    if (!value) {
      return null; // Let required validator handle empty values
    }
    if (value.length > max) {
      return { field, message: `${field} no debe exceder ${max} caracteres` };
    }
    return null;
  },

  /**
   * Validates that a date is not in the past
   */
  futureDate: (value: Date | string, field: string): ValidationError | null => {
    if (!value) {
      return null; // Let required validator handle empty values
    }
    const dateValue = typeof value === 'string' ? new Date(value) : value;
    if (isNaN(dateValue.getTime())) {
      return { field, message: `${field} debe ser una fecha válida` };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (dateValue < today) {
      return { field, message: `${field} no puede ser en el pasado` };
    }
    return null;
  },

  /**
   * Validates that a number is positive
   */
  positiveNumber: (value: number, field: string): ValidationError | null => {
    if (value === null || value === undefined) {
      return null; // Let required validator handle empty values
    }
    if (typeof value !== 'number' || value <= 0) {
      return { field, message: `${field} debe ser un número positivo` };
    }
    return null;
  },

  /**
   * Validates that a value matches a pattern (regex)
   */
  pattern: (value: string, field: string, regex: RegExp, message: string): ValidationError | null => {
    if (!value || value.trim() === '') {
      return null; // Let required validator handle empty values
    }
    if (!regex.test(value)) {
      return { field, message };
    }
    return null;
  },

  /**
   * Validates that two values match (e.g., password confirmation)
   */
  matches: (value: string, compareValue: string, field: string, compareField: string): ValidationError | null => {
    if (value !== compareValue) {
      return { field, message: `${field} debe ser igual a ${compareField}` };
    }
    return null;
  }
};

// ============================================
// Form Validation Helper
// ============================================

/**
 * Validates a form against a set of rules
 * @param fields - Object containing form field values
 * @param rules - Object mapping field names to validation rule arrays
 * @returns ValidationResult with isValid boolean and array of errors
 */
export function validateForm(
  fields: Record<string, any>,
  rules: Record<string, Array<(value: any, field: string) => ValidationError | null>>
): ValidationResult {
  const errors: ValidationError[] = [];

  for (const [field, fieldRules] of Object.entries(rules)) {
    const value = fields[field];
    for (const rule of fieldRules) {
      const error = rule(value, field);
      if (error) {
        errors.push(error);
      }
    }
  }

  return { isValid: errors.length === 0, errors };
}

// ============================================
// Validation Helpers for Common Forms
// ============================================

/**
 * Validates customer reservation form fields
 */
export function validateReservationForm(fields: {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  date: string;
  startHour: number;
}): ValidationResult {
  return validateForm(fields, {
    customerName: [
      (value) => validators.required(value, 'El nombre'),
      (value) => validators.minLength(value, 'El nombre', 3),
    ],
    customerPhone: [
      (value) => validators.required(value, 'El teléfono'),
      (value) => validators.phone(value, 'El teléfono'),
    ],
    customerEmail: fields.customerEmail ? [
      (value) => validators.email(value || '', 'El email'),
    ] : [],
    date: [
      (value) => validators.required(value, 'La fecha'),
    ],
    startHour: [
      (value) => validators.required(value, 'El horario'),
      (value) => (typeof value !== 'number' || value <= 0) ? { field: 'startHour', message: 'Selecciona un horario válido' } : null,
    ],
  });
}

/**
 * Validates cancellation reason field
 */
export function validateCancellationReason(reason: string): ValidationResult {
  return validateForm({ reason }, {
    reason: [
      (value) => validators.required(value, 'El motivo'),
      (value) => validators.minLength(value, 'El motivo', 5),
    ],
  });
}

/**
 * Validates direct reservation customer info
 */
export function validateCustomerInfo(fields: {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
}): ValidationResult {
  return validateForm(fields, {
    customerName: [
      (value) => validators.required(value, 'El nombre'),
      (value) => validators.minLength(value, 'El nombre', 2),
    ],
    customerPhone: [
      (value) => validators.required(value, 'El teléfono'),
      (value) => validators.phone(value, 'El teléfono'),
    ],
    customerEmail: fields.customerEmail ? [
      (value) => validators.email(value || '', 'El email'),
    ] : [],
  });
}

/**
 * Validates contact configuration form
 */
export function validateContactConfig(fields: {
  yapeNumber: string;
  plinNumber: string;
  whatsappNumber: string;
  clubName: string;
}): ValidationResult {
  return validateForm(fields, {
    clubName: [
      (value) => validators.required(value, 'El nombre del club'),
    ],
    yapeNumber: [
      (value) => validators.pattern(value || '', 'Yape', /^9\d{8}$/, 'Yape debe tener 9 dígitos'),
    ],
    plinNumber: [
      (value) => validators.pattern(value || '', 'Plin', /^9\d{8}$/, 'Plin debe tener 9 dígitos'),
    ],
    whatsappNumber: [
      (value) => validators.pattern(value || '', 'WhatsApp', /^9\d{8}$/, 'WhatsApp debe tener 9 dígitos'),
    ],
  });
}

/**
 * Validates fare range form
 */
export function validateFareRange(fields: {
  startHour: number;
  endHour: number;
  price: number;
}): ValidationResult {
  const errors: ValidationError[] = [];

  if (typeof fields.startHour !== 'number' || fields.startHour < 0 || fields.startHour > 23) {
    errors.push({ field: 'startHour', message: 'Hora de inicio inválida' });
  }

  if (typeof fields.endHour !== 'number' || fields.endHour <= fields.startHour) {
    errors.push({ field: 'endHour', message: 'Hora de fin debe ser mayor a hora de inicio' });
  }

  if (typeof fields.price !== 'number' || fields.price <= 0) {
    errors.push({ field: 'price', message: 'El precio debe ser mayor a 0' });
  }

  return { isValid: errors.length === 0, errors };
}

// ============================================
// Error Message Extraction Helpers
// ============================================

/**
 * Gets the first error message for a specific field
 */
export function getFieldError(errors: ValidationError[], field: string): string | null {
  const error = errors.find((e) => e.field.toLowerCase().includes(field.toLowerCase()) ||
    e.field.toLowerCase() === field.toLowerCase());
  return error?.message ?? null;
}

/**
 * Gets all error messages formatted as a record
 */
export function getErrorsRecord(errors: ValidationError[]): Record<string, string> {
  const record: Record<string, string> = {};
  for (const error of errors) {
    // Use the field name as the key
    const key = error.field.toLowerCase().replace(/^(el?|la?|los?|las?)\s+/i, '');
    record[key] = error.message;
  }
  return record;
}

// ============================================
// Customer info with international phone
// ============================================

export interface CustomerInfoErrors {
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
}

/**
 * Validates the customer data of a direct (admin) reservation when the phone is
 * entered as country + national number. Errors are keyed by form field.
 */
export function validateCustomerInfoIntl(fields: {
  customerName: string;
  customerEmail?: string;
  phoneIso: string;
  phoneNumber: string;
}): CustomerInfoErrors {
  const errors: CustomerInfoErrors = {};

  const nameError =
    validators.required(fields.customerName, 'El nombre') ??
    validators.minLength(fields.customerName, 'El nombre', 2);
  if (nameError) errors.customerName = nameError.message;

  const phoneMessage = validateLocalNumber(fields.phoneIso, fields.phoneNumber);
  if (phoneMessage) errors.customerPhone = phoneMessage;

  if (fields.customerEmail?.trim()) {
    const emailError = validators.email(fields.customerEmail, 'El email');
    if (emailError) errors.customerEmail = emailError.message;
  }

  return errors;
}
