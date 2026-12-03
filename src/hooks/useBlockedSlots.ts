import { useState, useEffect, useCallback, useMemo } from 'react';
import { supabase } from '@/lib/supabase';
import type { Reservation } from '@/types';

interface UseBlockedSlotsOptions {
  /** Filter by specific date */
  date?: string;
  /** Filter by court ID */
  courtId?: number;
  /** Enable real-time updates */
  enableRealtime?: boolean;
}

interface UseBlockedSlotsReturn {
  /** Blocked slots matching filters */
  blockedSlots: Reservation[];
  /** Loading state */
  loading: boolean;
  /** Error message */
  error: string | null;
  /** Refresh blocked slots */
  refresh: () => Promise<void>;
  /** Count of blocked slots */
  count: number;
}

export function useBlockedSlots(
  options: UseBlockedSlotsOptions = {}
): UseBlockedSlotsReturn {
  const { date, courtId, enableRealtime = false } = options;

  const [blockedSlots, setBlockedSlots] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBlockedSlots = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      let query = supabase
        .from('reservations')
        .select('*')
        .not('block_reason', 'is', null)
        .order('date', { ascending: true })
        .order('start_hour', { ascending: true });

      if (date) {
        query = query.eq('date', date);
      }
      if (courtId !== undefined) {
        query = query.eq('court_id', courtId);
      }

      const { data, error: fetchError } = await query;

      if (fetchError) throw new Error(fetchError.message);

      setBlockedSlots((data ?? []) as Reservation[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar horarios bloqueados');
    } finally {
      setLoading(false);
    }
  }, [date, courtId]);

  useEffect(() => {
    void fetchBlockedSlots();
  }, [fetchBlockedSlots]);

  // Real-time subscription
  useEffect(() => {
    if (!enableRealtime) return;

    const channel = supabase
      .channel('blocked-slots-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reservations',
          filter: 'block_reason=not.is.null',
        },
        () => {
          void fetchBlockedSlots();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [fetchBlockedSlots, enableRealtime]);

  return {
    blockedSlots,
    loading,
    error,
    refresh: fetchBlockedSlots,
    count: blockedSlots.length,
  };
}

export default useBlockedSlots;