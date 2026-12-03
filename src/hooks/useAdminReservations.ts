import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { Reservation, ReservationStatus, PaymentStatus } from '@/types';

interface UseAdminReservationsOptions {
  /** Start date for filtering */
  startDate?: string;
  /** End date for filtering */
  endDate?: string;
  /** Filter by status */
  status?: ReservationStatus | 'all';
  /** Filter by payment status */
  paymentStatus?: PaymentStatus | 'all';
  /** Enable real-time updates */
  enableRealtime?: boolean;
}

interface UseAdminReservationsReturn {
  /** All reservations matching filters */
  reservations: Reservation[];
  /** Pending confirmations count */
  pendingConfirmations: number;
  /** Vouchers received count */
  vouchersReceived: number;
  /** Loading state */
  loading: boolean;
  /** Error message */
  error: string | null;
  /** Refresh data */
  refresh: () => Promise<void>;
  /** Recent activity (last 5 reservations) */
  recentActivity: Reservation[];
}

export function useAdminReservations(
  options: UseAdminReservationsOptions = {}
): UseAdminReservationsReturn {
  const {
    startDate,
    endDate,
    status = 'all',
    paymentStatus = 'all',
    enableRealtime = false,
  } = options;

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReservations = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      let query = supabase
        .from('reservations')
        .select('*')
        .order('created_at', { ascending: false });

      if (startDate) {
        query = query.gte('date', startDate);
      }
      if (endDate) {
        query = query.lte('date', endDate);
      }
      if (status !== 'all') {
        query = query.eq('status', status);
      }
      if (paymentStatus !== 'all') {
        query = query.eq('payment_status', paymentStatus);
      }

      const { data, error: fetchError } = await query;

      if (fetchError) throw new Error(fetchError.message);

      setReservations((data ?? []) as Reservation[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar reservas');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, status, paymentStatus]);

  useEffect(() => {
    void fetchReservations();
  }, [fetchReservations]);

  // Real-time subscription
  useEffect(() => {
    if (!enableRealtime) return;

    const channel = supabase
      .channel('admin-reservations-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reservations',
        },
        () => {
          void fetchReservations();
        }
      )
      .subscribe();

    // Fallback polling every 30 seconds
    const pollInterval = setInterval(() => {
      void fetchReservations();
    }, 30000);

    return () => {
      clearInterval(pollInterval);
      void supabase.removeChannel(channel);
    };
  }, [fetchReservations, enableRealtime]);

  // Calculate counts
  const pendingConfirmations = useMemo(
    () =>
      reservations.filter((r) => r.status === ReservationStatus.PENDING_CONFIRMATION)
        .length,
    [reservations]
  );

  const vouchersReceived = useMemo(
    () =>
      reservations.filter(
        (r) =>
          r.payment_status === PaymentStatus.VOUCHER_RECEIVED &&
          r.status === ReservationStatus.CONFIRMED
      ).length,
    [reservations]
  );

  // Recent activity (last 5)
  const recentActivity = useMemo(() => {
    return reservations.slice(0, 5);
  }, [reservations]);

  return {
    reservations,
    pendingConfirmations,
    vouchersReceived,
    loading,
    error,
    refresh: fetchReservations,
    recentActivity,
  };
}

export default useAdminReservations;