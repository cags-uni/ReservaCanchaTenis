import { useState, useCallback } from 'react';

type AsyncStatus = 'idle' | 'pending' | 'success' | 'error';

interface UseAsyncOptions<T> {
  onSuccess?: (data: T) => void;
  onError?: (error: Error) => void;
}

interface UseAsyncResult<T> {
  /** Current status of the async operation */
  status: AsyncStatus;
  /** Whether the operation is in progress */
  isLoading: boolean;
  /** Whether the operation completed successfully */
  isSuccess: boolean;
  /** Whether the operation failed */
  isError: boolean;
  /** Error if the operation failed */
  error: Error | null;
  /** Execute the async function */
  execute: (...args: unknown[]) => Promise<T>;
  /** Reset the async state */
  reset: () => void;
}

/**
 * Hook for managing async operations with loading state
 */
function useAsync<T>(
  asyncFunction: (...args: unknown[]) => Promise<T>,
  options: UseAsyncOptions<T> = {}
): UseAsyncResult<T> {
  const { onSuccess, onError } = options;

  const [status, setStatus] = useState<AsyncStatus>('idle');
  const [error, setError] = useState<Error | null>(null);

  const isLoading = status === 'pending';
  const isSuccess = status === 'success';
  const isError = status === 'error';

  const execute = useCallback(
    async (...args: unknown[]): Promise<T> => {
      try {
        setStatus('pending');
        setError(null);

        const result = await asyncFunction(...args);

        setStatus('success');
        onSuccess?.(result);

        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setStatus('error');
        setError(error);
        onError?.(error);
        throw error;
      }
    },
    [asyncFunction, onSuccess, onError]
  );

  const reset = useCallback(() => {
    setStatus('idle');
    setError(null);
  }, []);

  return {
    status,
    isLoading,
    isSuccess,
    isError,
    error,
    execute,
    reset,
  };
}

export default useAsync;
export type { AsyncStatus, UseAsyncOptions, UseAsyncResult };