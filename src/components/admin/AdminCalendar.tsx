import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import {
  formatDateToISO,
  getCalendarDays,
  formatCalendarHeader,
  isToday,
  areDatesEqual,
  addMonths,
  getDayName,
  getShortMonthName,
  formatHourTo12Hour,
  formatHourRange12,
  getTodayInLima,
  getCurrentHourInLima,
  formatDateToDD_MM_AAAA,
  parseLocalDate
} from '@/lib/dateUtils';
import type { Reservation, Court, ReservationStatus } from '@/types';
import { useBlockedSlots } from '@/hooks';
import Modal from '../common/Modal';
import Button from '../common/Button';
import { Skeleton } from '@/components';
import { blockSlot, confirmReservation, cancelReservationAsAdmin } from '@/api/reservation';
import { createAuditLog, getCurrentAdminUser } from '@/api/auditLog';

// ============================================
// Constants
// ============================================

const STATUS_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  confirmed: { bg: 'bg-green-100', border: 'border-green-500', text: 'text-green-800' },
  pending_confirmation: { bg: 'bg-yellow-100', border: 'border-yellow-500', text: 'text-yellow-800' },
  paid: { bg: 'bg-green-100', border: 'border-green-500', text: 'text-green-800' },
  rejected: { bg: 'bg-red-100', border: 'border-red-500', text: 'text-red-800' },
  blocked: { bg: 'bg-red-100', border: 'border-red-500', text: 'text-red-800' },
  completed: { bg: 'bg-gray-100', border: 'border-gray-400', text: 'text-gray-600' },
};

const COURT_FILTERS = [
  { id: 0, label: 'Todas las canchas' },
  { id: 1, label: 'Cancha 1' },
  { id: 2, label: 'Cancha 2' },
] as const;

const STATUS_FILTERS = [
  { id: 'all', label: 'Todos los estados' },
  { id: 'pending_confirmation', label: 'Pendiente' },
  { id: 'confirmed', label: 'Confirmado' },
  { id: 'paid', label: 'Pagado' },
  { id: 'rejected', label: 'Rechazado' },
  { id: 'blocked', label: 'Bloqueado' },
  { id: 'completed', label: 'Completado' },
] as const;

// ============================================
// Statuses shown to the administrator
// ============================================

/**
 * What the status filter and the colors go by. It is not the `status` column alone:
 * a blocked hour is stored as a reservation with a `block_reason`, a paid one is
 * `confirmed` with `payment_status = paid`, and a finished one is just in the past.
 */
type DisplayStatus =
  | 'pending_confirmation'
  | 'confirmed'
  | 'paid'
  | 'rejected'
  | 'blocked'
  | 'completed';

/** A rejected payment also keeps its reason in `block_reason`, so it is not a block. */
const isBlockedSlot = (r: Reservation): boolean => !!r.block_reason && r.status !== 'rejected';

const hasEnded = (r: Reservation): boolean => {
  const today = getTodayInLima();
  return r.date < today || (r.date === today && r.start_hour + 1 <= getCurrentHourInLima());
};

const getDisplayStatus = (r: Reservation): DisplayStatus => {
  if (isBlockedSlot(r)) return 'blocked';
  if (r.status === 'rejected') return 'rejected';
  if (r.status === 'pending_confirmation') return 'pending_confirmation';
  if (hasEnded(r)) return 'completed';
  return r.status === 'paid' || r.payment_status === 'paid' ? 'paid' : 'confirmed';
};

/** Hour first, then court, so the courts always come in the same order within an hour. */
const byHourThenCourt = (a: Reservation, b: Reservation): number =>
  a.start_hour - b.start_hour || a.court_id - b.court_id;

// ============================================
// Types
// ============================================

interface CalendarEvent {
  reservation: Reservation;
  courtName: string;
}

// ============================================
// Skeleton Components
// ============================================

const CalendarSkeleton: React.FC = () => (
  <div className="space-y-6">
    {/* Filters skeleton */}
    <div className="bg-white rounded-xl shadow-sm p-4">
      <div className="flex flex-wrap gap-4 items-center justify-between">
        <div className="flex gap-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} variant="rectangular" width={100} height={36} className="rounded-lg" />
          ))}
        </div>
        <Skeleton variant="rectangular" width={150} height={36} className="rounded-lg" />
      </div>
    </div>

    {/* Calendar skeleton */}
    <div className="bg-white rounded-xl shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-4 py-3 bg-green-600 text-white">
        <Skeleton variant="circular" width={40} height={40} />
        <div className="text-center">
          <Skeleton width={100} height={20} />
          <Skeleton width={150} height={24} className="mt-1" />
        </div>
        <Skeleton variant="circular" width={40} height={40} />
      </div>

      {/* Day headers */}
      <div className="grid grid-cols-7 border-b border-gray-100">
        {['D', 'L', 'M', 'M', 'J', 'V', 'S'].map((day) => (
          <div key={day} className="py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
            {day}
          </div>
        ))}
      </div>

      {/* Calendar grid */}
      <div className="grid grid-cols-7">
        {Array.from({ length: 35 }).map((_, i) => (
          <div key={i} className="min-h-[120px] border-b border-r border-gray-100 p-1">
            <Skeleton width={28} height={28} className="rounded-full" />
          </div>
        ))}
      </div>
    </div>
  </div>
);

// ============================================
// Component
// ============================================

const AdminCalendar: React.FC = () => {
  // State for reservations and courts
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [courts, setCourts] = useState<Court[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // State for filters
  const [selectedCourt, setSelectedCourt] = useState<number>(0);
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [currentDate, setCurrentDate] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });

  // State for selected date (for day view/slot clicking)
  const [selectedDate, setSelectedDate] = useState<string>(formatDateToISO(new Date()));

  // State for modals
  const [selectedReservation, setSelectedReservation] = useState<Reservation | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [blockSlotData, setBlockSlotData] = useState<{ date: string; hour: number; courtId: number; courtName: string } | null>(null);

  // Use blocked slots hook for real-time updates
  const { refresh: refreshBlockedSlots } = useBlockedSlots({
    enableRealtime: true,
  });

  // Fetch data
  useEffect(() => {
    void fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch courts
      const { data: courtsData, error: courtsError } = await supabase
        .from('courts')
        .select('*')
        .eq('is_active', true)
        .order('id');

      if (courtsError) throw new Error(courtsError.message);
      setCourts((courtsData as Court[]) || []);

      // Fetch all reservations
      const { data: reservationsData, error: reservationsError } = await supabase
        .from('reservations')
        .select('*')
        .order('date', { ascending: true })
        .order('start_hour', { ascending: true });

      if (reservationsError) throw new Error(reservationsError.message);
      setReservations((reservationsData as Reservation[]) || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar datos');
    } finally {
      setLoading(false);
    }
  };

  // Get calendar days for current month
  const calendarDays = useMemo(() => {
    return getCalendarDays(currentDate.getFullYear(), currentDate.getMonth());
  }, [currentDate]);

  // Get events for the current month view
  const eventsByDate = useMemo(() => {
    const events: Record<string, CalendarEvent[]> = {};
    const monthYear = `${currentDate.getFullYear()}-${String(currentDate.getMonth() + 1).padStart(2, '0')}`;

    reservations.forEach((reservation) => {
      // Filter by court
      if (selectedCourt !== 0 && reservation.court_id !== selectedCourt) {
        return;
      }

      // Filter by status
      if (selectedStatus !== 'all' && getDisplayStatus(reservation) !== selectedStatus) {
        return;
      }

      // Only include reservations for the current month view
      if (reservation.date.startsWith(monthYear)) {
        if (!events[reservation.date]) {
          events[reservation.date] = [];
        }
        const courtName = courts.find(c => c.id === reservation.court_id)?.name || `Cancha ${reservation.court_id}`;
        events[reservation.date].push({ reservation, courtName });
      }
    });

    Object.values(events).forEach((list) =>
      list.sort((a, b) => byHourThenCourt(a.reservation, b.reservation))
    );

    return events;
  }, [reservations, courts, currentDate, selectedCourt, selectedStatus]);

  // Navigation handlers
  const goToPreviousMonth = () => {
    setCurrentDate(prev => addMonths(prev, -1));
  };

  const goToNextMonth = () => {
    setCurrentDate(prev => addMonths(prev, 1));
  };

  const goToToday = () => {
    const today = new Date();
    setCurrentDate(new Date(today.getFullYear(), today.getMonth(), 1));
  };

  // Event handlers
  const handleEventClick = (reservation: Reservation) => {
    setSelectedReservation(reservation);
    setIsDetailModalOpen(true);
  };

  const handleSlotClick = (date: string, hour: number) => {
    const courtId = selectedCourt === 0 ? 1 : selectedCourt;
    const courtName = courts.find(c => c.id === courtId)?.name || `Cancha ${courtId}`;
    setBlockSlotData({ date, hour, courtId, courtName });
    setIsBlockModalOpen(true);
  };

  const handleBlockSlot = async (reason: string) => {
    if (!blockSlotData) return;

    try {
      // Use the API function with audit logging
      const result = await blockSlot({
        courtId: blockSlotData.courtId,
        date: blockSlotData.date,
        startHour: blockSlotData.hour,
        endHour: blockSlotData.hour + 1,
        reason: reason,
      });

      if (!result.success) {
        throw new Error(result.error || 'Error al bloquear horario');
      }

      await fetchData();
      await refreshBlockedSlots();
      setIsBlockModalOpen(false);
      setBlockSlotData(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al bloquear horario');
    }
  };

  const handleStatusChange = async (reservationId: string, status: string, reason?: string) => {
    try {
      // Both go through the API, which records who did it and the reason in the audit log
      const result =
        status === 'rejected'
          ? await cancelReservationAsAdmin(reservationId, reason ?? '')
          : await confirmReservation(reservationId);

      if (!result.success) throw new Error(result.error || 'Error al cambiar estado');

      await fetchData();
      setIsDetailModalOpen(false);
      setSelectedReservation(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cambiar estado');
    }
  };

  // Get status color
  const getStatusColor = (reservation: Reservation) =>
    STATUS_COLORS[getDisplayStatus(reservation)] || STATUS_COLORS.completed;

  // Day headers
  const dayHeaders = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];

  // Loading state
  if (loading) {
    return <CalendarSkeleton />;
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4">
        <p className="text-red-800">Error: {error}</p>
        <button
          onClick={() => void fetchData()}
          className="mt-2 text-sm text-red-600 hover:text-red-800 underline"
        >
          Reintentar
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Filters Toolbar */}
      <div className="bg-white rounded-xl shadow-sm p-4">
        <div className="flex flex-wrap gap-4 items-center justify-between">
          {/* Court Filter */}
          <div className="flex gap-2">
            {COURT_FILTERS.map((court) => (
              <button
                key={court.id}
                onClick={() => setSelectedCourt(court.id)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                  selectedCourt === court.id
                    ? 'bg-green-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {court.label}
              </button>
            ))}
          </div>

          {/* Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-4 py-2 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-green-500"
          >
            {STATUS_FILTERS.map((status) => (
              <option key={status.id} value={status.id}>
                {status.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap gap-4 text-sm">
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 rounded bg-green-100 border border-green-500"></span>
          <span className="text-gray-600">Confirmado/Pagado</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 rounded bg-yellow-100 border border-yellow-500"></span>
          <span className="text-gray-600">Pendiente</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 rounded bg-red-100 border border-red-500"></span>
          <span className="text-gray-600">Rechazado/Bloqueado</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="w-4 h-4 rounded bg-gray-100 border border-gray-400"></span>
          <span className="text-gray-600">Completado</span>
        </div>
      </div>

      {/* Calendar */}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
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
          {dayHeaders.map((day) => (
            <div
              key={day}
              className="py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider"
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
            const isCurrentMonth = date.getMonth() === currentDate.getMonth();
            const dayEvents = eventsByDate[dateStr] || [];

            return (
              <div
                key={`${dateStr}-${index}`}
                className={`
                  min-h-[120px] border-b border-r border-gray-100 p-1
                  ${!isCurrentMonth ? 'bg-gray-50' : ''}
                  ${isCurrentDay ? 'bg-green-50' : ''}
                `}
                onClick={() => setSelectedDate(dateStr)}
              >
                {/* Date number */}
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`
                      w-7 h-7 flex items-center justify-center rounded-full text-sm font-medium
                      ${isCurrentDay ? 'bg-green-600 text-white' : ''}
                      ${isSelected && !isCurrentDay ? 'bg-gray-200' : ''}
                      ${!isCurrentMonth ? 'text-gray-400' : ''}
                    `}
                  >
                    {date.getDate()}
                  </span>
                </div>

                {/* Events */}
                <div className="space-y-1">
                  {dayEvents.slice(0, 3).map((event) => {
                    const color = getStatusColor(event.reservation);
                    return (
                      <button
                        key={event.reservation.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEventClick(event.reservation);
                        }}
                        className={`
                          w-full px-2 py-1 rounded text-xs text-left truncate
                          ${color.bg} ${color.border} ${color.text}
                          border-l-2 hover:opacity-80 transition-opacity
                        `}
                      >
                        <span className="font-medium">{event.courtName}</span>
                        <span className="ml-1 opacity-75">
                          {formatHourRange12(event.reservation.start_hour)}
                        </span>
                      </button>
                    );
                  })}
                  {dayEvents.length > 3 && (
                    <p className="text-xs text-gray-500 px-2">
                      +{dayEvents.length - 3} más
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Selected Day Details */}
      {selectedDate && (
        <div className="bg-white rounded-xl shadow-sm p-4">
          <h3 className="font-semibold text-gray-900 mb-4">
            Detalles del {getDayName(parseLocalDate(selectedDate))} {formatDateToDD_MM_AAAA(selectedDate)}
          </h3>

          {/* Time slots for selected day */}
          <div className="space-y-2">
            {Array.from({ length: 15 }, (_, i) => i + 7).map((hour) => {
              const dayReservations = reservations.filter(
                r => r.date === selectedDate &&
                     (selectedCourt === 0 || r.court_id === selectedCourt) &&
                     r.start_hour === hour &&
                     (selectedStatus === 'all' || getDisplayStatus(r) === selectedStatus)
              ).sort(byHourThenCourt);

              return (
                <div
                  key={hour}
                  className="flex items-center gap-4 p-2 rounded-lg hover:bg-gray-50"
                  onClick={() => dayReservations.length === 0 && handleSlotClick(selectedDate, hour)}
                >
                  <span className="text-sm font-medium text-gray-600 w-32 shrink-0">
                    {formatHourRange12(hour)}
                  </span>

                  <div className="flex-1 space-y-1">
                    {dayReservations.length === 0 ? (
                      <div className="flex items-center gap-2">
                        <span className="w-3 h-3 rounded-full bg-green-400"></span>
                        <span className="text-sm text-gray-500">Disponible</span>
                        <span className="text-xs text-gray-400 ml-auto cursor-pointer hover:text-green-600">
                          Click para bloquear
                        </span>
                      </div>
                    ) : (
                      dayReservations.map((reservation) => {
                        const courtName = courts.find(c => c.id === reservation.court_id)?.name || '';
                        const color = getStatusColor(reservation);
                        return (
                          <button
                            key={reservation.id}
                            type="button"
                            onClick={() => handleEventClick(reservation)}
                            className={`
                              w-full flex items-center gap-2 px-3 py-2 rounded
                              ${color.bg} ${color.border} ${color.text}
                              border hover:opacity-80 transition-opacity
                            `}
                          >
                            <span className="font-medium">{courtName}</span>
                            <span className="text-sm opacity-75">
                              {reservation.customer_name}
                            </span>
                            {reservation.block_reason && (
                              <span className="text-xs ml-auto opacity-75">
                                {isBlockedSlot(reservation) ? 'Bloqueado' : 'Motivo'}: {reservation.block_reason}
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Simple Block Slot Modal */}
      <SimpleBlockModal
        isOpen={isBlockModalOpen}
        onClose={() => {
          setIsBlockModalOpen(false);
          setBlockSlotData(null);
        }}
        onBlock={handleBlockSlot}
        blockSlotData={blockSlotData}
      />

      {/* Reservation Detail Modal */}
      {selectedReservation && (
        <ReservationDetailModal
          isOpen={isDetailModalOpen}
          onClose={() => {
            setIsDetailModalOpen(false);
            setSelectedReservation(null);
          }}
          reservation={selectedReservation}
          onStatusChange={handleStatusChange}
        />
      )}
    </div>
  );
};

// ============================================
// Simple Block Modal Component
// ============================================

interface SimpleBlockModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBlock: (reason: string) => void;
  blockSlotData: { date: string; hour: number; courtId: number; courtName: string } | null;
}

const SimpleBlockModal: React.FC<SimpleBlockModalProps> = ({
  isOpen,
  onClose,
  onBlock,
  blockSlotData,
}) => {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError('El motivo es obligatorio');
      return;
    }
    onBlock(reason.trim());
    setReason('');
    setError(null);
  };

  if (!blockSlotData) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Bloquear horario - ${blockSlotData.courtName}`}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="text-sm text-gray-600 mb-4">
          <p>Fecha: {formatDateToDD_MM_AAAA(blockSlotData.date)}</p>
          <p>Hora: {formatHourTo12Hour(blockSlotData.hour)}</p>
        </div>

        {error && <div className="bg-red-50 text-red-800 p-3 rounded-lg text-sm">{error}</div>}

        <div>
          <label className="label">Motivo del bloqueo</label>
          <textarea
            className="input min-h-[80px]"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ej: Mantenimiento..."
            required
          />
        </div>

        <div className="flex gap-2 justify-end pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" variant="danger">Bloquear</Button>
        </div>
      </form>
    </Modal>
  );
};

// ============================================
// Reservation Detail Modal Component
// ============================================

interface ReservationDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  reservation: Reservation | null;
  onStatusChange?: (reservationId: string, status: string, reason?: string) => void;
}

const ReservationDetailModal: React.FC<ReservationDetailModalProps> = ({
  isOpen,
  onClose,
  reservation,
  onStatusChange,
}) => {
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  if (!reservation) return null;

  // A block is removed by unblocking it. A confirmed reservation that already finished cannot be
  // cancelled; a request still pending always can, so old requests can be cleared.
  const canCancel =
    !isBlockedSlot(reservation) &&
    (reservation.status === 'pending_confirmation' ||
      (['confirmed', 'paid'].includes(reservation.status) && !hasEnded(reservation)));

  const statusConfig: Record<string, { label: string; className: string }> = {
    pending_confirmation: { label: 'Pendiente', className: 'bg-yellow-100 text-yellow-800' },
    confirmed: { label: 'Confirmada', className: 'bg-green-100 text-green-800' },
    paid: { label: 'Pagada', className: 'bg-green-100 text-green-800' },
    rejected: { label: 'Rechazada', className: 'bg-red-100 text-red-800' },
  };

  const paymentStatusConfig: Record<string, { label: string; className: string }> = {
    pending: { label: 'Pendiente', className: 'bg-yellow-100 text-yellow-800' },
    voucher_received: { label: 'Comprobante Recibido', className: 'bg-blue-100 text-blue-800' },
    paid: { label: 'Pagada', className: 'bg-green-100 text-green-800' },
    rejected: { label: 'Rechazada', className: 'bg-red-100 text-red-800' },
  };

  const statusCfg = statusConfig[reservation.status] || { label: reservation.status, className: 'bg-gray-100' };
  const paymentStatusCfg = paymentStatusConfig[reservation.payment_status] || { label: reservation.payment_status, className: 'bg-gray-100' };

  const formatTime = (hour: number) => {
    return `${hour.toString().padStart(2, '0')}:00 - ${(hour + 1).toString().padStart(2, '0')}:00`;
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-PE', {
      style: 'currency',
      currency: 'PEN',
    }).format(amount);
  };

  const handleConfirm = () => {
    if (reservation && onStatusChange) {
      onStatusChange(reservation.id, 'confirmed');
    }
  };

  const handleCancel = () => {
    if (reservation && onStatusChange && cancelReason.trim()) {
      onStatusChange(reservation.id, 'rejected', cancelReason);
      setShowCancelConfirm(false);
      setCancelReason('');
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Detalles de Reserva" size="lg">
      <div className="space-y-4">
        {/* Status badges */}
        <div className="flex flex-wrap gap-2">
          <span className={`px-3 py-1 rounded-full text-sm ${statusCfg.className}`}>
            {statusCfg.label}
          </span>
          <span className={`px-3 py-1 rounded-full text-sm ${paymentStatusCfg.className}`}>
            {paymentStatusCfg.label}
          </span>
        </div>

        {/* Customer info */}
        <div className="card bg-gray-50">
          <h4 className="text-sm font-medium text-gray-500 mb-2">Datos del Cliente</h4>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="font-medium">{reservation.customer_name}</p>
              <p className="text-sm text-gray-600">{reservation.customer_phone}</p>
            </div>
          </div>
        </div>

        {/* Reservation details */}
        <div className="card bg-gray-50">
          <h4 className="text-sm font-medium text-gray-500 mb-2">Detalles de la Reserva</h4>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm text-gray-600">Fecha</p>
              <p className="font-medium">{formatDateToDD_MM_AAAA(reservation.date)}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Hora</p>
              <p className="font-medium">{formatTime(reservation.start_hour)}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Precio</p>
              <p className="font-medium text-lg">{formatCurrency(reservation.price)}</p>
            </div>
          </div>
        </div>

        {/* Block reason */}
        {reservation.block_reason && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3">
            <p className="text-sm font-medium text-red-800">
              {isBlockedSlot(reservation) ? 'Motivo del bloqueo' : 'Motivo del rechazo'}
            </p>
            <p className="text-sm text-red-700">{reservation.block_reason}</p>
          </div>
        )}

        {/* Voucher */}
        {reservation.voucher_url && (
          <div className="card bg-gray-50">
            <h4 className="text-sm font-medium text-gray-500 mb-2">Comprobante de Pago</h4>
            <a
              href={reservation.voucher_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-green-600 hover:text-green-700 text-sm"
            >
              Ver comprobante →
            </a>
          </div>
        )}

        {/* Timestamps */}
        <div className="text-xs text-gray-500 pt-2 border-t">
          <p>Creado: {new Date(reservation.created_at).toLocaleString('es-PE')}</p>
        </div>
      </div>

      {/* Footer actions */}
      <div className="flex flex-wrap gap-2 justify-end pt-4 border-t border-gray-100 mt-4">
        {showCancelConfirm ? (
          <>
            <Button variant="secondary" onClick={() => setShowCancelConfirm(false)}>
              No, mantener
            </Button>
            <Button
              variant="danger"
              onClick={handleCancel}
              disabled={!cancelReason.trim()}
            >
              Sí, cancelar reserva
            </Button>
          </>
        ) : (
          <>
            {canCancel && (
              <Button variant="danger" onClick={() => setShowCancelConfirm(true)}>
                Cancelar
              </Button>
            )}
            {reservation.status === 'pending_confirmation' && (
              <Button variant="primary" onClick={handleConfirm}>
                Confirmar
              </Button>
            )}
          </>
        )}
      </div>

      {/* Cancel confirmation */}
      {showCancelConfirm && (
        <div className="mt-4 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
          <p className="text-sm font-medium text-yellow-800 mb-2">
            ¿Estás seguro de cancelar esta reserva?
          </p>
          {reservation.payment_status === 'paid' && (
            <p className="text-sm text-yellow-800 mb-2">
              El pago de esta reserva ya fue confirmado. La aplicación no devuelve dinero: coordina la
              devolución con el cliente.
            </p>
          )}
          <input
            type="text"
            className="input mb-2"
            placeholder="Motivo de la cancelación"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
        </div>
      )}
    </Modal>
  );
};

export default AdminCalendar;