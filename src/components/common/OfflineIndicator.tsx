import { useOnlineStatus } from '@/hooks/useOnlineStatus';

interface OfflineIndicatorProps {
  className?: string;
}

/**
 * Component that displays an offline indicator when the user loses network connection
 */
export function OfflineIndicator({ className = '' }: OfflineIndicatorProps) {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      className={`bg-amber-500 text-white px-4 py-2 text-center flex items-center justify-center gap-2 ${className}`}
      role="alert"
      aria-live="polite"
    >
      <span aria-hidden="true">⚠️</span>
      <span>Sin conexión. Algunos cambios se guardarán cuando tengas conexión.</span>
    </div>
  );
}

export default OfflineIndicator;