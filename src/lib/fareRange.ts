// Fare range lookup utilities for tennis court pricing
// Used for determining hourly rates based on time of day

import { FareRange } from '../types';

// ============================================
// Constants
// ============================================

const DEFAULT_PRICE = 80.00;
const MIN_HOUR = 0;
const MAX_HOUR = 23;

// ============================================
// Type Definitions (local, extended from FareRange)
// ============================================

/**
 * Fare range with court-specific pricing
 * court_id: null means applies to all courts
 * court_id: number means applies to specific court only
 */
export interface FareRangeLookup {
  id: number;
  court_id: number | null;
  start_hour: number;
  end_hour: number;
  price_per_hour: number;
  is_active: boolean;
}

// ============================================
// Helper Functions
// ============================================

/**
 * Check if an hour is within a fare range's time window
 * Uses half-open interval: [start_hour, end_hour)
 */
function isHourInRange(hour: number, startHour: number, endHour: number): boolean {
  return hour >= startHour && hour < endHour;
}

/**
 * Validate hour is within valid range (0-23)
 */
function isValidHour(hour: number): boolean {
  return Number.isInteger(hour) && hour >= MIN_HOUR && hour <= MAX_HOUR;
}

/**
 * Filter active fare ranges only
 */
function getActiveFareRanges(fareRanges: FareRangeLookup[]): FareRangeLookup[] {
  return fareRanges.filter(fr => fr.is_active);
}

// ============================================
// Core Lookup Functions
// ============================================

/**
 * Find the fare range that applies to a specific hour and court
 * 
 * Priority order:
 * 1. Find range where court_id matches AND hour is in range
 * 2. Find range where court_id is null (applies to all) AND hour is in range
 * 3. Return null if no match found
 * 
 * @param hour - Hour of the day (0-23)
 * @param courtId - Court ID (1 or 2), or null for default
 * @param fareRanges - Array of fare ranges to search
 * @returns Matching fare range or null
 */
export function findFareRange(
  hour: number,
  courtId: number | null,
  fareRanges: FareRangeLookup[]
): FareRangeLookup | null {
  // Validate hour
  if (!isValidHour(hour)) {
    return null;
  }

  // Filter to active ranges only
  const activeRanges = getActiveFareRanges(fareRanges);

  // Priority 1: Find court-specific range
  // Only consider court_id !== null for this search
  if (courtId !== null) {
    const courtSpecificRange = activeRanges.find(fr => {
      return fr.court_id === courtId && isHourInRange(hour, fr.start_hour, fr.end_hour);
    });
    
    if (courtSpecificRange) {
      return courtSpecificRange;
    }
  }

  // Priority 2: Find default range (court_id === null)
  const defaultRange = activeRanges.find(fr => {
    return fr.court_id === null && isHourInRange(hour, fr.start_hour, fr.end_hour);
  });

  return defaultRange || null;
}

/**
 * Get the price for a specific hour and court
 * 
 * @param hour - Hour of the day (0-23)
 * @param courtId - Court ID (1 or 2), or null for default
 * @param fareRanges - Array of fare ranges to search
 * @param defaultPrice - Default price if no range matches (default: S/. 80.00)
 * @returns Price per hour
 */
export function getPriceForHour(
  hour: number,
  courtId: number | null,
  fareRanges: FareRangeLookup[],
  defaultPrice: number = DEFAULT_PRICE
): number {
  // Handle empty fare ranges
  if (!fareRanges || fareRanges.length === 0) {
    return defaultPrice;
  }

  const matchingRange = findFareRange(hour, courtId, fareRanges);

  if (matchingRange) {
    return matchingRange.price_per_hour;
  }

  return defaultPrice;
}

// ============================================
// Extended Utility Functions
// ============================================

/**
 * Get prices for a range of hours (for multi-hour reservations)
 * 
 * @param startHour - Starting hour
 * @param endHour - Ending hour (exclusive)
 * @param courtId - Court ID
 * @param fareRanges - Array of fare ranges
 * @param defaultPrice - Default price if no range matches
 * @returns Array of { hour, price }
 */
export function getPricesForHourRange(
  startHour: number,
  endHour: number,
  courtId: number | null,
  fareRanges: FareRangeLookup[],
  defaultPrice: number = DEFAULT_PRICE
): { hour: number; price: number }[] {
  const prices: { hour: number; price: number }[] = [];

  for (let hour = startHour; hour < endHour; hour++) {
    prices.push({
      hour,
      price: getPriceForHour(hour, courtId, fareRanges, defaultPrice)
    });
  }

  return prices;
}

/**
 * Calculate total price for a multi-hour reservation
 * 
 * @param startHour - Starting hour
 * @param endHour - Ending hour (exclusive)
 * @param courtId - Court ID
 * @param fareRanges - Array of fare ranges
 * @param defaultPrice - Default price if no range matches
 * @returns Total price for the reservation
 */
export function calculateReservationPrice(
  startHour: number,
  endHour: number,
  courtId: number | null,
  fareRanges: FareRangeLookup[],
  defaultPrice: number = DEFAULT_PRICE
): number {
  const prices = getPricesForHourRange(startHour, endHour, courtId, fareRanges, defaultPrice);
  const total = prices.reduce((sum, p) => sum + p.price, 0);
  return Math.round(total * 100) / 100;
}

/**
 * Check if a fare range overlaps with another (for validation)
 * 
 * @param range1 - First fare range
 * @param range2 - Second fare range
 * @param sameCourtOnly - Only check overlap if both apply to same court (default: true)
 * @returns true if ranges overlap
 */
export function doFareRangesOverlap(
  range1: FareRangeLookup,
  range2: FareRangeLookup,
  sameCourtOnly: boolean = true
): boolean {
  // If checking same court only and courts differ, no overlap
  if (sameCourtOnly && range1.court_id !== range2.court_id) {
    return false;
  }

  // Check if time ranges overlap using half-open interval
  const range1Start = range1.start_hour;
  const range1End = range1.end_hour;
  const range2Start = range2.start_hour;
  const range2End = range2.end_hour;

  return range1Start < range2End && range2Start < range1End;
}

/**
 * Find overlapping fare ranges for a given range
 * 
 * @param newRange - The fare range to check
 * @param existingRanges - Array of existing fare ranges
 * @returns Array of overlapping ranges
 */
export function findOverlappingFareRanges(
  newRange: FareRangeLookup,
  existingRanges: FareRangeLookup[]
): FareRangeLookup[] {
  return existingRanges.filter(existing => doFareRangesOverlap(newRange, existing));
}

/**
 * Convert database FareRange to FareRangeLookup format
 */
export function toFareRangeLookup(fareRange: {
  id: number;
  start_hour: number;
  end_hour: number;
  price: number;
  court_id: number | null;
  is_active?: boolean;
}): FareRangeLookup {
  return {
    id: fareRange.id,
    start_hour: fareRange.start_hour,
    end_hour: fareRange.end_hour,
    price_per_hour: fareRange.price,
    court_id: fareRange.court_id,
    is_active: fareRange.is_active ?? true
  };
}

/**
 * Convert array of database FareRange to FareRangeLookup format
 */
export function toFareRangeLookupArray(
  fareRanges: {
    id: number;
    start_hour: number;
    end_hour: number;
    price: number;
    court_id: number | null;
    is_active?: boolean;
  }[]
): FareRangeLookup[] {
  return fareRanges.map(toFareRangeLookup);
}

// ============================================
// Validation Functions
// ============================================

/**
 * Validate fare range input
 * Returns error message or null if valid
 */
export function validateFareRangeInput(input: {
  start_hour: number;
  end_hour: number;
  price: number;
  court_id?: number | null;
}): string | null {
  if (!Number.isInteger(input.start_hour) || input.start_hour < MIN_HOUR || input.start_hour > MAX_HOUR) {
    return `La hora de inicio debe ser un número entero entre ${MIN_HOUR} y ${MAX_HOUR}`;
  }

  if (!Number.isInteger(input.end_hour) || input.end_hour < MIN_HOUR || input.end_hour > MAX_HOUR) {
    return `La hora de fin debe ser un número entero entre ${MIN_HOUR} y ${MAX_HOUR}`;
  }

  if (input.start_hour >= input.end_hour) {
    return 'La hora de inicio debe ser menor que la hora de fin';
  }

  if (typeof input.price !== 'number' || isNaN(input.price) || input.price <= 0) {
    return 'El precio debe ser un número mayor a 0';
  }

  if (input.price > 999999.99) {
    return 'El precio no puede exceder S/ 999,999.99';
  }

  return null;
}

/**
 * Check if there are overlapping active fare ranges for a court
 */
export function hasOverlappingFareRanges(
  courtId: number | null,
  fareRanges: FareRangeLookup[]
): boolean {
  const courtSpecific = courtId === null 
    ? fareRanges 
    : fareRanges.filter(fr => fr.court_id === null || fr.court_id === courtId);
  
  const active = getActiveFareRanges(courtSpecific);

  for (let i = 0; i < active.length; i++) {
    for (let j = i + 1; j < active.length; j++) {
      if (doFareRangesOverlap(active[i], active[j], false)) {
        return true;
      }
    }
  }

  return false;
}

// ============================================
// Constants Export
// ============================================

export { DEFAULT_PRICE, MIN_HOUR, MAX_HOUR };