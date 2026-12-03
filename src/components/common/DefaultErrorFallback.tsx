import React from 'react';

interface DefaultErrorFallbackProps {
  /** The error that was caught */
  error: Error | null;
  /** Function to reset the error boundary and retry */
  onReset: () => void;
}

/**
 * Default error fallback UI displayed when an error boundary catches an error.
 * Provides a user-friendly error message with a retry option.
 */
export function DefaultErrorFallback({ error, onReset }: DefaultErrorFallbackProps): React.ReactElement {
  return (
    <div className="flex flex-col items-center justify-center p-8 text-center min-h-[200px]">
      {/* Error icon */}
      <div className="mb-4 p-3 bg-red-100 rounded-full">
        <svg
          className="w-8 h-8 text-red-600"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
          />
        </svg>
      </div>

      {/* Error title */}
      <h2 className="text-xl font-bold text-gray-900">
        Algo salió mal
      </h2>

      {/* Error message */}
      <p className="mt-2 text-gray-600 max-w-md">
        {error?.message || 'Ha ocurrido un error inesperado. Por favor, intenta nuevamente.'}
      </p>

      {/* Retry button */}
      <button
        onClick={onReset}
        className="mt-6 btn-primary"
        type="button"
        aria-label="Reintentar después del error"
      >
        <svg
          className="w-5 h-5 mr-2"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
          />
        </svg>
        Reintentar
      </button>
    </div>
  );
}

export default DefaultErrorFallback;