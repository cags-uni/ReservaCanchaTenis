import { useCallback } from 'react';
import useOfflineQueueContext, {
  type PendingActionType,
  type PendingAction,
} from '@/context/OfflineContext';

/**
 * Hook for managing offline queue operations
 * Provides simple interface for adding and managing pending actions
 */
export function useOfflineQueue() {
  const context = useOfflineQueueContext();

  // Add a reservation to the offline queue
  const queueReservation = useCallback(
    (data: {
      courtId: number;
      date: string;
      startHour: number;
      customerName: string;
      customerPhone: string;
      paymentMethod: 'yape' | 'plin' | 'bank_transfer';
      price: number;
    }) => {
      context.addToQueue({
        type: 'reservation',
        data,
      });
    },
    [context]
  );

  // Add a cancellation to the offline queue
  const queueCancellation = useCallback(
    (reservationId: string, reason?: string) => {
      context.addToQueue({
        type: 'cancellation',
        data: { reservationId, reason },
      });
    },
    [context]
  );

  // Add a voucher upload to the offline queue
  const queueVoucherUpload = useCallback(
    (reservationId: string, file: File) => {
      context.addToQueue({
        type: 'voucher_upload',
        data: { reservationId, file },
      });
    },
    [context]
  );

  return {
    isOnline: context.isOnline,
    pendingActions: context.pendingActions,
    queueLength: context.queueLength,
    addToQueue: context.addToQueue,
    removeFromQueue: context.removeFromQueue,
    clearQueue: context.clearQueue,
    processQueue: context.processQueue,
    isProcessing: context.isProcessing,
    queueReservation,
    queueCancellation,
    queueVoucherUpload,
  };
}

export default useOfflineQueue;

// Export types for use elsewhere
export type { PendingActionType, PendingAction };