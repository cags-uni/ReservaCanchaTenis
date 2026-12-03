import { useState, useEffect, useCallback } from 'react';

/**
 * Network status information
 */
export interface NetworkStatus {
  /** Whether the browser is online */
  isOnline: boolean;
  /** Effective network type (if available) */
  networkType: NetworkType | null;
  /** Whether the connection is saveable (data-saver is off) */
  isConnectionExpensive: boolean | null;
  /** Download bandwidth in Mbps (if available) */
  downlink: number | null;
  /** Round-trip time in ms (if available) */
  rtt: number | null;
}

/**
 * Network types as reported by the Network Information API
 */
export type NetworkType =
  | 'slow-2g'
  | '2g'
  | '3g'
  | '4g'
  | 'unknown';

// Type declarations for Network Information API
interface ConnectionInformation {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  saveData?: boolean;
  downlink?: number;
  rtt?: number;
  addEventListener(type: string, listener: EventListener): void;
  removeEventListener(type: string, listener: EventListener): void;
}

interface NavigatorWithConnection extends Navigator {
  connection?: ConnectionInformation;
}

/**
 * Hook to detect and monitor network status
 * Provides more detailed information than useOnlineStatus
 */
export function useNetworkStatus(): NetworkStatus {
  const [status, setStatus] = useState<NetworkStatus>(() => ({
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    networkType: null,
    isConnectionExpensive: null,
    downlink: null,
    rtt: null,
  }));

  useEffect(() => {
    // Check if Network Information API is available
    const nav = navigator as NavigatorWithConnection;
    const isNetworkInfoSupported = 'connection' in nav;

    const updateStatus = () => {
      if (isNetworkInfoSupported && nav.connection) {
        const connection = nav.connection;

        setStatus((prev) => ({
          ...prev,
          isOnline: navigator.onLine,
          networkType: (connection.effectiveType as NetworkType) || null,
          isConnectionExpensive: connection.saveData ?? null,
          downlink: connection.downlink ?? null,
          rtt: connection.rtt ?? null,
        }));
      } else {
        setStatus((prev) => ({
          ...prev,
          isOnline: navigator.onLine,
        }));
      }
    };

    // Initial status
    updateStatus();

    // Event listeners
    const handleOnline = () => {
      setStatus((prev) => ({ ...prev, isOnline: true }));
    };

    const handleOffline = () => {
      setStatus((prev) => ({ ...prev, isOnline: false }));
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Network Information API event listener
    if (isNetworkInfoSupported && nav.connection) {
      const connection = nav.connection;

      const handleConnectionChange = () => {
        updateStatus();
      };

      connection.addEventListener('change', handleConnectionChange);

      return () => {
        connection.removeEventListener('change', handleConnectionChange);
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return status;
}

/**
 * Get a human-readable description of the current network status
 */
export function getNetworkDescription(status: NetworkStatus): string {
  if (!status.isOnline) {
    return 'Sin conexión';
  }

  switch (status.networkType) {
    case 'slow-2g':
      return 'Conexión muy lenta (2G)';
    case '2g':
      return 'Conexión lenta (2G)';
    case '3g':
      return 'Conexión móvil (3G)';
    case '4g':
      return 'Conexión rápida (4G)';
    default:
      return 'Conectado';
  }
}

/**
 * Hook that provides callbacks for network status changes
 */
export function useNetworkStatusCallbacks() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);

  const onOnline = useCallback(() => {
    setIsOnline(true);
  }, []);

  const onOffline = useCallback(() => {
    setIsOnline(false);
  }, []);

  useEffect(() => {
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [onOnline, onOffline]);

  return { isOnline, setIsOnline };
}

export default useNetworkStatus;