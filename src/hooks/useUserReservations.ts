import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import { Reservation, ReservationStatus } from '@/types';
import { getTodayInLima, compareDates } from '@/lib/dateUtils';

interface UseUserReservationsOptions {
  /**
   * Filter type for reservations
   * - 'all': Show all reservations
   * - 'upcoming': Show future reservations
   * - 'past': Show past reservations
   * - 'cancelled': Show only cancelled reservations
   */
  filter?: 'all' | 'upcoming' | 'past' | 'cancelled';
  /** Enable real-time updates */
  enableRealtime?: boolean;
}

interface UseUserReservationsReturn {
  /** All reservations matching filter */
  reservations: Reservation[];
  /** Only upcoming reservations */
  upcomingReservations: Reservation[];
  /** Only past reservations */
  pastReservations: Reservation[];
  /** Loading state */
  loading: boolean;
  /** Error message if any */
  error: string | null;
  /** Refresh reservations */
  refresh: () => Promise<void>;
  /** Count of upcoming reservations */
  upcomingCount: number;
  /** Count of past reservations */
  pastCount: number;
  /** Total count */
  totalCount: number;
}

interface OwnerFilter {
  column: 'user_id' | 'customer_phone';
  value: string;
}

/**
 * Who "my reservations" belong to. A logged-in user is matched by account, so
 * reservations stay visible even when each one was booked with a different
 * WhatsApp number. Without a session it falls back to the phone saved in the
 * browser.
 */
async function getOwnerFilter(): Promise<OwnerFilter | null> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user?.id;
  if (userId) return { column: 'user_id', value: userId };

  const phone = localStorage.getItem('customerPhone');
  return phone ? { column: 'customer_phone', value: phone } : null;
}

export function useUserReservations(
  options: UseUserReservationsOptions = {}
): UseUserReservationsReturn {
  const { filter = 'all', enableRealtime = false } = options;

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReservations = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const owner = await getOwnerFilter();
      if (!owner) {
        setError('No se encontr\u00f3 el n\u00famero de tel\u00e9fono');
        setLoading(false);
        return;
      }

      const { data, error: fetchError } = await supabase
        .from('reservations')
        .select('*')
        .eq(owner.column, owner.value)
        .order('date', { ascending: false })
        .order('start_hour', { ascending: false });

      if (fetchError) throw new Error(fetchError.message);

      setReservations((data ?? []) as Reservation[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar reservas');
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial fetch
  useEffect(() => {
    void fetchReservations();
  }, [fetchReservations]);

  // Real-time subscription
  useEffect(() => {
    if (!enableRealtime) return;

    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    void getOwnerFilter().then((owner) => {
      if (cancelled || !owner) return;

      channel = supabase
        .channel('user-reservations-changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'reservations',
            filter: `${owner.column}=eq.${owner.value}`,
          },
          () => {
            // Refetch when there's any change to the user's reservations
            void fetchReservations();
          }
        )
        .subscribe();
    });

    return () => {
      cancelled = true;
      if (channel) void supabase.removeChannel(channel);
    };
  }, [fetchReservations, enableRealtime]);

  // Filter reservations
  const { upcoming, past, cancelled } = useMemo(() => {
    const today = getTodayInLima();
    const now = new Date().getHours();

    return {
      upcoming: reservations.filter(
        (r) =>
          compareDates(r.date, today) > 0 ||
          (compareDates(r.date, today) === 0 && r.start_hour > now)
      ),
      past: reservations.filter(
        (r) =>
          compareDates(r.date, today) < 0 ||
          (compareDates(r.date, today) === 0 && r.start_hour <= now)
      ),
      cancelled: reservations.filter(
        (r) => r.status === ReservationStatus.REJECTED
      ),
    };
  }, [reservations]);

  // Filter based on options
  const filteredReservations = useMemo(() => {
    switch (filter) {
      case 'upcoming':
        return upcoming;
      case 'past':
        return past;
      case 'cancelled':
        return cancelled;
      default:
        return reservations;
    }
  }, [reservations, upcoming, past, cancelled, filter]);

  return {
    reservations: filteredReservations,
    upcomingReservations: upcoming,
    pastReservations: past,
    loading,
    error,
    refresh: fetchReservations,
    upcomingCount: upcoming.length,
    pastCount: past.length,
    totalCount: reservations.length,
  };
}

export default useUserReservations;