import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { FareRange } from '@/types';

export default function useFareRanges() {
  const [fareRanges, setFareRanges] = useState<FareRange[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchFareRanges = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase.from('fare_ranges').select('*').eq('is_active', true).order('start_hour');
      if (fetchError) throw new Error(fetchError.message);
      setFareRanges(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar tarifas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchFareRanges(); }, [fetchFareRanges]);

  // One fare per hour range, the same for every court
  const getPriceForHour = useCallback((hour: number): number => {
    const range = fareRanges.find((r) => hour >= r.start_hour && hour < r.end_hour);
    return range?.price || 0;
  }, [fareRanges]);

  return { fareRanges, loading, error, refetch: fetchFareRanges, getPriceForHour };
}