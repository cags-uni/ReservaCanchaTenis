import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { PaymentStatus, ReservationStatus } from '@/types';

/**
 * Hook to get the count of pending requests that need admin attention.
 *
 * Pending requests include:
 * - Reservations with payment_status = 'voucher_received' (vouchers awaiting confirmation)
 * - Reservations with status = 'pending_confirmation' (reservations awaiting approval)
 *
 * Uses real-time subscription to Supabase for instant updates.
 */
export default function usePendingCount(): number {
  const [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const fetchCount = useCallback(async () => {
    try {
      // Count vouchers awaiting confirmation
      const { count: voucherCount, error: voucherError } = await supabase
        .from('reservations')
        .select('*', { count: 'exact', head: true })
        .eq('payment_status', 'voucher_received' as PaymentStatus)
        .eq('status', 'confirmed' as ReservationStatus);

      // Count reservations pending confirmation
      const { count: pendingCount, error: pendingError } = await supabase
        .from('reservations')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending_confirmation' as ReservationStatus);

      if (voucherError || pendingError) {
        console.error('Error fetching pending count:', voucherError || pendingError);
        return;
      }

      const totalCount = (voucherCount ?? 0) + (pendingCount ?? 0);
      setCount(totalCount);
    } catch (error) {
      console.error('Error in fetchCount:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Initial fetch
    void fetchCount();

    // Set up real-time subscription
    const channel = supabase
      .channel('pending-count-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reservations',
          filter: "payment_status=eq.'voucher_received'",
        },
        () => {
          void fetchCount();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reservations',
          filter: "status=eq.'pending_confirmation'",
        },
        () => {
          void fetchCount();
        }
      )
      .subscribe();

    // Poll every 30 seconds as fallback
    const pollInterval = setInterval(() => {
      void fetchCount();
    }, 30000);

    return () => {
      clearInterval(pollInterval);
      void supabase.removeChannel(channel);
    };
  }, [fetchCount]);

  return count;
}