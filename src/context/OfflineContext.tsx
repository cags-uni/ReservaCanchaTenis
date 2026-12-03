import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { useOnlineStatus } from '@/hooks/useOnlineStatus';
import type { ReservationData } from '@/api/reservation';

// ============================================
// Types
// ============================================

export type PendingActionType = 'reservation' | 'cancellation' | 'voucher_upload';

export interface PendingAction {
  id: string;
  type: PendingActionType;
  data: Record<string, unknown>;
  timestamp: number;
  retryCount: number;
}

interface OfflineContextType {
  isOnline: boolean;
  pendingActions: PendingAction[];
  queueLength: number;
  addToQueue: (action: Omit<PendingAction, 'id' | 'timestamp' | 'retryCount'>) => void;
  removeFromQueue: (id: string) => void;
  clearQueue: () => void;
  processQueue: () => Promise<void>;
  processQueueItem: (action: PendingAction) => Promise<boolean>;
  isProcessing: boolean;
}

const OfflineContext = createContext<OfflineContextType | undefined>(undefined);

// Define the shape of reservation data for offline storage
interface OfflineReservationData {
  courtId: number;
  date: string;
  startHour: number;
  customerName: string;
  customerPhone: string;
  paymentMethod: 'yape' | 'plin' | 'bank_transfer';
  price: number;
}

// IndexedDB constants
const DB_NAME = 'ReservaCanchaTenis';
const DB_VERSION = 1;
const STORE_NAME = 'offlineQueue';

// ============================================
// IndexedDB Helpers
// ============================================

async function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
  });
}

async function getAllFromQueue(): Promise<PendingAction[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readonly');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.getAll();

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}

async function addToDatabase(action: PendingAction): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put(action);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

async function removeFromDatabase(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.delete(id);

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

async function clearDatabase(): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.clear();

    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve();
  });
}

// ============================================
// Action Processors
// ============================================

const actionProcessors: Record<
  PendingActionType,
  (data: Record<string, unknown>) => Promise<boolean>
> = {
  reservation: async (data) => {
    // Dynamically import the reservation API to avoid circular dependencies
    const { createReservation } = await import('@/api/reservation');

    const reservationData: OfflineReservationData = {
      courtId: data.courtId as number,
      date: data.date as string,
      startHour: data.startHour as number,
      customerName: data.customerName as string,
      customerPhone: data.customerPhone as string,
      paymentMethod: data.paymentMethod as 'yape' | 'plin' | 'bank_transfer',
      price: data.price as number,
    };

    const result = await createReservation(reservationData);
    return result.success;
  },

  cancellation: async (data) => {
    // Dynamically import the reservation API
    const { cancelReservation } = await import('@/api/reservation');
    const reservationId = data.reservationId as string;
    const reason = data.reason as string | undefined;

    const result = await cancelReservation(reservationId, reason);
    return result.success;
  },

  voucher_upload: async (data) => {
    // Dynamically import the reservation API
    const { uploadReservationVoucher } = await import('@/api/reservation');

    const reservationId = data.reservationId as string;
    // For voucher upload, we need to handle File objects
    // This is a simplified version - in production, you'd store the file in IndexedDB
    const result = await uploadReservationVoucher(reservationId, data.file as File);
    return result.success;
  },
};

// ============================================
// Offline Provider Component
// ============================================

export function OfflineProvider({ children }: { children: ReactNode }) {
  const isOnline = useOnlineStatus();
  const [pendingActions, setPendingActions] = useState<PendingAction[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);

  // Load queue from IndexedDB on mount
  useEffect(() => {
    const loadQueue = async () => {
      try {
        const actions = await getAllFromQueue();
        setPendingActions(actions);
      } catch (error) {
        console.error('Error loading offline queue:', error);
      }
    };

    loadQueue();
  }, []);

  // Process queue when coming back online
  useEffect(() => {
    if (isOnline && pendingActions.length > 0 && !isProcessing) {
      processQueue();
    }
  }, [isOnline]);

  // Generate unique ID
  const generateId = (): string => {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  };

  // Add action to queue
  const addToQueue = useCallback(
    async (action: Omit<PendingAction, 'id' | 'timestamp' | 'retryCount'>) => {
      const newAction: PendingAction = {
        ...action,
        id: generateId(),
        timestamp: Date.now(),
        retryCount: 0,
      };

      try {
        await addToDatabase(newAction);
        setPendingActions((prev) => [...prev, newAction]);
      } catch (error) {
        console.error('Error adding to offline queue:', error);
        // Fallback to in-memory storage
        setPendingActions((prev) => [...prev, newAction]);
      }
    },
    []
  );

  // Remove action from queue
  const removeFromQueue = useCallback(async (id: string) => {
    try {
      await removeFromDatabase(id);
      setPendingActions((prev) => prev.filter((action) => action.id !== id));
    } catch (error) {
      console.error('Error removing from offline queue:', error);
      setPendingActions((prev) => prev.filter((action) => action.id !== id));
    }
  }, []);

  // Clear entire queue
  const clearQueue = useCallback(async () => {
    try {
      await clearDatabase();
      setPendingActions([]);
    } catch (error) {
      console.error('Error clearing offline queue:', error);
      setPendingActions([]);
    }
  }, []);

  // Process a single queue item
  const processQueueItem = useCallback(
    async (action: PendingAction): Promise<boolean> => {
      const processor = actionProcessors[action.type];
      if (!processor) {
        console.error(`No processor found for action type: ${action.type}`);
        return false;
      }

      try {
        const success = await processor(action.data);

        if (success) {
          await removeFromQueue(action.id);
        } else {
          // Increment retry count
          const updatedAction = { ...action, retryCount: action.retryCount + 1 };
          await addToDatabase(updatedAction);
          setPendingActions((prev) =>
            prev.map((a) => (a.id === action.id ? updatedAction : a))
          );
        }

        return success;
      } catch (error) {
        console.error(`Error processing action ${action.id}:`, error);
        // Increment retry count on error
        const updatedAction = { ...action, retryCount: action.retryCount + 1 };
        await addToDatabase(updatedAction);
        setPendingActions((prev) =>
          prev.map((a) => (a.id === action.id ? updatedAction : a))
        );
        return false;
      }
    },
    [removeFromQueue]
  );

  // Process entire queue
  const processQueue = useCallback(async () => {
    if (isProcessing || pendingActions.length === 0) {
      return;
    }

    setIsProcessing(true);

    try {
      // Sort by timestamp to process oldest first
      const sortedActions = [...pendingActions].sort(
        (a, b) => a.timestamp - b.timestamp
      );

      for (const action of sortedActions) {
        // Skip actions that have been tried too many times
        if (action.retryCount >= 3) {
          console.warn(
            `Action ${action.id} exceeded max retries, removing from queue`
          );
          await removeFromQueue(action.id);
          continue;
        }

        await processQueueItem(action);
      }
    } finally {
      setIsProcessing(false);
    }
  }, [pendingActions, isProcessing, processQueueItem, removeFromQueue]);

  // Value object for context
  const value: OfflineContextType = {
    isOnline,
    pendingActions,
    queueLength: pendingActions.length,
    addToQueue,
    removeFromQueue,
    clearQueue,
    processQueue,
    processQueueItem,
    isProcessing,
  };

  return (
    <OfflineContext.Provider value={value}>{children}</OfflineContext.Provider>
  );
}

// ============================================
// useOfflineQueue Hook
// ============================================

export default function useOfflineQueue(): OfflineContextType {
  const context = useContext(OfflineContext);
  if (context === undefined) {
    throw new Error(
      'useOfflineQueue must be used within an OfflineProvider'
    );
  }
  return context;
}

// ============================================
// Export types for use elsewhere
// ============================================

export type { OfflineContextType };