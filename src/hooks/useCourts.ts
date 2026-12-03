import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { Court } from '@/types';

export default function useCourts() {
  const [courts, setCourts] = useState<Court[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchCourts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase.from('courts').select('*').eq('is_active', true).order('name');
      if (fetchError) throw new Error(fetchError.message);
      setCourts(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar canchas');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchCourts(); }, [fetchCourts]);
  return { courts, loading, error, refetch: fetchCourts };
}