// ============================================
// Phone numbers with country code (WhatsApp)
// ============================================

export interface Country {
  /** ISO 3166-1 alpha-2 */
  iso: string;
  name: string;
  /** International dialing code, without "+" */
  dial: string;
}

export const DEFAULT_COUNTRY_ISO = 'PE';

/** Peru first (default), then the rest alphabetically. */
export const COUNTRIES: Country[] = [
  { iso: 'PE', name: 'Per\u00fa', dial: '51' },
  { iso: 'AR', name: 'Argentina', dial: '54' },
  { iso: 'BO', name: 'Bolivia', dial: '591' },
  { iso: 'BR', name: 'Brasil', dial: '55' },
  { iso: 'CL', name: 'Chile', dial: '56' },
  { iso: 'CO', name: 'Colombia', dial: '57' },
  { iso: 'CR', name: 'Costa Rica', dial: '506' },
  { iso: 'EC', name: 'Ecuador', dial: '593' },
  { iso: 'SV', name: 'El Salvador', dial: '503' },
  { iso: 'ES', name: 'Espa\u00f1a', dial: '34' },
  { iso: 'US', name: 'Estados Unidos', dial: '1' },
  { iso: 'GT', name: 'Guatemala', dial: '502' },
  { iso: 'HN', name: 'Honduras', dial: '504' },
  { iso: 'MX', name: 'M\u00e9xico', dial: '52' },
  { iso: 'NI', name: 'Nicaragua', dial: '505' },
  { iso: 'PA', name: 'Panam\u00e1', dial: '507' },
  { iso: 'PY', name: 'Paraguay', dial: '595' },
  { iso: 'UY', name: 'Uruguay', dial: '598' },
  { iso: 'VE', name: 'Venezuela', dial: '58' },
];

export const getCountry = (iso: string): Country =>
  COUNTRIES.find((c) => c.iso === iso) ?? COUNTRIES[0];

const PERU_MOBILE = /^9\d{8}$/;
const GENERIC_NUMBER = /^\d{6,14}$/;

/** Max digits the national number can have (used to limit the input). */
export const maxLocalDigits = (iso: string): number => (iso === 'PE' ? 9 : 14);

/** Digits only; for non-Peruvian numbers also drops the national trunk "0". */
export function normalizeLocalNumber(iso: string, input: string): string {
  const digits = input.replace(/\D/g, '');
  return iso === 'PE' ? digits : digits.replace(/^0+/, '');
}

/** Returns an error message in Spanish, or null when the number is valid. */
export function validateLocalNumber(iso: string, input: string): string | null {
  const number = normalizeLocalNumber(iso, input);
  if (!number) return 'Ingresa tu n\u00famero de WhatsApp.';
  if (iso === 'PE') {
    return PERU_MOBILE.test(number)
      ? null
      : 'Ingresa 9 d\u00edgitos que empiecen con 9 (ej: 987654321).';
  }
  return GENERIC_NUMBER.test(number) ? null : 'Ingresa entre 6 y 14 d\u00edgitos.';
}

/** "+51987654321" - the format stored in reservations.customer_phone. */
export function buildInternationalPhone(iso: string, input: string): string {
  return `+${getCountry(iso).dial}${normalizeLocalNumber(iso, input)}`;
}

/**
 * Splits a stored phone back into country + national number.
 * Accepts "+51987654321" and legacy bare Peruvian numbers ("987654321").
 */
export function splitInternationalPhone(
  stored: string
): { iso: string; number: string } | null {
  const cleaned = stored.replace(/[^\d+]/g, '');
  if (PERU_MOBILE.test(cleaned)) return { iso: 'PE', number: cleaned };
  if (!cleaned.startsWith('+')) return null;

  const rest = cleaned.slice(1);
  const match = [...COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => rest.startsWith(c.dial) && rest.length > c.dial.length);
  return match ? { iso: match.iso, number: rest.slice(match.dial.length) } : null;
}