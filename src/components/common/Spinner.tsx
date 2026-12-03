import React from 'react';

export type SpinnerSize = 'sm' | 'md' | 'lg' | 'xl';

interface SpinnerProps {
  /** Spinner size */
  size?: SpinnerSize;
  /** Accessible label */
  label?: string;
  /** Additional CSS classes */
  className?: string;
  /** Show as overlay covering the parent */
  overlay?: boolean;
  /** Message to display below spinner */
  message?: string;
}

const Spinner: React.FC<SpinnerProps> = ({
  size = 'md',
  label = 'Cargando',
  className = '',
  overlay = false,
  message,
}) => {
  const sizeClasses: Record<SpinnerSize, string> = {
    sm: 'h-4 w-4',
    md: 'h-8 w-8',
    lg: 'h-12 w-12',
    xl: 'h-16 w-16',
  };

  const baseSpinner = (
    <svg
      className={`animate-spin ${sizeClasses[size]} text-green-600`}
      fill="none"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );

  if (overlay) {
    return (
      <div
        className={`
          fixed inset-0 z-50 flex flex-col items-center justify-center
          bg-white/80 backdrop-blur-sm
          ${className}
        `.trim()}
        role="status"
        aria-live="polite"
      >
        {baseSpinner}
        {message && (
          <p className="mt-4 text-gray-600 font-medium">{message}</p>
        )}
        <span className="sr-only">{label}</span>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center justify-center ${className}`}
      role="status"
      aria-label={label}
    >
      {baseSpinner}
      <span className="sr-only">{label}</span>
      {message && !overlay && (
        <span className="ml-2 text-gray-600">{message}</span>
      )}
    </div>
  );
};

export default Spinner;