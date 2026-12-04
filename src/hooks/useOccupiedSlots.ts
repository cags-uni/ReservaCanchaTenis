import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';

interface OccupiedSlotRow {
  court_id: number;
  slot_date: string;
  start_hour: number;
  is_blocked: boolean;
}

export interface OccupiedSlot {
  isBlocked: boolean;
}

export const occupiedSlotKey = (courtId: number, date: string, hour: number) =>
  `${courtId}|${date}|${hour}`;

/**
 * Occupied (reserved or blocked) slots between two dates, for any visitor.
 * Uses the get_occupied_slots() SQL function, which returns no personal data
 * and is not limited by the per-user RLS policy on `reservations`.
 */
export function useOccupiedSlots(from: string, to: string) {
  const [rows, setRows] = useState<OccupiedSlotRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadedOnce = useRef(false);

  const fetchSlots = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      const { data, error: rpcError } = await supabase.rpc('get_occupied_slots', {
        p_from: from,
        p_to: to,
      });
      if (rpcError) {
        setError(`No se pudo cargar la disponibilidad: ${rpcError.message}`);
      } else {
        setRows((data ?? []) as OccupiedSlotRow[]);
        loadedOnce.current = true;
      }
      setLoading(false);
    },
    [from, to]
  );

  useEffect(() => {
    void fetchSlots();
  }, [fetchSlots]);

  // Refresh quietly when the user comes back to the tab
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && loadedOnce.current) {
        void fetchSlots(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [fetchSlots]);

  const occupied = useMemo(() => {
    const map = new Map<string, OccupiedSlot>();
    rows.forEach((r) =>
      map.set(occupiedSlotKey(r.court_id, r.slot_date, r.start_hour), {
        isBlocked: r.is_blocked,
      })
    );
    return map;
  }, [rows]);

  return { occupied, loading, error, refetch: fetchSlots };
}

export default useOccupiedSlots;