// WhatsApp utility functions for the Tennis Court Reservation PWA
// Uses the wa.me API for generating WhatsApp links

// ============================================
// Constants
// ============================================

const WHATSAPP_API_BASE = 'https://wa.me';
const COUNTRY_CODE = '51'; // Peru

// ============================================
// Phone Number Formatting
// ============================================

/**
 * Format a phone number for WhatsApp API
 * Removes all non-numeric characters and handles country code
 * @param phone - Phone number in any format
 * @returns Formatted phone number without country code prefix
 * @example "51 999 888 777" → "999888777"
 * @example "+51999888777" → "999888777"
 * @example "999-888-777" → "999888777"
 */
export function formatPhoneForWhatsApp(phone: string): string {
  // Remove all non-digit characters
  const cleaned = phone.replace(/\D/g, '');
  
  // Remove country code if present
  if (cleaned.startsWith(COUNTRY_CODE)) {
    return cleaned.substring(COUNTRY_CODE.length);
  }
  
  return cleaned;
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

/**
 * Format phone number for display in Peru
 * @param phone - Phone number in any format
 * @returns Formatted phone like "999 888 777"
 */
export function formatPhoneForDisplay(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  
  if (cleaned.length === 9) {
    return `${cleaned.slice(0, 3)} ${cleaned.slice(3, 6)} ${cleaned.slice(6, 9)}`;
  }
  
  if (cleaned.length === 11 && cleaned.startsWith(COUNTRY_CODE)) {
    const number = cleaned.substring(COUNTRY_CODE.length);
    return `${number.slice(0, 3)} ${number.slice(3, 6)} ${number.slice(6, 9)}`;
  }
  
  return phone;
}

/**
 * Add country code to a phone number if not present
 * @param phone - Phone number
 * @returns Phone number with country code
 */
export function addCountryCode(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  
  if (cleaned.startsWith(COUNTRY_CODE)) {
    return cleaned;
  }
  
  return `${COUNTRY_CODE}${cleaned}`;
}

// ============================================
// WhatsApp Link Generation
// ============================================

/**
 * Generate a WhatsApp link with pre-filled message
 * @param phone - Phone number in any format
 * @param message - Message to pre-fill
 * @returns Full WhatsApp URL
 * @example generateWhatsAppLink("999888777", "Hola") → "https://wa.me/999888777?text=Hola"
 */
export function generateWhatsAppLink(phone: string, message: string): string {
  const formattedPhone = formatPhoneForWhatsApp(phone);
  const encodedMessage = encodeURIComponent(message);
  return `${WHATSAPP_API_BASE}/${formattedPhone}?text=${encodedMessage}`;
}

/**
 * Generate a direct WhatsApp link without message
 * @param phone - Phone number in any format
 * @returns Full WhatsApp URL
 */
export function generateDirectWhatsAppLink(phone: string): string {
  const formattedPhone = formatPhoneForWhatsApp(phone);
  return `${WHATSAPP_API_BASE}/${formattedPhone}`;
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
  const message = `*Consulta: ${subject}*\n\n${description || 'Por favor, ingresa los detalles de tu consulta aquí...'}`;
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
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;
  const endHour = displayHour + 1;
  
  return `Hola ${customerName}, tu reserva ha sido confirmada:

🏟️ Cancha: ${courtName}
📅 Fecha: ${date}
🕐 Hora: ${displayHour}:00 - ${endHour}:00 ${ampm}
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

Por favor, envía tu voucher de pago una vez realizado.`;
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

// ============================================
// Helper Functions
// ============================================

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
  const cleaned = phone.replace(/\D/g, '');
  // WhatsApp numbers must be 10-15 digits after country code removal
  const formatted = formatPhoneForWhatsApp(phone);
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
  const message = `📤 Envío de Voucher de Pago

👤 Cliente: ${customerName}
📅 Fecha de reserva: ${date}
🏟️ Cancha: ${courtName}

Por favor, adjunta tu comprobante de pago (foto del voucher Yape/Plin).`;
  return generateWhatsAppLink(adminPhone, message);
}

// ============================================
// Constants Export
// ============================================

export { WHATSAPP_API_BASE, COUNTRY_CODE };