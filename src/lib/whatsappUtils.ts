// WhatsApp utility functions for the Tennis Court Reservation PWA
// Uses the wa.me API for generating WhatsApp links

import { getCountry, splitInternationalPhone } from './phone';

// ============================================
// Constants
// ============================================

const WHATSAPP_API_BASE = 'https://wa.me';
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
 * @example generateWhatsAppLink("999888777", "Hola") -> "https://wa.me/51999888777?text=Hola"
 */
export function generateWhatsAppLink(phone: string, message: string): string {
  const encodedMessage = encodeURIComponent(message);
  return `${WHATSAPP_API_BASE}/${toWhatsAppNumber(phone)}?text=${encodedMessage}`;
}

/**
 * Generate a direct WhatsApp link without message
 * @param phone - Phone number in any supported format
 * @returns Full WhatsApp URL
 */
export function generateDirectWhatsAppLink(phone: string): string {
  return `${WHATSAPP_API_BASE}/${toWhatsAppNumber(phone)}`;
}

/**
 * Generate WhatsApp link for customer support
 * @param phone - Support phone number
 * @param subject - Subject/topic of inquiry
 * @param description - Additional description
 * @returns Full WhatsApp URL with pre-filled message
 */
export function generateSupportLink(
  phone: string,
  subject: string,
  description?: string
): string {
  const message = `*Consulta: ${subject}*\n\n${description || 'Por favor, ingresa los detalles de tu consulta aqu\u00ed...'}`;
  return generateWhatsAppLink(phone, message);
}
// ============================================
// Message Templates
// ============================================

/**
 * Create a reservation confirmation message template
 * @param customerName - Customer's name
 * @param courtName - Court name (e.g., "Cancha 1")
 * @param date - Date in DD/MM/AAAA format
 * @param hour - Hour in 24-hour format (7-22)
 * @param price - Total price
 * @returns Formatted message string
 */
export function createReservationConfirmationMessage(
  customerName: string,
  courtName: string,
  date: string,
  hour: number,
  price: number
): string {
  const timeRange = formatHourRange12(hour);

  return `Hola ${customerName}, tu reserva ha sido confirmada:

🏟️ Cancha: ${courtName}
📅 Fecha: ${date}
🕐 Hora: ${timeRange}
💰 Precio: S/ ${price.toFixed(2)}

¡Te esperamos en la cancha!`;
}

/**
 * Create a reservation cancellation message
 * @param customerName - Customer's name
 * @param courtName - Court name
 * @param date - Date in DD/MM/AAAA format
 * @param hour - Hour in 24-hour format
 * @param reason - Cancellation reason
 * @returns Formatted message string
 */
export function createCancellationMessage(
  customerName: string,
  courtName: string,
  date: string,
  hour: number,
  reason: string
): string {
  const formattedHour = formatHourTo12Hour(hour);
  
  return `Hola ${customerName},

Lamentamos informarte que tu reserva ha sido cancelada:

🏟️ Cancha: ${courtName}
📅 Fecha: ${date}
🕐 Hora: ${formattedHour}

Motivo: ${reason}

Si tienes alguna consulta, por favor contacta al club.`;
}

/**
 * Create a payment reminder message
 * @param customerName - Customer's name
 * @param courtName - Court name
 * @param date - Date in DD/MM/AAAA format
 * @param hour - Hour in 24-hour format
 * @param price - Total price
 * @param yapeNumber - Yape number for payment
 * @returns Formatted message string
 */
export function createPaymentReminderMessage(
  customerName: string,
  courtName: string,
  date: string,
  hour: number,
  price: number,
  yapeNumber: string
): string {
  const formattedHour = formatHourTo12Hour(hour);
  
  return `Hola ${customerName},

Te recordamos que tu reserva está pendiente de pago:

🏟️ Cancha: ${courtName}
📅 Fecha: ${date}
🕐 Hora: ${formattedHour}
💰 Total a pagar: S/ ${price.toFixed(2)}

Datos de pago:
• Yape: ${formatPhoneForDisplay(yapeNumber)}

Por favor, envía tu comprobante de pago una vez realizado.`;
}

/**
 * Create a block slot notification message for admins
 * @param courtName - Court name
 * @param date - Date in DD/MM/AAAA format
 * @param hour - Hour in 24-hour format
 * @param reason - Block reason
 * @returns Formatted message string
 */
export function createBlockNotificationMessage(
  courtName: string,
  date: string,
  hour: number,
  reason: string
): string {
  const formattedHour = formatHourTo12Hour(hour);
  
  return `🔒 Bloqueo de Cancha

🏟️ Cancha: ${courtName}
📅 Fecha: ${date}
🕐 Hora: ${formattedHour}

Motivo: ${reason}`;
}

/**
 * Create a new reservation notification for admin
 * @param customerName - Customer name
 * @param courtName - Court name
 * @param date - Date in DD/MM/AAAA format
 * @param hour - Hour in 24-hour format
 * @param price - Total price
 * @param phone - Customer phone number
 * @returns Formatted message string
 */
export function createNewReservationNotification(
  customerName: string,
  courtName: string,
  date: string,
  hour: number,
  price: number,
  phone: string
): string {
  const formattedHour = formatHourTo12Hour(hour);
  
  return `📢 Nueva Solicitud de Reserva

👤 Cliente: ${customerName}
📞 Teléfono: ${formatPhoneForDisplay(phone)}
🏟️ Cancha: ${courtName}
📅 Fecha: ${date}
🕐 Hora: ${formattedHour}
💰 Precio: S/ ${price.toFixed(2)}

Por favor, revisar y confirmar o rechazar.`;
}

/**
 * Create a neutral message to contact a customer about their reservation
 * @param customerName - Customer's name
 * @param courtName - Court name
 * @param date - Date in DD/MM/AAAA format
 * @param hour - Hour in 24-hour format
 * @returns Formatted message string
 */
export function createReservationContactMessage(
  customerName: string,
  courtName: string,
  date: string,
  hour: number
): string {
  return `Hola ${customerName}, te escribimos del club sobre tu reserva:

\u{1F3DF}\uFE0F Cancha: ${courtName}
\u{1F4C5} Fecha: ${date}
\u{1F550} Hora: ${formatHourRange12(hour)}`;
}

/**
 * Message thanking a customer for a payment the administrator confirmed.
 * One message covers every reservation paid, so it carries no reservation details.
 */
export function createPaymentThanksMessage(customerName: string): string {
  return `¡Hola ${customerName}! \u{1F3BE} Te escribimos del Club de Tenis Leoncio Prado. ¡Gracias por tu pago!`;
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
  const greeting = `\u00a1Hola ${customerName}! \u{1F3BE} Te escribimos del Club de Tenis Leoncio Prado.${text ? ` ${text}` : ''}`;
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

  return `¡Hola ${customerName}! \u{1F3BE} Te escribimos del Club de Tenis Leoncio Prado. ${confirmed}:

${details}

¡Disfruta del tenis!`;
}
// ============================================
// Helper Functions
// ============================================

/**
 * Hour slot as a 12-hour range: 14 -> "2:00 - 3:00 PM", 11 -> "11:00 AM - 12:00 PM"
 */
function formatHourRange12(hour: number): string {
  const start = hour % 12 || 12;
  const end = (hour + 1) % 12 || 12;
  const startPeriod = hour % 24 >= 12 ? 'PM' : 'AM';
  const endPeriod = (hour + 1) % 24 >= 12 ? 'PM' : 'AM';
  return startPeriod === endPeriod
    ? `${start}:00 - ${end}:00 ${startPeriod}`
    : `${start}:00 ${startPeriod} - ${end}:00 ${endPeriod}`;
}
/**
 * Format hour to 12-hour format
 */
function formatHourTo12Hour(hour: number): string {
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:00 ${ampm}`;
}

/**
 * Check if a phone number is valid for WhatsApp API
 */
export function isValidWhatsAppNumber(phone: string): boolean {
  // Country code + number: 10 to 15 digits (E.164)
  const formatted = toWhatsAppNumber(phone);
  return formatted.length >= 10 && formatted.length <= 15;
}

/**
 * Create a WhatsApp link for sending reservation voucher
 * @param adminPhone - Admin phone number
 * @param customerName - Customer name
 * @param date - Reservation date
 * @param courtName - Court name
 * @returns WhatsApp link for sending voucher
 */
export function createVoucherUploadLink(
  adminPhone: string,
  customerName: string,
  date: string,
  courtName: string
): string {
  const message = `📤 Envío de Comprobante de Pago

👤 Cliente: ${customerName}
📅 Fecha de reserva: ${date}
🏟️ Cancha: ${courtName}

Por favor, adjunta tu comprobante de pago (foto del comprobante Yape/Plin).`;
  return generateWhatsAppLink(adminPhone, message);
}

// ============================================
// Constants Export
// ============================================

export { WHATSAPP_API_BASE, COUNTRY_CODE };