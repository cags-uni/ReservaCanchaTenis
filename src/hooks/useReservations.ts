import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import type { Reservation, ReservationStatus, PaymentStatus } from '@/types';

interface ReservationFilters {
  status?: ReservationStatus;
  paymentStatus?: PaymentStatus;
}

export default function useReservations(filters?: ReservationFilters) {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchReservations = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let query = supabase.from('reservations').select('*').order('date', { ascending: false });
      if (filters?.status) query = query.eq('status', filters.status);
      if (filters?.paymentStatus) query = query.eq('payment_status', filters.paymentStatus);

      const { data, error: fetchError } = await query;
      if (fetchError) throw new Error(fetchError.message);
      setReservations((data ?? []) as Reservation[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar reservas');
    } finally {
      setLoading(false);
    }
  }, [filters?.status, filters?.paymentStatus]);

  useEffect(() => {
    void fetchReservations();
  }, [fetchReservations]);

  const createReservation = async (reservation: Omit<Reservation, 'id' | 'created_at' | 'updated_at'>) => {
    const { data, error } = await supabase.from('reservations').insert([reservation] as never).select().single();
    if (error) throw new Error(error.message);
    setReservations(prev => [data as unknown as Reservation, ...prev]);
    return data as unknown as Reservation;
  };

  const updateReservation = async (id: string, updates: Partial<Reservation>) => {
    const { data, error } = await supabase.from('reservations').update(updates as never).eq('id', id).select().single();
    if (error) throw new Error(error.message);
    setReservations(prev => prev.map((r) => (r.id === id ? data as unknown as Reservation : r)));
    return data as unknown as Reservation;
  };

  return { reservations, loading, error, refetch: fetchReservations, createReservation, updateReservation };
}