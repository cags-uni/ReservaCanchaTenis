import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { Reservation, Court, ReservationStatus, PaymentStatus } from '@/types';
import { getTodayInLima, DEFAULT_OPENING_HOUR, DEFAULT_CLOSING_HOUR } from '@/lib/dateUtils';

interface TodayStats {
  totalReservations: number;
  availableSlots: number;
  reservedSlots: number;
  blockedSlots: number;
  pendingPayments: number;
  confirmedCount: number;
  paidCount: number;
}

interface CourtAvailability {
  court: Court;
  availableSlots: number;
  totalSlots: number;
  reservedSlots: number;
  blockedSlots: number;
  occupancyPercentage: number;
}

interface UseTodaysReservationsReturn {
  /** Today's reservations */
  reservations: Reservation[];
  /** All active courts */
  courts: Court[];
  /** Stats for today */
  stats: TodayStats;
  /** Availability per court */
  courtAvailability: CourtAvailability[];
  /** Loading state */
  loading: boolean;
  /** Error message */
  error: string | null;
  /** Refresh data */
  refresh: () => Promise<void>;
}

export function useTodaysReservations(): UseTodaysReservationsReturn {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [courts, setCourts] = useState<Court[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const today = getTodayInLima();
  const slotsPerCourt = DEFAULT_CLOSING_HOUR - DEFAULT_OPENING_HOUR;

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      // Fetch today's date in ISO format
      const todayStr = today;

      // Fetch courts
      const { data: courtsData, error: courtsError } = await supabase
        .from('courts')
        .select('*')
        .eq('is_active', true)
        .order('id');

      if (courtsError) throw new Error(courtsError.message);

      // Fetch today's reservations
      const { data: reservationsData, error: reservationsError } = await supabase
        .from('reservations')
        .select('*')
        .eq('date', todayStr);

      if (reservationsError) throw new Error(reservationsError.message);

      setCourts((courtsData as Court[]) || []);
      setReservations((reservationsData as Reservation[]) || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar datos de hoy');
    } finally {
      setLoading(false);
    }
  }, [today]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  // Calculate stats
  const stats = useMemo((): TodayStats => {
    const todayReservations = reservations.filter((r) => r.date === today);

    const totalSlots = courts.length * slotsPerCourt;
    const reserved = todayReservations.filter(
      (r) =>
        !r.block_reason &&
        (r.status === ReservationStatus.CONFIRMED || r.status === ReservationStatus.PAID)
    );
    const blocked = todayReservations.filter((r) => r.block_reason !== null);
    const pendingPayments = todayReservations.filter(
      (r) =>
        (r.status === ReservationStatus.CONFIRMED ||
          r.status === ReservationStatus.PENDING_CONFIRMATION) &&
        r.payment_status === PaymentStatus.PENDING
    );
    const confirmed = todayReservations.filter(
      (r) =>
        r.status === ReservationStatus.CONFIRMED &&
        r.payment_status !== PaymentStatus.PAID
    );
    const paid = todayReservations.filter(
      (r) =>
        r.status === ReservationStatus.PAID ||
        (r.status === ReservationStatus.CONFIRMED &&
          r.payment_status === PaymentStatus.PAID)
    );

    return {
      totalReservations: reserved.length,
      availableSlots: totalSlots - reserved.length - blocked.length,
      reservedSlots: reserved.length,
      blockedSlots: blocked.length,
      pendingPayments: pendingPayments.length,
      confirmedCount: confirmed.length,
      paidCount: paid.length,
    };
  }, [reservations, courts.length, today, slotsPerCourt]);

  // Calculate availability per court
  const courtAvailability = useMemo((): CourtAvailability[] => {
    return courts.map((court) => {
      const courtReservations = reservations.filter(
        (r) => r.court_id === court.id && r.date === today
      );
      const reservedForCourt = courtReservations.filter(
        (r) =>
          !r.block_reason &&
          (r.status === ReservationStatus.CONFIRMED ||
            r.status === ReservationStatus.PAID ||
            r.status === ReservationStatus.PENDING_CONFIRMATION)
      );
      const blockedForCourt = courtReservations.filter(
        (r) => r.block_reason !== null
      );
      const occupied = reservedForCourt.length + blockedForCourt.length;
      const available = slotsPerCourt - occupied;

      return {
        court,
        availableSlots: Math.max(0, available),
        totalSlots: slotsPerCourt,
        reservedSlots: reservedForCourt.length,
        blockedSlots: blockedForCourt.length,
        occupancyPercentage: slotsPerCourt > 0 ? (occupied / slotsPerCourt) * 100 : 0,
      };
    });
  }, [courts, reservations, today, slotsPerCourt]);

  return {
    reservations,
    courts,
    stats,
    courtAvailability,
    loading,
    error,
    refresh: fetchData,
  };
}

export default useTodaysReservations;