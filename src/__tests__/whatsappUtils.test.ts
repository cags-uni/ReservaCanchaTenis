// Tests for whatsappUtils.ts

import { CLUB_NAME } from '../lib/club';
import {
  toWhatsAppNumber,
  formatPhoneForWhatsApp,
  isValidPeruvianPhone,
  formatPhoneForDisplay,
  addCountryCode,
  generateWhatsAppLink,
  generateDirectWhatsAppLink,
  createConfirmedReservationsMessage,
  createPaymentThanksMessage,
  createPaymentFollowUpMessage,
  createCancellationRequestMessage,
  FOLLOW_UP_TEMPLATES,
  isValidWhatsAppNumber,
  WHATSAPP_API_BASE,
  COUNTRY_CODE,
} from '../lib/whatsappUtils';

describe('whatsappUtils', () => {
  // ============================================
  // Phone Formatting Tests
  // ============================================

  describe('toWhatsAppNumber', () => {
    it('adds the Peruvian code to a bare 9-digit mobile (legacy data)', () => {
      expect(toWhatsAppNumber('999888777')).toBe('51999888777');
      expect(toWhatsAppNumber('999 888 777')).toBe('51999888777');
    });

    it('keeps numbers that already carry the Peruvian code', () => {
      expect(toWhatsAppNumber('51999888777')).toBe('51999888777');
      expect(toWhatsAppNumber('+51999888777')).toBe('51999888777');
    });

    it('keeps the code of other countries', () => {
      expect(toWhatsAppNumber('+57 300 123 4567')).toBe('573001234567');
      expect(toWhatsAppNumber('+591 7123 4567')).toBe('59171234567');
      expect(toWhatsAppNumber('+1 212 555 0123')).toBe('12125550123');
    });

    it('does not mistake a foreign number that starts with 51 for a Peruvian one', () => {
      // +51... is Peru, but "+1 51..." must stay untouched
      expect(toWhatsAppNumber('+1 512 555 0123')).toBe('15125550123');
    });

    it('removes all non-digit characters', () => {
      expect(toWhatsAppNumber('(999) 888-777')).toBe('51999888777');
    });

    it('returns an empty string for empty input', () => {
      expect(toWhatsAppNumber('')).toBe('');
      expect(toWhatsAppNumber('  ')).toBe('');
    });
  });

  describe('formatPhoneForWhatsApp', () => {
    it('returns the wa.me number, country code included', () => {
      expect(formatPhoneForWhatsApp('999888777')).toBe('51999888777');
      expect(formatPhoneForWhatsApp('+51999888777')).toBe('51999888777');
      expect(formatPhoneForWhatsApp('+573001234567')).toBe('573001234567');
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

    it('formats numbers from other countries with their code', () => {
      expect(formatPhoneForDisplay('+573001234567')).toBe('+57 3001234567');
      expect(formatPhoneForDisplay('+59171234567')).toBe('+591 71234567');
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

    it('keeps the code of other countries', () => {
      expect(addCountryCode('+573001234567')).toBe('573001234567');
    });
  });

  // ============================================
  // Link Generation Tests
  // ============================================

  describe('generateWhatsAppLink', () => {
    it('includes the country code so WhatsApp can open the chat', () => {
      const link = generateWhatsAppLink('999888777', 'Hola');
      expect(link).toBe('https://web.whatsapp.com/send?phone=51999888777&text=Hola');
    });

    it('URL encodes the message', () => {
      const link = generateWhatsAppLink('999888777', 'Hola mundo');
      expect(link).toContain('Hola%20mundo');
    });

    it('handles special characters in message', () => {
      const link = generateWhatsAppLink('999888777', '\u00bfC\u00f3mo est\u00e1s?');
      expect(link).toContain('%C2%BF');
    });

    it('goes straight to WhatsApp Web on desktop (not wa.me) and keeps emojis encoded as UTF-8', () => {
      const link = generateWhatsAppLink('999888777', '\u{1F3BE} \u{1F3DF}\uFE0F');
      expect(link.startsWith('https://web.whatsapp.com/send?phone=51999888777&text=')).toBe(true);
      expect(link).not.toContain('wa.me');
      expect(link).toContain('%F0%9F%8E%BE');
    });

    it('uses api.whatsapp.com on phones so the WhatsApp app opens', () => {
      const spy = vi
        .spyOn(navigator, 'userAgent', 'get')
        .mockReturnValue('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Mobile Safari/537.36');
      try {
        expect(generateWhatsAppLink('999888777', 'Hola')).toBe(
          'https://api.whatsapp.com/send?phone=51999888777&text=Hola'
        );
      } finally {
        spy.mockRestore();
      }
    });

    it('accepts the international format used by new reservations', () => {
      expect(generateWhatsAppLink('+51999888777', 'Test')).toBe(
        'https://web.whatsapp.com/send?phone=51999888777&text=Test'
      );
    });

    it('works for numbers from other countries', () => {
      expect(generateWhatsAppLink('+57 300 123 4567', 'Test')).toBe(
        'https://web.whatsapp.com/send?phone=573001234567&text=Test'
      );
    });
  });
  describe('createCancellationRequestMessage', () => {
    const request = {
      courtName: 'Cancha 1',
      date: '17/06/2026',
      hour: 10,
      price: 50,
      status: 'Pagada',
    };

    it('asks the club to cancel and carries every detail of the reservation', () => {
      expect(createCancellationRequestMessage('Juan P\u00e9rez', request)).toBe(
        `\u00a1Hola! Soy Juan P\u00e9rez \u{1F3BE} y quiero solicitar la cancelaci\u00f3n de mi reserva en el ${CLUB_NAME}:

\u{1F3DF}\uFE0F Cancha: Cancha 1
\u{1F4C5} Fecha: 17/06/2026
\u{1F550} Hora: 10:00 - 11:00 AM
\u{1F4B0} Monto: S/ 50.00
Estado: Pagada

\u00bfPueden cancelarla? Gracias.`
      );
    });
  });

  describe('generateDirectWhatsAppLink', () => {
    it('generates direct link without message', () => {
      expect(generateDirectWhatsAppLink('999888777')).toBe('https://wa.me/51999888777');
    });

    it('formats phone correctly', () => {
      expect(generateDirectWhatsAppLink('51 999 888 777')).toBe('https://wa.me/51999888777');
    });

    it('keeps the code of other countries', () => {
      expect(generateDirectWhatsAppLink('+573001234567')).toBe('https://wa.me/573001234567');
    });
  });
  // ============================================
  // Message Template Tests
  // ============================================

  describe('createPaymentFollowUpMessage', () => {
    const res = (courtName: string, date: string, hour: number, price: number) => ({
      courtName,
      date,
      hour,
      price,
    });

    it('puts the greeting and the text together, then every reservation', () => {
      const message = createPaymentFollowUpMessage('Juan', 'Falta tu pago:', [
        res('Cancha 1', '15/01/2024', 9, 50),
        res('Cancha 2', '16/01/2024', 18, 40),
      ]);
      expect(message.startsWith(`\u00a1Hola Juan! \u{1F3BE} Te escribimos del ${CLUB_NAME}. Falta tu pago:\n\n`)).toBe(true);
      expect(message).toContain('\u{1F3DF}\uFE0F Cancha: Cancha 1');
      expect(message).toContain('\u{1F550} Hora: 9:00 - 10:00 AM');
      expect(message).toContain('\u{1F4B0} Monto: S/ 50.00');
      expect(message).toContain('\u{1F4C5} Fecha: 16/01/2024');
      expect(message).toContain('\u{1F4B0} Monto: S/ 40.00');
    });

    it('works without reservations', () => {
      expect(createPaymentFollowUpMessage('Juan', 'Hola de nuevo.', [])).toBe(
        `\u00a1Hola Juan! \u{1F3BE} Te escribimos del ${CLUB_NAME}. Hola de nuevo.`
      );
    });

    it('works without a text', () => {
      const message = createPaymentFollowUpMessage('Juan', '   ', [res('Cancha 1', '15/01/2024', 9, 50)]);
      expect(message).toContain(`${CLUB_NAME}.\n\n\u{1F3DF}`);
    });

    it('offers the reminder, rejected, partial and own-text templates', () => {
      expect(FOLLOW_UP_TEMPLATES.map((t) => t.id)).toEqual(['unpaid', 'rejected', 'partial', 'custom']);
      expect(FOLLOW_UP_TEMPLATES.find((t) => t.id === 'custom')?.text).toBe('');
    });
  });

  describe('createPaymentThanksMessage', () => {
    it('thanks the customer for the payment', () => {
      expect(createPaymentThanksMessage('Juan')).toBe(
        `¡Hola Juan! \u{1F3BE} Te escribimos del ${CLUB_NAME}. ¡Gracias por tu pago!`
      );
    });
  });

  describe('createConfirmedReservationsMessage', () => {
    it('uses the club template with the details of one reservation', () => {
      const message = createConfirmedReservationsMessage('Juan', [
        { courtName: 'Cancha 2', date: '15/01/2024', hour: 18 },
      ]);
      expect(message).toContain(`¡Hola Juan! \u{1F3BE} Te escribimos del ${CLUB_NAME}.`);
      expect(message).toContain('Tu reserva está confirmada:');
      expect(message).toContain('\u{1F3DF}\uFE0F Cancha: Cancha 2');
      expect(message).toContain('\u{1F4C5} Fecha: 15/01/2024');
      expect(message).toContain('\u{1F550} Hora: 6:00 - 7:00 PM');
      expect(message.endsWith('¡Disfruta del tenis!')).toBe(true);
    });

    it('lists every confirmed reservation', () => {
      const message = createConfirmedReservationsMessage('Juan', [
        { courtName: 'Cancha 1', date: '15/01/2024', hour: 9 },
        { courtName: 'Cancha 2', date: '16/01/2024', hour: 18 },
      ]);
      expect(message).toContain('Tus reservas están confirmadas:');
      expect(message).toContain('Cancha: Cancha 1');
      expect(message).toContain('Fecha: 15/01/2024');
      expect(message).toContain('Hora: 9:00 - 10:00 AM');
      expect(message).toContain('Cancha: Cancha 2');
      expect(message).toContain('Fecha: 16/01/2024');
      expect(message).toContain('Hora: 6:00 - 7:00 PM');
      expect(message.match(/Cancha:/g)).toHaveLength(2);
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