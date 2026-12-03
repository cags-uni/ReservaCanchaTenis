import React from 'react';
import Card from '../common/Card';
import { formatDateToDD_MM_AAAA, formatTimeSlotRange, getDayName } from '../../lib/dateUtils';
import { formatPriceToPEN } from '../../lib/currencyUtils';

interface ReservationSummaryProps {
  /** Court ID (1 or 2) */
  courtId: number;
  /** Date for the reservation (Date object or ISO string YYYY-MM-DD) */
  date: Date | string;
  /** Start hour for the reservation (24-hour format, e.g., 8 for 08:00) */
  startHour: number;
  /** Price per hour in Peruvian Soles */
  pricePerHour: number;
  /** Duration in hours (default: 1) */
  duration?: number;
  /** Customer full name */
  userName: string;
  /** Customer phone number */
  userPhone: string;
  /** Additional CSS classes */
  className?: string;
}

/**
 * ReservationSummary Component
 *
 * Displays a summary of the reservation details before submission.
 * Shows court information, date, time, duration, price breakdown, and user details.
 *
 * Requirements:
 * - 2: User reservation creation flow
 * - 4: Price calculation and display
 */
const ReservationSummary: React.FC<ReservationSummaryProps> = ({
  courtId,
  date,
  startHour,
  pricePerHour,
  duration = 1,
  userName,
  userPhone,
  className = '',
}) => {
  // Format date for display (e.g., "Lunes 15 de Enero, 2024")
  const formattedDate = React.useMemo(() => {
    const d = typeof date === 'string' ? new Date(date + 'T00:00:00') : date;
    const dayName = getDayName(d).charAt(0).toUpperCase() + getDayName(d).slice(1);
    const formatted = formatDateToDD_MM_AAAA(d);
    const [day, month, year] = formatted.split('/');
    // Map month number to Spanish month name
    const months = [
      'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
      'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
    ];
    const monthName = months[parseInt(month, 10) - 1];
    return `${dayName} ${day} de ${monthName}, ${year}`;
  }, [date]);

  // Format time slot range (e.g., "08:00 - 09:00")
  const timeRange = React.useMemo(() => {
    return formatTimeSlotRange(startHour);
  }, [startHour]);

  // Calculate total price
  const totalPrice = pricePerHour * duration;

  // Court name
  const courtName = courtId === 1 ? 'Cancha 1' : 'Cancha 2';

  return (
    <Card className={className} shadow="md">
      <div className="flex items-center gap-3 mb-4 pb-4 border-b border-gray-100">
        {/* Court Icon - Tennis ball style */}
        <div
          className="w-12 h-12 rounded-full flex items-center justify-center text-white text-lg font-bold"
          style={{ backgroundColor: '#16a34a' }}
          aria-hidden="true"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="w-6 h-6"
          >
            <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z" />
            <path d="M12.5 7H11v6l5.25 3.15.75-1.23-4.5-2.67z" />
          </svg>
        </div>
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            {courtName}
          </h3>
          <p className="text-sm text-green-600 font-medium">
            Cancha de tenis
          </p>
        </div>
      </div>

      {/* Date and Time Info */}
      <div className="space-y-3 mb-6">
        <div className="flex items-start gap-3">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-5 h-5 text-gray-400 mt-0.5 flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
            />
          </svg>
          <div>
            <p className="text-sm text-gray-500">Fecha</p>
            <p className="text-base font-medium text-gray-900">{formattedDate}</p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-5 h-5 text-gray-400 mt-0.5 flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <div>
            <p className="text-sm text-gray-500">Hora</p>
            <p className="text-base font-medium text-gray-900">{timeRange}</p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-5 h-5 text-gray-400 mt-0.5 flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <div>
            <p className="text-sm text-gray-500">Duración</p>
            <p className="text-base font-medium text-gray-900">
              {duration} {duration === 1 ? 'hora' : 'horas'}
            </p>
          </div>
        </div>
      </div>

      {/* Price Breakdown */}
      <div className="bg-gray-50 rounded-lg p-4 mb-6">
        <h4 className="text-sm font-medium text-gray-700 mb-3">
          Detalle del precio
        </h4>
        <div className="space-y-2">
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">
              Precio por hora
            </span>
            <span className="text-gray-900">
              {formatPriceToPEN(pricePerHour)}
            </span>
          </div>
          {duration > 1 && (
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">
                Duración ({duration} horas)
              </span>
              <span className="text-gray-900">
                × {duration}
              </span>
            </div>
          )}
          <div className="border-t border-gray-200 pt-2 mt-2">
            <div className="flex justify-between font-semibold">
              <span className="text-gray-900">Total</span>
              <span className="text-green-600" style={{ color: '#16a34a' }}>
                {formatPriceToPEN(totalPrice)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* User Info */}
      <div className="space-y-3">
        <h4 className="text-sm font-medium text-gray-700 mb-2">
          Datos del cliente
        </h4>
        <div className="flex items-start gap-3">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-5 h-5 text-gray-400 mt-0.5 flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
            />
          </svg>
          <div>
            <p className="text-sm text-gray-500">Nombre</p>
            <p className="text-base font-medium text-gray-900">{userName}</p>
          </div>
        </div>

        <div className="flex items-start gap-3">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="w-5 h-5 text-gray-400 mt-0.5 flex-shrink-0"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z"
            />
          </svg>
          <div>
            <p className="text-sm text-gray-500">Teléfono</p>
            <p className="text-base font-medium text-gray-900">{userPhone}</p>
          </div>
        </div>
      </div>
    </Card>
  );
};

export default ReservationSummary;