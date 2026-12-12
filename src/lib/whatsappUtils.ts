// WhatsApp utility functions for the Tennis Court Reservation PWA
// Uses the wa.me API for generating WhatsApp links

import { getCountry, splitInternationalPhone } from './phone';
import { formatHourRange12 } from './dateUtils';
import { CLUB_NAME } from './club';

// ============================================
// Constants
// ============================================

const WHATSAPP_API_BASE = 'https://wa.me';
/** Link with a pre-filled message (phones: opens the WhatsApp app). */
const WHATSAPP_SEND_URL = 'https://api.whatsapp.com/send';
/**
 * Same link for desktop browsers. It goes straight to WhatsApp Web: the
 * wa.me / api.whatsapp.com redirects to Web are what garble emojis.
 */
const WHATSAPP_WEB_SEND_URL = 'https://web.whatsapp.com/send';

const isMobileDevice = (): boolean =>
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
/** Peru. Assumed for numbers saved without a country code (legacy data). */
const COUNTRY_CODE = '51';

// ============================================
// Phone Number Formatting
// ============================================

/**
 * Number in the format wa.me expects: digits only, country code included.
 * Accepts the international format used by the app ("+573001234567"), a bare
 * Peruvian mobile ("987654321", how older reservations were saved) and numbers
 * that already carry their country code ("51987654321").
 * @example "+51 987 654 321" -> "51987654321"
 * @example "987654321"       -> "51987654321"
 * @example "+57 300 123 4567" -> "573001234567"
 */
export function toWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';

  // Explicit international format: the country code is already there
  if (phone.trim().startsWith('+')) return digits;

  // Legacy Peruvian mobile without country code
  if (digits.length === 9 && digits.startsWith('9')) return COUNTRY_CODE + digits;

  // Long enough to already include a country code
  if (digits.length >= 10) return digits;

  // Short number without a code: assume Peru
  return COUNTRY_CODE + digits;
}

/**
 * Format a phone number for the WhatsApp API (see toWhatsAppNumber).
 * Kept under its original name for existing callers.
 */
export function formatPhoneForWhatsApp(phone: string): string {
  return toWhatsAppNumber(phone);
}

/**
 * Validate a Peruvian phone number format
 * Peruvian mobile numbers should have 9 digits
 * @param phone - Phone number to validate
 * @returns true if valid Peruvian mobile number
 */
export function isValidPeruvianPhone(phone: string): boolean {
  const cleaned = phone.replace(/\D/g, '');

  // Check for 9 digits (Peruvian mobile)
  if (cleaned.length === 9 && cleaned.startsWith('9')) {
    return true;
  }

  // Check for 11 digits with country code (51 + 9 digits)
  if (cleaned.length === 11 && cleaned.startsWith(COUNTRY_CODE)) {
    return true;
  }

  return false;
}

const groupPeruvian = (number: string) =>
  `${number.slice(0, 3)} ${number.slice(3, 6)} ${number.slice(6, 9)}`;

/**
 * Format a phone number for display.
 * Peruvian numbers: "999 888 777". Other countries: "+57 3001234567".
 * Anything unrecognized is returned unchanged.
 */
export function formatPhoneForDisplay(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');

  if (cleaned.length === 9) {
    return groupPeruvian(cleaned);
  }

  if (cleaned.length === 11 && cleaned.startsWith(COUNTRY_CODE)) {
    return groupPeruvian(cleaned.substring(COUNTRY_CODE.length));
  }

  const international = splitInternationalPhone(phone);
  if (international) {
    return international.iso === 'PE'
      ? groupPeruvian(international.number)
      : `+${getCountry(international.iso).dial} ${international.number}`;
  }

  return phone;
}

/**
 * Phone number with its country code (digits only).
 * Numbers that already include one are left as they are.
 */
export function addCountryCode(phone: string): string {
  return toWhatsAppNumber(phone);
}

// ============================================
// WhatsApp Link Generation
// ============================================

/**
 * Generate a WhatsApp link with pre-filled message
 * @param phone - Phone number in any supported format
 * @param message - Message to pre-fill
 * @returns Full WhatsApp URL
 * @example generateWhatsAppLink("999888777", "Hola")
 *   -> "https://api.whatsapp.com/send?phone=51999888777&text=Hola" (phone)
 *   -> "https://web.whatsapp.com/send?phone=51999888777&text=Hola" (desktop)
 *
 * Not wa.me: on desktop its redirect to WhatsApp Web shows emojis as "�".
 */
export function generateWhatsAppLink(phone: string, message: string): string {
  const encodedMessage = encodeURIComponent(message);
  const base = isMobileDevice() ? WHATSAPP_SEND_URL : WHATSAPP_WEB_SEND_URL;
  return `${base}?phone=${toWhatsAppNumber(phone)}&text=${encodedMessage}`;
}

/**
 * Generate a direct WhatsApp link without message
 * @param phone - Phone number in any supported format
 * @returns Full WhatsApp URL
 */
export function generateDirectWhatsAppLink(phone: string): string {
  return `${WHATSAPP_API_BASE}/${toWhatsAppNumber(phone)}`;
}

// ============================================
// Message Templates
// ============================================

/**
 * Message thanking a customer for a payment the administrator confirmed.
 * One message covers every reservation paid, so it carries no reservation details.
 */
export function createPaymentThanksMessage(customerName: string): string {
  return `¡Hola ${customerName}! \u{1F3BE} Te escribimos del ${CLUB_NAME}. ¡Gracias por tu pago!`;
}

export type FollowUpTemplateId = 'unpaid' | 'rejected' | 'partial' | 'custom';

/** Ready-made texts for writing to a client about the payment of their reservations. */
export const FOLLOW_UP_TEMPLATES: ReadonlyArray<{ id: FollowUpTemplateId; label: string; text: string }> = [
  {
    id: 'unpaid',
    label: 'Recordatorio: a\u00fan no ha pagado',
    text: 'Te recordamos que a\u00fan no hemos recibido tu pago. Por favor sube tu comprobante en \u00abMis reservas\u00bb para regularizar las siguientes reservas:',
  },
  {
    id: 'rejected',
    label: 'Pago rechazado',
    text: 'No pudimos validar tu pago. Por favor revisa tu comprobante y vuelve a subirlo en \u00abMis reservas\u00bb para regularizar las siguientes reservas:',
  },
  {
    id: 'partial',
    label: 'Falta parte del pago',
    text: 'Hemos recibido tu pago, pero vemos que el monto es insuficiente. Por favor env\u00edanos el comprobante del saldo restante para regularizar las siguientes reservas:',
  },
  { id: 'custom', label: 'Mensaje propio', text: '' },
];

/** A reservation to mention in createPaymentFollowUpMessage. */
export interface FollowUpReservationInfo {
  courtName: string;
  /** DD/MM/AAAA */
  date: string;
  /** 24-hour start hour */
  hour: number;
  price: number;
}

/**
 * Message the administrator sends about the payment of some reservations of a client:
 * the greeting, the text (a template or their own) and the details of each reservation.
 */
export function createPaymentFollowUpMessage(
  customerName: string,
  body: string,
  reservations: FollowUpReservationInfo[]
): string {
  const text = body.trim();
  const greeting = `\u00a1Hola ${customerName}! \u{1F3BE} Te escribimos del ${CLUB_NAME}.${text ? ` ${text}` : ''}`;
  if (reservations.length === 0) return greeting;

  const details = reservations
    .map(
      (r) =>
        `\u{1F3DF}\uFE0F Cancha: ${r.courtName}\n\u{1F4C5} Fecha: ${r.date}\n\u{1F550} Hora: ${formatHourRange12(r.hour)}\n\u{1F4B0} Monto: S/ ${r.price.toFixed(2)}`
    )
    .join('\n\n');
  return `${greeting}\n\n${details}`;
}

/** A confirmed reservation to include in createConfirmedReservationsMessage. */
export interface ConfirmedReservationInfo {
  courtName: string;
  /** DD/MM/AAAA */
  date: string;
  /** 24-hour start hour */
  hour: number;
}

/**
 * Message telling a customer that their reservation(s) were confirmed.
 * Lists every reservation, one block of court / date / time each.
 */
export function createConfirmedReservationsMessage(
  customerName: string,
  reservations: ConfirmedReservationInfo[]
): string {
  const details = reservations
    .map(
      (r) =>
        `\u{1F3DF}\uFE0F Cancha: ${r.courtName}\n\u{1F4C5} Fecha: ${r.date}\n\u{1F550} Hora: ${formatHourRange12(r.hour)}`
    )
    .join('\n\n');
  const confirmed = reservations.length === 1 ? 'Tu reserva está confirmada' : 'Tus reservas están confirmadas';

  return `¡Hola ${customerName}! \u{1F3BE} Te escribimos del ${CLUB_NAME}. ${confirmed}:

${details}

¡Disfruta del tenis!`;
}
/** The reservation a client asks the club to cancel (see createCancellationRequestMessage). */
export interface CancellationRequestInfo {
  courtName: string;
  /** DD/MM/AAAA */
  date: string;
  /** 24-hour start hour */
  hour: number;
  price: number;
  /** Status the client sees ("Pagada", "Comprobante enviado", ...) */
  status: string;
}

/**
 * Message a client sends to the club asking to cancel one of their reservations.
 * The administrator decides, and cancels it from the calendar.
 */
export function createCancellationRequestMessage(
  customerName: string,
  r: CancellationRequestInfo
): string {
  return `¡Hola! Soy ${customerName} \u{1F3BE} y quiero solicitar la cancelación de mi reserva en el ${CLUB_NAME}:

\u{1F3DF}\uFE0F Cancha: ${r.courtName}
\u{1F4C5} Fecha: ${r.date}
\u{1F550} Hora: ${formatHourRange12(r.hour)}
\u{1F4B0} Monto: S/ ${r.price.toFixed(2)}
Estado: ${r.status}

¿Pueden cancelarla? Gracias.`;
}

// ============================================
// Helper Functions
// ============================================

/**
 * Check if a phone number is valid for WhatsApp API
 */
export function isValidWhatsAppNumber(phone: string): boolean {
  // Country code + number: 10 to 15 digits (E.164)
  const formatted = toWhatsAppNumber(phone);
  return formatted.length >= 10 && formatted.length <= 15;
}

// ============================================
// Constants Export
// ============================================

export { WHATSAPP_API_BASE, WHATSAPP_SEND_URL, WHATSAPP_WEB_SEND_URL, COUNTRY_CODE };