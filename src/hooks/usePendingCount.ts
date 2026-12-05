import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';

// Supabase hands out the same channel to every caller that asks for the same name, and
// refuses new listeners once it is subscribed. The same counter is used in several
// places at once (menu and dashboard), so each caller gets a channel of its own.
let nextInstance = 0;

/**
 * Counts reservations matching the given equality filters, kept up to date
 * with a real-time subscription (and a 30 s poll as fallback).
 */
function useReservationCount(channelName: string, filters: Array<[string, string]>): number {
  const [count, setCount] = useState(0);
  const instance = useRef<number | null>(null);
  if (instance.current === null) instance.current = ++nextInstance;

  // A stable key so the effect does not restart on every render
  const filterKey = JSON.stringify(filters);

  const fetchCount = useCallback(async () => {
    try {
      let query = supabase.from('reservations').select('*', { count: 'exact', head: true });
      for (const [column, value] of JSON.parse(filterKey) as Array<[string, string]>) {
        query = query.eq(column, value);
      }

      const { count: total, error } = await query;
      if (error) {
        console.error('Error fetching pending count:', error);
        return;
      }
      setCount(total ?? 0);
    } catch (error) {
      console.error('Error in fetchCount:', error);
    }
  }, [filterKey]);

  useEffect(() => {
    void fetchCount();

    const channel = supabase
      .channel(`${channelName}-${instance.current}`)
      // Any change in reservations (new request, confirmation, comprobante...) can move the count
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations' }, () => {
        void fetchCount();
      })
      .subscribe();

    const pollInterval = setInterval(() => {
      void fetchCount();
    }, 30000);

    return () => {
      clearInterval(pollInterval);
      void supabase.removeChannel(channel);
    };
  }, [channelName, fetchCount]);

  return count;
}

/**
 * Reservation requests waiting for the administrator (status = pending_confirmation).
 * It is exactly what the "Solicitudes Pendientes" screen lists.
 */
export default function usePendingCount(): number {
  return useReservationCount('pending-requests-count', [['status', 'pending_confirmation']]);
}

/**
 * Confirmed reservations whose comprobante(s) wait for the administrator's review.
 * They are reviewed in "Pagos", not in "Solicitudes Pendientes".
 */
export function usePendingPaymentsCount(): number {
  return useReservationCount('pending-payments-count', [
    ['status', 'confirmed'],
    ['payment_status', 'voucher_received'],
  ]);
}