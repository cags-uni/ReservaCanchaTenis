import React, { useState, useMemo } from 'react';
import {
  formatDateToISO,
  getCalendarDays,
  formatCalendarHeader,
  isToday,
  areDatesEqual,
  addMonths,
  getShortMonthName,
  getDayName
} from '@/lib/dateUtils';
import type { Reservation } from '@/types';

interface CalendarViewProps {
  /** Currently selected date in YYYY-MM-DD format */
  selectedDate: string;
  /** Callback when a date is selected */
  onDateSelect: (date: string) => void;
  /** Optional className for custom styling */
  className?: string;
  /** Optional minimum date constraint (YYYY-MM-DD) */
  minDate?: string;
  /** Optional maximum date constraint (YYYY-MM-DD) */
  maxDate?: string;
  /** Optional: list of reservations to display indicators for */
  reservations?: Reservation[];
  /** Optional: court ID to filter reservations (when used with court selector) */
  courtId?: number;
}

const CalendarView: React.FC<CalendarViewProps> = ({
  selectedDate,
  onDateSelect,
  className = '',
  minDate,
  maxDate,
  reservations = [],
  courtId
}) => {
  // Start with today's date if no date is selected
  const [currentDate, setCurrentDate] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  // Get calendar days for the current month view
  const calendarDays = useMemo(() => {
    return getCalendarDays(currentDate.getFullYear(), currentDate.getMonth());
  }, [currentDate]);

  // Get dates with reservations for the current month (for indicators)
  const datesWithReservations = useMemo(() => {
    const dates = new Set<string>();
    const monthYear = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;

    reservations.forEach((reservation) => {
      // Filter by court if specified
      if (courtId !== undefined && reservation.court_id !== courtId) {
        return;
      }
      // Only include reservations for the current month view
      if (reservation.date.startsWith(monthYear)) {
        dates.add(reservation.date);
      }
    });

    return dates;
  }, [reservations, currentDate, courtId]);

  // Navigate to previous month
  const goToPreviousMonth = () => {
    setCurrentDate(prev => addMonths(prev, -1));
  };

  // Navigate to next month
  const goToNextMonth = () => {
    setCurrentDate(prev => addMonths(prev, 1));
  };

  // Navigate to today's month
  const goToToday = () => {
    const today = new Date();
    setCurrentDate(new Date(today.getFullYear(), today.getMonth(), 1));
  };

  // Check if a date is selectable based on constraints
  const isDateSelectable = (date: Date): boolean => {
    const dateStr = formatDateToISO(date);

    // Check minimum date constraint
    if (minDate && dateStr < minDate) {
      return false;
    }

    // Check maximum date constraint
    if (maxDate && dateStr > maxDate) {
      return false;
    }

    return true;
  };

  // Get day header name (S, M, T, W, T, F, S)
  const dayHeaders = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

  return (
    <div className={`bg-white rounded-xl shadow-sm overflow-hidden ${className}`}>
      {/* Calendar Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-green-600 text-white">
        <button
          type="button"
          onClick={goToPreviousMonth}
          className="p-2 hover:bg-green-700 rounded-lg transition-colors"
          aria-label="Mes anterior"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </button>

        <div className="text-center">
          <button
            type="button"
            onClick={goToToday}
            className="text-sm font-medium hover:underline opacity-90 hover:opacity-100"
          >
            Hoy
          </button>
          <h2 className="text-lg font-semibold">
            {formatCalendarHeader(currentDate)}
          </h2>
        </div>

        <button
          type="button"
          onClick={goToNextMonth}
          className="p-2 hover:bg-green-700 rounded-lg transition-colors"
          aria-label="Mes siguiente"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </button>
      </div>

      {/* Day Headers */}
      <div className="grid grid-cols-7 border-b border-gray-100">
        {dayHeaders.map((day, index) => (
          <div
            key={day}
            className="py-2 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
          >
            {day}
          </div>
        ))}
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-7">
        {calendarDays.map((date, index) => {
          const dateStr = formatDateToISO(date);
          const isSelected = areDatesEqual(dateStr, selectedDate);
          const isCurrentDay = isToday(dateStr);
          const isSelectable = isDateSelectable(date);
          const isCurrentMonth = date.getMonth() === currentDate.getMonth();

          // Determine if the date is in the past (not selectable for new reservations)
          const isPast = !isDateSelectable(date);

          return (
            <button
              key={`${dateStr}-${index}`}
              type="button"
              onClick={() => isSelectable && onDateSelect(dateStr)}
              disabled={!isSelectable}
              className={`
                aspect-square flex flex-col items-center justify-center
                relative text-sm transition-all duration-200
                ${isSelectable ? 'cursor-pointer hover:bg-green-50' : 'cursor-not-allowed'}
                ${!isCurrentMonth ? 'text-gray-300' : ''}
                ${isPast ? 'opacity-40' : ''}
              `}
              aria-label={`${getDayName(date)} ${date.getDate()} de ${getShortMonthName(date)}`}
              aria-pressed={isSelected}
            >
              {/* Date number */}
              <span
                className={`
                  w-8 h-8 flex items-center justify-center rounded-full text-base font-medium
                  ${isSelected ? 'bg-green-600 text-white shadow-md' : ''}
                  ${isCurrentDay && !isSelected ? 'bg-green-100 text-green-700 font-semibold' : ''}
                `}
              >
                {date.getDate()}
              </span>

              {/* Reservation indicator dot */}
              {isCurrentMonth && !isPast && datesWithReservations.has(dateStr) && (
                <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-orange-500" />
              )}
            </button>
          );
        })}
      </div>

      {/* Month Navigation Hints */}
      <div className="px-4 py-2 bg-gray-50 border-t border-gray-100">
        <p className="text-xs text-gray-500 text-center">
          Usa las flechas para navegar entre meses
        </p>
      </div>
    </div>
  );
};

export default CalendarView;