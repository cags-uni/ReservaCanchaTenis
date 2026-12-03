// Tests for whatsappUtils.ts

import {
  formatPhoneForWhatsApp,
  isValidPeruvianPhone,
  formatPhoneForDisplay,
  addCountryCode,
  generateWhatsAppLink,
  generateDirectWhatsAppLink,
  generateSupportLink,
  createReservationConfirmationMessage,
  createCancellationMessage,
  createPaymentReminderMessage,
  createBlockNotificationMessage,
  createNewReservationNotification,
  isValidWhatsAppNumber,
  createVoucherUploadLink,
  WHATSAPP_API_BASE,
  COUNTRY_CODE,
} from '../lib/whatsappUtils';

describe('whatsappUtils', () => {
  // ============================================
  // Phone Formatting Tests
  // ============================================

  describe('formatPhoneForWhatsApp', () => {
    it('removes country code if present', () => {
      expect(formatPhoneForWhatsApp('51999888777')).toBe('999888777');
      expect(formatPhoneForWhatsApp('+51999888777')).toBe('999888777');
    });

    it('removes all non-digit characters', () => {
      expect(formatPhoneForWhatsApp('999-888-777')).toBe('999888777');
      expect(formatPhoneForWhatsApp('(999) 888-777')).toBe('999888777');
      expect(formatPhoneForWhatsApp('999 888 777')).toBe('999888777');
    });

    it('handles phone without country code', () => {
      expect(formatPhoneForWhatsApp('999888777')).toBe('999888777');
    });

    it('returns empty string for invalid input', () => {
      expect(formatPhoneForWhatsApp('')).toBe('');
    });
  });

  describe('isValidPeruvianPhone', () => {
    it('returns true for valid 9-digit mobile numbers', () => {
      expect(isValidPeruvianPhone('999888777')).toBe(true);
      expect(isValidPeruvianPhone('987654321')).toBe(true);
    });

    it('returns true for numbers with country code', () => {
      expect(isValidPeruvianPhone('51999888777')).toBe(true);
      expect(isValidPeruvianPhone('+51999888777')).toBe(true);
    });

    it('returns false for invalid numbers', () => {
      expect(isValidPeruvianPhone('888777')).toBe(false); // Too short
      expect(isValidPeruvianPhone('1234567890')).toBe(false); // 10 digits
    });

    it('returns false for non-9-digit starting with 9', () => {
      expect(isValidPeruvianPhone('812345678')).toBe(false); // Doesn't start with 9
    });
  });

  describe('formatPhoneForDisplay', () => {
    it('formats 9-digit number with spaces', () => {
      expect(formatPhoneForDisplay('999888777')).toBe('999 888 777');
    });

    it('formats number with country code', () => {
      expect(formatPhoneForDisplay('51999888777')).toBe('999 888 777');
      expect(formatPhoneForDisplay('+51999888777')).toBe('999 888 777');
    });

    it('returns original if not 9 or 11 digits', () => {
      expect(formatPhoneForDisplay('123')).toBe('123');
    });
  });

  describe('addCountryCode', () => {
    it('adds country code if not present', () => {
      expect(addCountryCode('999888777')).toBe('51999888777');
    });

    it('keeps country code if already present', () => {
      expect(addCountryCode('51999888777')).toBe('51999888777');
    });
  });

  // ============================================
  // Link Generation Tests
  // ============================================

  describe('generateWhatsAppLink', () => {
    it('generates correct WhatsApp link with message', () => {
      const link = generateWhatsAppLink('999888777', 'Hola');
      expect(link).toBe('https://wa.me/999888777?text=Hola');
    });

    it('URL encodes the message', () => {
      const link = generateWhatsAppLink('999888777', 'Hola mundo');
      expect(link).toContain('Hola%20mundo');
    });

    it('handles special characters in message', () => {
      const link = generateWhatsAppLink('999888777', '¿Cómo estás?');
      expect(link).toContain('%C2%BF');
    });

    it('formats phone before generating link', () => {
      const link = generateWhatsAppLink('+51999888777', 'Test');
      expect(link).toBe('https://wa.me/999888777?text=Test');
    });
  });

  describe('generateDirectWhatsAppLink', () => {
    it('generates direct link without message', () => {
      const link = generateDirectWhatsAppLink('999888777');
      expect(link).toBe('https://wa.me/999888777');
    });

    it('formats phone correctly', () => {
      const link = generateDirectWhatsAppLink('51 999 888 777');
      expect(link).toBe('https://wa.me/999888777');
    });
  });

  describe('generateSupportLink', () => {
    it('generates support link with subject', () => {
      const link = generateSupportLink('999888777', 'Reserva');
      expect(link).toContain('text=');
      expect(link).toContain('Reserva');
    });

    it('includes description when provided', () => {
      const link = generateSupportLink('999888777', 'Reserva', 'No puedo reservar');
      expect(link).toContain('No%20puedo%20reservar');
    });
  });

  // ============================================
  // Message Template Tests
  // ============================================

  describe('createReservationConfirmationMessage', () => {
    it('creates confirmation message with correct format', () => {
      const message = createReservationConfirmationMessage('Juan', 'Cancha 1', '15/01/2024', 14, 60);
      expect(message).toContain('Hola Juan');
      expect(message).toContain('Cancha 1');
      expect(message).toContain('15/01/2024');
      expect(message).toContain('S/ 60.00');
    });

    it('formats time correctly for PM hours', () => {
      const message = createReservationConfirmationMessage('Juan', 'Cancha 1', '15/01/2024', 14, 60);
      expect(message).toContain('2:00 - 3:00 PM');
    });

    it('formats time correctly for AM hours', () => {
      const message = createReservationConfirmationMessage('Juan', 'Cancha 1', '15/01/2024', 9, 50);
      expect(message).toContain('9:00 - 10:00 AM');
    });
  });

  describe('createCancellationMessage', () => {
    it('creates cancellation message with reason', () => {
      const message = createCancellationMessage('Juan', 'Cancha 1', '15/01/2024', 14, 'Motivo de prueba');
      expect(message).toContain('Hola Juan');
      expect(message).toContain('cancelada');
      expect(message).toContain('Motivo de prueba');
    });
  });

  describe('createPaymentReminderMessage', () => {
    it('creates payment reminder with Yape number', () => {
      const message = createPaymentReminderMessage('Juan', 'Cancha 1', '15/01/2024', 14, 60, '999888777');
      expect(message).toContain('pendiente de pago');
      expect(message).toContain('S/ 60.00');
      expect(message).toContain('999 888 777');
    });
  });

  describe('createBlockNotificationMessage', () => {
    it('creates block notification message', () => {
      const message = createBlockNotificationMessage('Cancha 1', '15/01/2024', 14, 'Mantenimiento');
      expect(message).toContain('Bloqueo de Cancha');
      expect(message).toContain('Mantenimiento');
    });
  });

  describe('createNewReservationNotification', () => {
    it('creates new reservation notification for admin', () => {
      const message = createNewReservationNotification('Juan', 'Cancha 1', '15/01/2024', 14, 60, '999888777');
      expect(message).toContain('Nueva Solicitud de Reserva');
      expect(message).toContain('Juan');
      expect(message).toContain('S/ 60.00');
    });
  });

  // ============================================
  // Validation Tests
  // ============================================

  describe('isValidWhatsAppNumber', () => {
    it('returns true for valid WhatsApp numbers', () => {
      expect(isValidWhatsAppNumber('9998887777')).toBe(true); // 10 digits
      expect(isValidWhatsAppNumber('519998887777')).toBe(true); // 12 digits with country
    });

    it('returns false for too short numbers', () => {
      expect(isValidWhatsAppNumber('888777')).toBe(false);
    });

    it('returns false for too long numbers', () => {
      expect(isValidWhatsAppNumber('5199988877770000')).toBe(false);
    });
  });

  describe('createVoucherUploadLink', () => {
    it('creates voucher upload link', () => {
      const link = createVoucherUploadLink('999888777', 'Juan', '15/01/2024', 'Cancha 1');
      expect(link).toContain('Envío de Voucher de Pago');
      expect(link).toContain('Juan');
      expect(link).toContain('Cancha 1');
    });
  });

  // ============================================
  // Constants Tests
  // ============================================

  describe('constants', () => {
    it('has correct WhatsApp API base URL', () => {
      expect(WHATSAPP_API_BASE).toBe('https://wa.me');
    });

    it('has correct Peru country code', () => {
      expect(COUNTRY_CODE).toBe('51');
    });
  });
});