// Date utility functions for the Tennis Court Reservation PWA
// All dates use Lima, Peru timezone (America/Lima)

// ============================================
// Constants
// ============================================

const LIMA_TIMEZONE = 'America/Lima';
const DEFAULT_OPENING_HOUR = 7;
const DEFAULT_CLOSING_HOUR = 22;

// ============================================
// Type Definitions
// ============================================

export interface LocalDateTime {
  date: string;      // YYYY-MM-DD
  time: string;      // HH:mm
  isoString: string; // ISO 8601 with timezone
}

// ============================================
// Date Formatting Functions
// ============================================

/**
 * Format a date to DD/MM/AAAA format (Spanish format)
 * Example: 2024-01-15 → 15/01/2024
 */
export function formatDateToDD_MM_AAAA(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date + 'T00:00:00') : date;
  return d.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: LIMA_TIMEZONE
  });
}

/**
 * Format a date to ISO YYYY-MM-DD format
 */
export function formatDateToISO(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date + 'T00:00:00') : date;
  return d.toLocaleDateString('en-CA', {
    timeZone: LIMA_TIMEZONE
  });
}

/**
 * Format hour to 12-hour format with AM/PM
 * Example: 14 → 2:00 PM
 */
export function formatHourTo12Hour(hour: number): string {
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:00 ${ampm}`;
}

/**
 * Format hour to 12-hour format with minutes and AM/PM
 * Example: 14:30 → 2:30 PM
 */
export function formatTimeTo12Hour(hour: number, minute: number = 0): string {
  const ampm = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute.toString().padStart(2, '0')} ${ampm}`;
}

/**
 * Hour slot as a 12-hour range: 14 -> "2:00 - 3:00 PM", 11 -> "11:00 AM - 12:00 PM"
 */
export function formatHourRange12(hour: number): string {
  const start = hour % 12 || 12;
  const end = (hour + 1) % 12 || 12;
  const startPeriod = hour % 24 >= 12 ? 'PM' : 'AM';
  const endPeriod = (hour + 1) % 24 >= 12 ? 'PM' : 'AM';
  return startPeriod === endPeriod
    ? `${start}:00 - ${end}:00 ${startPeriod}`
    : `${start}:00 ${startPeriod} - ${end}:00 ${endPeriod}`;
}

/**
 * Format time slot range for display
 * Example: 14 → 14:00 - 15:00
 */
export function formatTimeSlotRange(hour: number): string {
  return `${hour.toString().padStart(2, '0')}:00 - ${(hour + 1).toString().padStart(2, '0')}:00`;
}

/**
 * Format date and time for display
 * Example: 2024-01-15, 14:00 → Martes 15 de Enero de 2024, 2:00 PM
 */
export function formatDateTimeFull(date: string | Date, hour: number): string {
  const d = typeof date === 'string' ? new Date(date + 'T00:00:00') : date;
  const dayName = d.toLocaleDateString('es-PE', { weekday: 'long', timeZone: LIMA_TIMEZONE });
  const formattedDate = formatDateToDD_MM_AAAA(d);
  const formattedTime = formatHourTo12Hour(hour);
  return `${capitalizeFirst(dayName)} ${formattedDate}, ${formattedTime}`;
}

// ============================================
// Time Zone Conversion Functions
// ============================================

/**
 * Convert a local date string to UTC ISO string
 * Used when storing dates in the database
 */
export function localToUtc(date: string | Date, time: string = '00:00'): string {
  const localDate = typeof date === 'string' ? new Date(`${date}T${time}:00`) : date;
  return localDate.toISOString();
}

/**
 * Convert a UTC ISO string to local Lima time
 * Returns the date and time components in Lima timezone
 */
export function utcToLocal(utcString: string): LocalDateTime {
  const utcDate = new Date(utcString);
  const limaDate = new Date(utcDate.toLocaleString('en-US', { timeZone: LIMA_TIMEZONE }));
  
  return {
    date: limaDate.toLocaleDateString('en-CA', { timeZone: LIMA_TIMEZONE }),
    time: limaDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: LIMA_TIMEZONE }),
    isoString: limaDate.toISOString()
  };
}

/**
 * Parse a "YYYY-MM-DD" string as a LOCAL date (midnight, local time).
 * new Date("2026-06-17") reads it as UTC midnight, which is the previous day
 * in Lima, so dates coming from the database must not be parsed that way.
 */
export function parseLocalDate(dateString: string): Date {
  const [year, month, day] = dateString.slice(0, 10).split('-').map(Number);
  return new Date(year, month - 1, day);
}

/**
 * Get the current date in Lima timezone as YYYY-MM-DD
 */
export function getTodayInLima(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: LIMA_TIMEZONE });
}

/**
 * Get the current hour in Lima timezone (24-hour format)
 */
export function getCurrentHourInLima(): number {
  return parseInt(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', hour12: false, timeZone: LIMA_TIMEZONE }));
}

// ============================================
// Date Validation Functions
// ============================================

/**
 * Check if a date is not in the past (same day or future is valid)
 * @param dateString - Date in YYYY-MM-DD format
 * @returns true if date is today or in the future
 */
export function isDateNotInPast(dateString: string): boolean {
  const today = getTodayInLima();
  return dateString >= today;
}

/**
 * Check if a date is today in Lima timezone
 */
export function isToday(dateString: string): boolean {
  const today = getTodayInLima();
  return dateString === today;
}

/**
 * Check if a reservation is in the past (cannot be booked)
 * @param dateString - Date in YYYY-MM-DD format
 * @param hour - Hour in 24-hour format (7-22)
 * @returns true if the slot is in the past
 */
export function isSlotInPast(dateString: string, hour: number): boolean {
  const today = getTodayInLima();
  
  // If date is in the future, slot is not in past
  if (dateString > today) {
    return false;
  }
  
  // If date is today, check the hour
  if (dateString === today) {
    const currentHour = getCurrentHourInLima();
    return hour <= currentHour;
  }
  
  // Date is in the past
  return true;
}

/**
 * Validate that a date is valid and in the correct format
 */
export function isValidDate(dateString: string): boolean {
  const regex = /^\d{4}-\d{2}-\d{2}$/;
  if (!regex.test(dateString)) {
    return false;
  }
  const date = new Date(dateString + 'T00:00:00');
  return date instanceof Date && !isNaN(date.getTime());
}

/**
 * Validate that an hour is within operating hours (7-22)
 */
export function isValidHour(hour: number, openingHour: number = DEFAULT_OPENING_HOUR, closingHour: number = DEFAULT_CLOSING_HOUR): boolean {
  return hour >= openingHour && hour < closingHour;
}

// ============================================
// Time Slot Calculation Functions
// ============================================

/**
 * Get array of available time slots based on opening and closing hours
 * @param openingHour - Opening hour (default: 7)
 * @param closingHour - Closing hour (default: 22)
 * @returns Array of hours from opening to closing-1
 */
export function getTimeSlots(openingHour: number = DEFAULT_OPENING_HOUR, closingHour: number = DEFAULT_CLOSING_HOUR): number[] {
  const slots: number[] = [];
  for (let hour = openingHour; hour < closingHour; hour++) {
    slots.push(hour);
  }
  return slots;
}

/**
 * Get the number of available slots for a given date range
 */
export function getAvailableSlotsCount(openingHour: number = DEFAULT_OPENING_HOUR, closingHour: number = DEFAULT_CLOSING_HOUR): number {
  return closingHour - openingHour;
}

/**
 * Get the hour index for a time slot (0-based index from opening hour)
 */
export function getSlotIndex(hour: number, openingHour: number = DEFAULT_OPENING_HOUR): number {
  return hour - openingHour;
}

/**
 * Get the hour for a given slot index
 */
export function getHourFromIndex(index: number, openingHour: number = DEFAULT_OPENING_HOUR): number {
  return openingHour + index;
}

// ============================================
// Calendar Navigation Functions
// ============================================

/**
 * Get month name in Spanish
 */
export function getMonthName(date: Date): string {
  const months = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];
  return months[date.getMonth()];
}

/**
 * Get short month name in Spanish
 */
export function getShortMonthName(date: Date): string {
  const shortMonths = [
    'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
    'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'
  ];
  return shortMonths[date.getMonth()];
}

/**
 * Get day name in Spanish
 */
export function getDayName(date: Date): string {
  const days = [
    'Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'
  ];
  return days[date.getDay()];
}

/**
 * Format calendar header
 * Example: "Enero de 2024"
 */
export function formatCalendarHeader(date: Date): string {
  return `${getMonthName(date)} de ${date.getFullYear()}`;
}

/**
 * Get the first day of the month
 */
export function getFirstDayOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

/**
 * Get the last day of the month
 */
export function getLastDayOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

/**
 * Get number of days in a month
 */
export function getDaysInMonth(date: Date): number {
  return getLastDayOfMonth(date).getDate();
}

/**
 * Add months to a date
 */
export function addMonths(date: Date, months: number): Date {
  const newDate = new Date(date);
  newDate.setMonth(newDate.getMonth() + months);
  return newDate;
}

/**
 * Add days to a date
 */
export function addDays(date: Date | string, days: number): Date {
  const d = typeof date === 'string' ? new Date(date + 'T00:00:00') : date;
  return new Date(d.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * Get an array of dates for calendar display (including padding days from prev/next month)
 */
export function getCalendarDays(year: number, month: number): Date[] {
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const days: Date[] = [];
  
  // Add padding days from previous month (start on Sunday)
  const startPadding = firstDay.getDay();
  for (let i = startPadding - 1; i >= 0; i--) {
    days.push(new Date(year, month, -i));
  }
  
  // Add days of current month
  for (let i = 1; i <= lastDay.getDate(); i++) {
    days.push(new Date(year, month, i));
  }
  
  // Add padding days from next month to complete the grid
  const endPadding = 42 - days.length; // 6 weeks × 7 days
  for (let i = 1; i <= endPadding; i++) {
    days.push(new Date(year, month + 1, i));
  }
  
  return days;
}

// ============================================
// Date Comparison Functions
// ============================================

/**
 * Compare two dates (YYYY-MM-DD format)
 * @returns -1 if date1 < date2, 0 if equal, 1 if date1 > date2
 */
export function compareDates(date1: string, date2: string): number {
  if (date1 < date2) return -1;
  if (date1 > date2) return 1;
  return 0;
}

/**
 * Check if two dates are the same
 */
export function areDatesEqual(date1: string, date2: string): boolean {
  return date1 === date2;
}

// ============================================
// Helper Functions
// ============================================

/**
 * Capitalize first letter of a string
 */
function capitalizeFirst(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ============================================
// Operating Hours Constants
// ============================================

export { LIMA_TIMEZONE, DEFAULT_OPENING_HOUR, DEFAULT_CLOSING_HOUR };