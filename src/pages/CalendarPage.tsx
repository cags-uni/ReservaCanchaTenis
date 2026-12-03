import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarView, CourtSelector, TimeSlot, Spinner, Alert } from '@/components';
import {
  getTimeSlots,
  formatDateToDD_MM_AAAA,
  formatTimeSlotRange,
  isSlotInPast,
} from '@/lib/dateUtils';
import { useReservations } from '@/hooks';
import { useFareRanges } from '@/hooks';
import type { Reservation } from '@/types';
import type { TimeSlotStatus } from '@/components/calendar/TimeSlot';

const CalendarPage: React.FC = () => {
  const navigate = useNavigate();
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  });
  const [selectedCourt, setSelectedCourt] = useState(1);
  const [selectedSlot, setSelectedSlot] = useState<{ date: string; hour: number } | null>(null);

  // Fetch all reservations for the selected date
  const {
    reservations,
    loading: loadingReservations,
    error: reservationsError,
    refetch: refetchReservations,
  } = useReservations();

  // Fetch fare ranges for pricing
  const { fareRanges, loading: loadingFares, getPriceForHour } = useFareRanges();

  const loading = loadingReservations || loadingFares;

  // Get time slots for operating hours (7:00 - 22:00)
  const timeSlots = useMemo(() => getTimeSlots(7, 22), []);

  // Filter reservations for the selected date and court
  const dateReservations = useMemo(() => {
    return reservations.filter(
      (r) => r.date === selectedDate && r.court_id === selectedCourt
    );
  }, [reservations, selectedDate, selectedCourt]);

  // Calculate slot status for each hour
  const slotsWithStatus = useMemo(() => {
    return timeSlots.map((hour) => {
      // Check if slot is in the past
      if (isSlotInPast(selectedDate, hour)) {
        return { hour, status: 'blocked' as TimeSlotStatus, reason: 'Pasado' };
      }

      // Find matching reservation
      const reservation = dateReservations.find(
        (r) => r.start_hour === hour
      );

      if (reservation) {
        // Check if it's blocked by admin
        if (reservation.block_reason) {
          return {
            hour,
            status: 'blocked' as TimeSlotStatus,
            reason: reservation.block_reason,
          };
        }

        // It's a reserved slot
        return {
          hour,
          status: 'reserved' as TimeSlotStatus,
          reservedBy: reservation.customer_name,
        };
      }

      // Available slot - get price
      const price = getPriceForHour(hour);
      return { hour, status: 'available' as TimeSlotStatus, price };
    });
  }, [timeSlots, selectedDate, dateReservations, getPriceForHour]);

  // Get selected slot details for summary
  const selectedSlotDetails = useMemo(() => {
    if (!selectedSlot) return null;
    const slotData = slotsWithStatus.find((s) => s.hour === selectedSlot.hour);
    if (!slotData || slotData.status !== 'available') return null;

    return {
      hour: selectedSlot.hour,
      price: slotData.price ?? 0,
      formattedTime: formatTimeSlotRange(selectedSlot.hour),
    };
  }, [selectedSlot, slotsWithStatus]);

  // Refetch reservations when date or court changes
  useEffect(() => {
    refetchReservations();
  }, [selectedDate, selectedCourt, refetchReservations]);

  const handleSlotClick = (hour: number) => {
    const slotData = slotsWithStatus.find((s) => s.hour === hour);
    if (slotData && slotData.status === 'available') {
      setSelectedSlot({ date: selectedDate, hour });
    }
  };

  const handleReserveClick = () => {
    if (selectedSlot && selectedSlotDetails) {
      navigate('/reservation', {
        state: {
          courtId: selectedCourt,
          date: selectedSlot.date,
          startHour: selectedSlot.hour,
          price: selectedSlotDetails.price,
        },
      });
    }
  };

  const handleCancelSelection = () => {
    setSelectedSlot(null);
  };

  // Calculate availability summary
  const availabilitySummary = useMemo(() => {
    const court1Slots = slotsWithStatus.filter(
      (_, idx) => timeSlots[idx] && reservations.filter(
        (r) => r.court_id === 1 && r.date === selectedDate
      ).length > 0
    );
    const court2Slots = slotsWithStatus.filter(
      (_, idx) => timeSlots[idx] && reservations.filter(
        (r) => r.court_id === 2 && r.date === selectedDate
      ).length > 0
    );

    return {
      court1: {
        courtId: 1,
        courtName: 'Cancha 1',
        available: slotsWithStatus.filter(
          (s) => s.status === 'available'
        ).length,
        reserved: slotsWithStatus.filter(
          (s) => s.status === 'reserved'
        ).length,
        blocked: slotsWithStatus.filter(
          (s) => s.status === 'blocked'
        ).length,
      },
      court2: {
        courtId: 2,
        courtName: 'Cancha 2',
        available: slotsWithStatus.filter(
          (s) => s.status === 'available'
        ).length,
        reserved: slotsWithStatus.filter(
          (s) => s.status === 'reserved'
        ).length,
        blocked: slotsWithStatus.filter(
          (s) => s.status === 'blocked'
        ).length,
      },
    };
  }, [slotsWithStatus, reservations, selectedDate, timeSlots]);

  // Responsive grid columns based on screen size
  const gridColsClass = 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5';

  return (
    <div className="container-responsive py-4 space-y-4">
      {/* Page Header */}
      <div className="mb-2">
        <h1 className="text-2xl font-bold text-gray-900">Reservar Cancha</h1>
        <p className="text-gray-600 text-sm">
          Selecciona una fecha, cancha y horario para continuar
        </p>
      </div>

      {/* Date Selector */}
      <section aria-labelledby="date-selection-heading">
        <h2 id="date-selection-heading" className="sr-only">
          Selección de fecha
        </h2>
        <CalendarView
          selectedDate={selectedDate}
          onDateSelect={setSelectedDate}
          minDate={new Date().toISOString().split('T')[0]}
          maxDate={
            new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)
              .toISOString()
              .split('T')[0]
          }
          reservations={reservations}
          courtId={selectedCourt}
        />
      </section>

      {/* Court Selector */}
      <section aria-labelledby="court-selection-heading">
        <h2 id="court-selection-heading" className="sr-only">
          Selección de cancha
        </h2>
        <CourtSelector
          selectedCourtId={selectedCourt}
          onCourtSelect={setSelectedCourt}
          availabilitySummary={availabilitySummary}
        />
      </section>

      {/* Error Alert */}
      {reservationsError && (
        <Alert type="error" dismissible>
          {reservationsError}
        </Alert>
      )}

      {/* Time Slots Grid */}
      <section aria-labelledby="slots-heading">
        <div className="flex items-center justify-between mb-3">
          <h2
            id="slots-heading"
            className="text-lg font-semibold text-gray-900"
          >
            Horarios - {formatDateToDD_MM_AAAA(selectedDate)}
          </h2>
          {loading && (
            <span className="text-sm text-gray-500 flex items-center gap-1">
              <Spinner size="sm" />
              Cargando...
            </span>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Spinner size="lg" />
          </div>
        ) : (
          <div className={`grid gap-2 ${gridColsClass}`}>
            {slotsWithStatus.map((slot) => {
              const timeDisplay = formatTimeSlotRange(slot.hour);
              const isSelected =
                selectedSlot?.date === selectedDate &&
                selectedSlot?.hour === slot.hour;

              return (
                <TimeSlot
                  key={slot.hour}
                  time={timeDisplay}
                  status={slot.status}
                  price={slot.price}
                  reservedBy={slot.reservedBy}
                  blockReason={slot.reason}
                  onClick={() => handleSlotClick(slot.hour)}
                  className={isSelected ? 'ring-2 ring-green-500 ring-offset-1' : ''}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* Selected Slot Summary & Reserve Button */}
      {selectedSlotDetails && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 shadow-lg md:relative md:bg-transparent md:border-0 md:shadow-none">
          <div className="container-responsive py-4 md:py-0">
            <div className="md:bg-white md:rounded-xl md:shadow-sm md:p-4 md:border md:border-gray-200">
              <div className="flex items-center justify-between gap-4">
                <div className="flex-1">
                  <h3 className="font-medium text-gray-900">
                    {selectedSlotDetails.formattedTime} - Cancha {selectedCourt}
                  </h3>
                  <p className="text-sm text-gray-600">
                    Precio:{' '}
                    <span className="font-semibold text-green-600">
                      S/ {selectedSlotDetails.price.toFixed(2)}
                    </span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCancelSelection}
                    className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleReserveClick}
                    className="px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-medium"
                  >
                    Reservar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Legend */}
      {!loading && (
        <div className="flex flex-wrap gap-4 text-sm text-gray-600 pt-2">
          <div className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-green-500" />
            <span>Disponible</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-amber-500" />
            <span>Reservado</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="w-3 h-3 rounded-full bg-red-500" />
            <span>Bloqueado</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default CalendarPage;