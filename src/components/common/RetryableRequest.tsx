import React from 'react';
import Button from './Button';
import Alert from './Alert';
import { classifyNetworkError, getUserMessage, NetworkError } from '@/utils/networkErrors';

interface RetryableRequestProps {
  /** The function to retry */
  onRetry: () => void;
  /** Whether a retry is currently in progress */
  isRetrying?: boolean;
  /** Optional error object or message */
  error?: unknown;
  /** Whether to show the error message */
  showError?: boolean;
  /** Custom error message to display */
  customErrorMessage?: string;
  /** Children to render when there's no error */
  children: React.ReactNode;
  /** Optional container className */
  className?: string;
  /** Maximum number of retry attempts shown */
  maxRetries?: number;
  /** Current retry attempt count */
  retryCount?: number;
  /** Callback when max retries are reached */
  onMaxRetriesReached?: () => void;
}

/**
 * Component for handling and displaying retryable request errors
 */
export function RetryableRequest({
  onRetry,
  isRetrying = false,
  error,
  showError = true,
  customErrorMessage,
  children,
  className = '',
  maxRetries = 3,
  retryCount = 0,
  onMaxRetriesReached,
}: RetryableRequestProps) {
  // Parse the error
  const networkError: NetworkError | null = error
    ? classifyNetworkError(error)
    : null;

  // Determine if we should show retry button
  const shouldRetry = networkError?.isRetryable ?? true;
  const hasReachedMaxRetries = retryCount >= maxRetries;

  // Handle max retries
  React.useEffect(() => {
    if (hasReachedMaxRetries && onMaxRetriesReached) {
      onMaxRetriesReached();
    }
  }, [hasReachedMaxRetries, onMaxRetriesReached]);

  // If there's no error, show children
  if (!error) {
    return <div className={className}>{children}</div>;
  }

  // Determine message to display
  const displayMessage = customErrorMessage || (networkError ? getUserMessage(networkError) : String(error));

  return (
    <div className={className}>
      {showError && (
        <Alert
          type={networkError?.type === 'server_error' ? 'warning' : 'error'}
          title={networkError?.type === 'offline' ? 'Sin conexión' : 'Error'}
          className="mb-4"
        >
          {displayMessage}
        </Alert>
      )}

      {/* Show retry information */}
      {shouldRetry && !hasReachedMaxRetries && (
        <div className="flex flex-col sm:flex-row items-center gap-4 p-4 bg-gray-50 rounded-lg">
          <div className="flex-1 text-sm text-gray-600">
            {retryCount > 0 && (
              <span className="block mb-1">
                Intento {retryCount} de {maxRetries}
              </span>
            )}
            <span>¿Deseas intentar nuevamente?</span>
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => {
                // Optionally save the action for later
                console.log('Save for later clicked');
              }}
              size="sm"
            >
              Guardar para después
            </Button>

            <Button
              onClick={onRetry}
              isLoading={isRetrying}
              disabled={isRetrying}
              size="sm"
            >
              {isRetrying ? 'Reintentando...' : 'Reintentar'}
            </Button>
          </div>
        </div>
      )}

      {/* Show max retries reached message */}
      {hasReachedMaxRetries && (
        <Alert
          type="warning"
          title="No se pudo completar la solicitud"
          className="mb-4"
        >
          Hemos intentado varias veces pero no fue posible completar la acción. Por favor verifica tu conexión e intenta más tarde.
        </Alert>
      )}

      {/* Show offline-specific actions */}
      {networkError?.type === 'offline' && (
        <div className="mt-4 p-3 bg-blue-50 text-blue-700 rounded-lg text-sm">
          <p className="font-medium mb-1">💡 Suggestion:</p>
          <p>Tu acción se guardará automáticamente cuando recuperes la conexión.</p>
        </div>
      )}
    </div>
  );
}

/**
 * Compact version of retryable request for use in forms
 */
interface CompactRetryProps {
  onRetry: () => void;
  isRetrying?: boolean;
  error?: unknown;
  buttonText?: string;
}

export function CompactRetry({
  onRetry,
  isRetrying = false,
  error,
  buttonText = 'Reintentar',
}: CompactRetryProps) {
  if (!error) {
    return null;
  }

  const networkError = error ? classifyNetworkError(error) : null;
  const shouldRetry = networkError?.isRetryable ?? true;

  if (!shouldRetry) {
    return null;
  }

  return (
    <div className="flex items-center justify-between p-3 bg-red-50 rounded-lg gap-4">
      <span className="text-sm text-red-700">
        {getUserMessage(networkError!)}
      </span>
      <Button
        variant="outline"
        size="sm"
        onClick={onRetry}
        isLoading={isRetrying}
        disabled={isRetrying}
      >
        {buttonText}
      </Button>
    </div>
  );
}

export default RetryableRequest;