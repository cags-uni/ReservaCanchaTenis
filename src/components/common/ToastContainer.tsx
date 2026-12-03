import React from 'react';
import useToast from '@/hooks/useToast';
import ToastItem from './Toast';

/**
 * ToastContainer displays a stack of toast notifications.
 * Positioned at the top-right corner of the viewport.
 */
const ToastContainer: React.FC = () => {
  const { toasts, dismiss } = useToast();

  // Don't render if there are no toasts
  if (toasts.length === 0) {
    return null;
  }

  return (
    <div
      className="fixed top-4 right-4 z-50 flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
      aria-label="Notificaciones"
    >
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="pointer-events-auto"
        >
          <ToastItem toast={toast} onDismiss={dismiss} />
        </div>
      ))}
    </div>
  );
};

export default ToastContainer;