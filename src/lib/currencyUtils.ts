// Currency utility functions for Peruvian Soles (PEN)
// Used throughout the Tennis Court Reservation PWA

// ============================================
// Constants
// ============================================

const PEN_CURRENCY = 'PEN';
const PEN_LOCALE = 'es-PE';
const MIN_PRICE = 0;
const MAX_PRICE = 999999.99;

// ============================================
// Formatting Functions
// ============================================

/**
 * Format a price to Peruvian Soles format
 * Example: 50 → "S/ 50.00"
 */
export function formatPriceToPEN(price: number): string {
  return new Intl.NumberFormat(PEN_LOCALE, {
    style: 'currency',
    currency: PEN_CURRENCY,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(price);
}

/**
 * Format a price without currency symbol
 * Example: 50 → "50.00"
 */
export function formatPrice(price: number): string {
  return new Intl.NumberFormat(PEN_LOCALE, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(price);
}

/**
 * Format price for compact display
 * Example: 5000 → "S/ 5,000"
 */
export function formatPriceCompact(price: number): string {
  return new Intl.NumberFormat(PEN_LOCALE, {
    style: 'currency',
    currency: PEN_CURRENCY,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
    notation: 'compact' as const,
  }).format(price);
}

/**
 * Format price for input fields (Spanish format)
 * Includes the S/ symbol at the beginning
 */
export function formatPriceForInput(price: number): string {
  return `S/ ${formatPrice(price)}`;
}

// ============================================
// Parsing Functions
// ============================================

/**
 * Parse currency input string to number
 * Handles various input formats: "S/ 50.00", "50", "50.00", "1,234.56"
 * Returns 0 for invalid input
 */
export function parseCurrencyInput(input: string): number {
  // Remove common currency symbols and formatting
  const cleaned = input
    .replace(/[S/\s]/g, '')       // Remove S/, /, and whitespace
    .replace(/[^\d.,]/g, '')      // Remove non-digit characters except . and ,
    .replace(/,/g, '.');          // Replace comma with period for Spanish formatting
  
  // Handle multiple periods ( Spanish thousand separators )
  const parts = cleaned.split('.');
  if (parts.length > 2) {
    // Keep only the first part and rest as decimal
    const integerPart = parts[0];
    const decimalPart = parts.slice(1).join('');
    const normalized = `${integerPart}.${decimalPart}`;
    const parsed = parseFloat(normalized);
    return isNaN(parsed) ? 0 : parsed;
  }
  
  const parsed = parseFloat(cleaned);
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Parse price from database or API response
 */
export function parsePriceFromDatabase(value: string | number | null | undefined): number {
  if (value === null || value === undefined) {
    return 0;
  }
  if (typeof value === 'number') {
    return value;
  }
  return parseFloat(value) || 0;
}

// ============================================
// Validation Functions
// ============================================

/**
 * Check if a price is valid (positive number)
 * @param price - The price to validate
 * @returns true if price is greater than 0
 */
export function isValidPrice(price: number): boolean {
  return typeof price === 'number' && !isNaN(price) && price > MIN_PRICE && price <= MAX_PRICE;
}

/**
 * Check if a price is within acceptable range
 */
export function isPriceInRange(price: number, min: number = MIN_PRICE, max: number = MAX_PRICE): boolean {
  return typeof price === 'number' && !isNaN(price) && price >= min && price <= max;
}

/**
 * Validate currency input string
 * Returns error message or null if valid
 */
export function validateCurrencyInput(input: string): string | null {
  if (!input.trim()) {
    return null; // Empty is valid (will be handled by required validation)
  }
  
  const parsed = parseCurrencyInput(input);
  if (parsed <= 0) {
    return 'El precio debe ser mayor a 0';
  }
  if (parsed > MAX_PRICE) {
    return `El precio no puede exceder S/ ${MAX_PRICE.toFixed(2)}`;
  }
  
  return null;
}

// ============================================
// Calculation Functions
// ============================================

/**
 * Calculate total price based on hourly rate
 * @param hourlyRate - Price per hour
 * @param hours - Number of hours (default: 1)
 * @returns Total price
 */
export function calculateTotalPrice(hourlyRate: number, hours: number = 1): number {
  const total = hourlyRate * hours;
  return roundToTwoDecimals(total);
}

/**
 * Calculate price for multiple slots at different rates
 * @param slots - Array of { hour, price }
 * @returns Total price for all slots
 */
export function calculateMultiSlotPrice(slots: { price: number }[]): number {
  const total = slots.reduce((sum, slot) => sum + slot.price, 0);
  return roundToTwoDecimals(total);
}

/**
 * Round a number to 2 decimal places
 */
export function roundToTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Format price difference (positive/negative)
 * Example: 10 → "+S/ 10.00", -10 → "-S/ 10.00"
 */
export function formatPriceDifference(price: number): string {
  const formatted = formatPrice(Math.abs(price));
  const sign = price >= 0 ? '+' : '-';
  return `${sign}S/ ${formatted}`;
}

// ============================================
// Price Comparison Functions
// ============================================

/**
 * Calculate discount percentage
 * @param originalPrice - Original price before discount
 * @param discountedPrice - Price after discount
 * @returns Discount percentage (0-100)
 */
export function calculateDiscountPercentage(originalPrice: number, discountedPrice: number): number {
  if (originalPrice <= 0) return 0;
  const discount = ((originalPrice - discountedPrice) / originalPrice) * 100;
  return Math.round(discount);
}

/**
 * Calculate discounted price
 * @param originalPrice - Original price
 * @param discountPercent - Discount percentage (0-100)
 * @returns Discounted price
 */
export function applyDiscount(originalPrice: number, discountPercent: number): number {
  const discountAmount = (originalPrice * discountPercent) / 100;
  return roundToTwoDecimals(originalPrice - discountAmount);
}

// ============================================
// Type Guards
// ============================================

/**
 * Type guard to check if a value is a valid price
 */
export function isPrice(value: unknown): value is number {
  return typeof value === 'number' && !isNaN(value) && isFinite(value);
}

// ============================================
// Constants Export
// ============================================

export { PEN_CURRENCY, PEN_LOCALE, MIN_PRICE, MAX_PRICE };