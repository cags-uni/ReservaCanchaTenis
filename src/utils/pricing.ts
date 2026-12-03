import type { FareRange } from '@/types';

// ============================================
// Interfaces
// ============================================

export interface ReservationDetails {
  startHour: number;
  endHour: number;
  courtId: number;
}

export interface HourBreakdown {
  hour: number;
  rate: number;
  subtotal: number;
}

export interface PriceBreakdown {
  breakdown: HourBreakdown[];
  total: number;
}

// ============================================
// Constants
// ============================================

const DEFAULT_DEPOSIT_PERCENTAGE = 50;

/**
 * Calculate the price for a single hour slot
 * Handles court-specific and global fare ranges
 */
export function calculateHourPrice(
  hour: number,
  courtId: number,
  fareRanges: FareRange[]
): number {
  if (!fareRanges || fareRanges.length === 0) {
    return 0;
  }

  // First try to find a court-specific fare (for this specific court)
  const courtRange = fareRanges.find(
    (r) =>
      r.court_id === courtId &&
      hour >= r.start_hour &&
      hour < r.end_hour &&
      r.is_active
  );

  if (courtRange) {
    return courtRange.price;
  }

  // Fall back to global fare (applies to all courts)
  const globalRange = fareRanges.find(
    (r) =>
      r.court_id === null &&
      hour >= r.start_hour &&
      hour < r.end_hour &&
      r.is_active
  );

  return globalRange?.price || 0;
}

/**
 * Calculate total price for a reservation
 * Handles different rates for different hours
 */
export function calculateReservationPrice(
  details: ReservationDetails,
  fareRanges: FareRange[]
): PriceBreakdown {
  const { startHour, endHour, courtId } = details;
  const breakdown: HourBreakdown[] = [];
  let total = 0;

  // Iterate through each hour of the reservation
  for (let hour = startHour; hour < endHour; hour++) {
    const rate = calculateHourPrice(hour, courtId, fareRanges);
    const subtotal = rate;

    breakdown.push({
      hour,
      rate,
      subtotal
    });

    total += subtotal;
  }

  return {
    breakdown,
    total: Math.round(total * 100) / 100
  };
}

/**
 * Calculate deposit amount
 * @param totalPrice - The total reservation price
 * @param depositPercentage - Percentage of total to use as deposit (default: 50)
 * @returns Deposit amount
 */
export function calculateDeposit(
  totalPrice: number,
  depositPercentage: number = DEFAULT_DEPOSIT_PERCENTAGE
): number {
  const deposit = (totalPrice * depositPercentage) / 100;
  return Math.round(deposit * 100) / 100;
}

/**
 * Format price to PEN currency format
 * Example: 80 → "S/ 80.00"
 */
export function formatPriceToPEN(price: number): string {
  const formatted = new Intl.NumberFormat('es-PE', {
    style: 'currency',
    currency: 'PEN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(price);
  // Replace non-breaking space with regular space for consistency
  return formatted.replace(/\u00A0/g, ' ');
}

/**
 * Format price with just the number (no currency symbol)
 * Example: 80 → "80.00"
 */
export function formatPriceNumber(price: number): string {
  return new Intl.NumberFormat('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(price);
}

// ============================================
// Default export with all functions
// ============================================

export default {
  calculateHourPrice,
  calculateReservationPrice,
  calculateDeposit,
  formatPriceToPEN,
  formatPriceNumber
};