import React from 'react';
import Spinner, { SpinnerSize } from './Spinner';

interface LoadingOverlayProps {
  /** Whether to show the overlay */
  visible?: boolean;
  /** Message to display below spinner */
  message?: string;
  /** Spinner size */
  size?: SpinnerSize;
  /** Background opacity */
  opacity?: 'light' | 'medium' | 'dark';
  /** Fullscreen mode */
  fullScreen?: boolean;
  /** Additional CSS classes */
  className?: string;
}

const LoadingOverlay: React.FC<LoadingOverlayProps> = ({
  visible = true,
  message,
  size = 'lg',
  opacity = 'medium',
  fullScreen = true,
  className = '',
}) => {
  if (!visible) return null;

  const opacityClasses = {
    light: 'bg-white/60',
    medium: 'bg-white/80',
    dark: 'bg-black/50',
  };

  const overlayStyles = fullScreen
    ? {
        position: 'fixed' as const,
        inset: 0,
        zIndex: 50,
      }
    : {
        position: 'absolute' as const,
        inset: 0,
        zIndex: 10,
      };

  return (
    <div
      className={`flex flex-col items-center justify-center ${opacityClasses[opacity]} backdrop-blur-sm ${className}`}
      style={overlayStyles}
      role="status"
      aria-live="polite"
    >
      <Spinner size={size} />
      {message && (
        <p className="mt-4 text-gray-700 font-medium text-sm">{message}</p>
      )}
      <span className="sr-only">Cargando...</span>
    </div>
  );
};

export default LoadingOverlay;