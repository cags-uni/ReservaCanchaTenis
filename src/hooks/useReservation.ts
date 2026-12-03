import { useState, useCallback } from 'react';
import type { ReservationData, ReservationDataWithVoucher, ReservationResponse } from '@/api/reservation';
import { createReservation } from '@/api/reservation';

// Reservation creation states
export type ReservationState = 
  | 'idle'
  | 'loading'
  | 'success'
  | 'error';

// Error details interface
export interface ReservationError {
  type: 'network' | 'validation' | 'duplicate' | 'server' | 'unknown';
  message: string;
}

// Hook return type
export interface UseReservationReturn {
  state: ReservationState;
  reservationId: string | null;
  error: ReservationError | null;
  createReservation: (data: ReservationData) => Promise<ReservationResponse>;
  createReservationWithVoucher: (data: ReservationDataWithVoucher) => Promise<ReservationResponse>;
  reset: () => void;
  clearError: () => void;
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;
}

/**
 * Hook for managing reservation creation state
 */
export default function useReservation(): UseReservationReturn {
  const [state, setState] = useState<ReservationState>('idle');
  const [reservationId, setReservationId] = useState<string | null>(null);
  const [error, setError] = useState<ReservationError | null>(null);

  /**
   * Create reservation without voucher
   */
  const createReservationFn = useCallback(async (data: ReservationData): Promise<ReservationResponse> => {
    setState('loading');
    setError(null);
    setReservationId(null);

    try {
      const response = await createReservation(data);
      
      if (response.success && response.reservationId) {
        setReservationId(response.reservationId);
        setState('success');
        return response;
      }

      // Determine error type
      let errorType: ReservationError['type'] = 'unknown';
      if (response.error === 'duplicate_reservation' || response.message?.includes('ya está reservado')) {
        errorType = 'duplicate';
      } else if (response.message?.includes('conexión')) {
        errorType = 'network';
      } else if (response.error) {
        errorType = 'server';
      }

      const errorData: ReservationError = {
        type: errorType,
        message: response.message || response.error || 'Error desconocido',
      };

      setError(errorData);
      setState('error');
      return response;
    } catch (err) {
      const errorData: ReservationError = {
        type: 'unknown',
        message: err instanceof Error ? err.message : 'Error desconocido',
      };
      setError(errorData);
      setState('error');
      return {
        success: false,
        message: errorData.message,
        error: errorData.message,
      };
    }
  }, []);

  /**
   * Create reservation with voucher
   */
  const createReservationWithVoucherFn = useCallback(async (data: ReservationDataWithVoucher): Promise<ReservationResponse> => {
    setState('loading');
    setError(null);
    setReservationId(null);

    try {
      const response = await createReservation(data);
      
      if (response.success && response.reservationId) {
        setReservationId(response.reservationId);
        setState('success');
        return response;
      }

      // Determine error type
      let errorType: ReservationError['type'] = 'unknown';
      if (response.error === 'duplicate_reservation' || response.message?.includes('ya está reservado')) {
        errorType = 'duplicate';
      } else if (response.message?.includes('conexión')) {
        errorType = 'network';
      } else if (response.error) {
        errorType = 'server';
      }

      const errorData: ReservationError = {
        type: errorType,
        message: response.message || response.error || 'Error desconocido',
      };

      setError(errorData);
      setState('error');
      return response;
    } catch (err) {
      const errorData: ReservationError = {
        type: 'unknown',
        message: err instanceof Error ? err.message : 'Error desconocido',
      };
      setError(errorData);
      setState('error');
      return {
        success: false,
        message: errorData.message,
        error: errorData.message,
      };
    }
  }, []);

  /**
   * Reset the hook state
   */
  const reset = useCallback(() => {
    setState('idle');
    setReservationId(null);
    setError(null);
  }, []);

  /**
   * Clear error without resetting other state
   */
  const clearError = useCallback(() => {
    if (state === 'error') {
      setState('idle');
      setError(null);
    }
  }, [state]);

  return {
    state,
    reservationId,
    error,
    createReservation: createReservationFn,
    createReservationWithVoucher: createReservationWithVoucherFn,
    reset,
    clearError,
    isLoading: state === 'loading',
    isSuccess: state === 'success',
    isError: state === 'error',
  };
}