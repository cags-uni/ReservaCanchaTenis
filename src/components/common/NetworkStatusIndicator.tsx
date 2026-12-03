import { useNetworkStatus, getNetworkDescription } from '@/hooks/useNetworkStatus';
import { useEffect, useState } from 'react';

/**
 * Network status indicator component
 * Shows a banner when offline and detailed status when online
 */
export function NetworkStatusIndicator() {
  const status = useNetworkStatus();
  const [showDetails, setShowDetails] = useState(false);

  // Auto-hide after 5 seconds when coming back online
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (!status.isOnline) {
      setWasOffline(true);
    } else if (wasOffline && status.isOnline) {
      // Show for a bit after coming back online
      const timer = setTimeout(() => {
        setWasOffline(false);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [status.isOnline, wasOffline]);

  // If online and not recently offline, don't show anything
  if (status.isOnline && !wasOffline && !showDetails) {
    return null;
  }

  if (!status.isOnline) {
    return (
      <div
        className="bg-amber-500 text-white px-4 py-3 flex items-center justify-center gap-3 animate-pulse"
        role="alert"
        aria-live="polite"
        aria-label="Indicador de conexión"
      >
        <svg
          className="w-5 h-5 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M18.364 5.636a9 9 0 010 12.728m0 0l-2.829-2.829m2.829 2.829L21 21M15.536 8.464a5 5 0 010 7.072m0 0l-2.829-2.829m-4.243 2.829a4.978 4.978 0 01-1.414-2.83m-1.414 5.658a9 9 0 01-2.167-9.238m7.824 2.167a1 1 0 111.414 1.414m-1.414-1.414L3 3m8.293 8.293l1.414 1.414"
          />
        </svg>
        <span className="font-medium">Sin conexión a internet</span>
        <span className="text-sm opacity-90">(Modo offline activo)</span>
      </div>
    );
  }

  // Show reconnected message briefly
  if (wasOffline && status.isOnline) {
    return (
      <div
        className="bg-green-500 text-white px-4 py-3 flex items-center justify-center gap-3"
        role="status"
        aria-live="polite"
      >
        <svg
          className="w-5 h-5 flex-shrink-0"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M5 13l4 4L19 7"
          />
        </svg>
        <span className="font-medium">Conexión restaurada</span>
        <span className="text-sm opacity-90">Sincronizando cambios...</span>
      </div>
    );
  }

  // Show online status indicator (collapsed mode)
  return (
    <div
      className="bg-green-50 text-green-700 px-3 py-1.5 text-sm flex items-center justify-center gap-2"
      role="status"
      aria-live="polite"
    >
      <span
        className="w-2 h-2 bg-green-500 rounded-full"
        aria-hidden="true"
      />
      <span>{getNetworkDescription(status)}</span>
    </div>
  );
}

export default NetworkStatusIndicator;