/**
 * Database Error Handling Hook
 * Provides error handling utilities for components that interact with the database
 */

import useToast from './useToast';
import {
  handleDatabaseError,
  handleReservationError,
  handleCourtError,
  handleBlockedSlotError,
  HandledError,
  logDatabaseError,
} from '@/utils/databaseErrors';

export interface ErrorHandlerOptions {
  /** Component or operation name for logging */
  context: string;
  /** Optional table name for logging */
  table?: string;
  /** Optional record ID for logging */
  recordId?: string;
  /** Optional fallback message to show instead of derived message */
  fallbackMessage?: string;
  /** Whether to suppress showing the error message to user */
  silent?: boolean;
  /** Callback when error should be retried */
  onRetry?: () => void;
  /** Callback when error is critical (no retry possible) */
  onCritical?: () => void;
}

export interface DatabaseErrorHandlers {
  /** Handle generic database errors */
  handleDatabaseError: (error: any, options?: Partial<ErrorHandlerOptions>) => boolean;
  /** Handle reservation-specific errors */
  handleReservationError: (error: any, options?: Partial<ErrorHandlerOptions>) => boolean;
  /** Handle court-specific errors */
  handleCourtError: (error: any, options?: Partial<ErrorHandlerOptions>) => boolean;
  /** Handle blocked slot errors */
  handleBlockedSlotError: (error: any, options?: Partial<ErrorHandlerOptions>) => boolean;
  /** Log error without showing to user */
  logError: (error: any, context: string, additionalInfo?: Record<string, unknown>) => void;
}

/**
 * Hook for handling database errors with consistent UI feedback and logging
 */
export function useDatabaseErrors(): DatabaseErrorHandlers {
  const { showError, showWarning } = useToast();

  /**
   * Common error handling function used by all handlers
   */
  function processError(
    error: any,
    handler: (error: any) => HandledError,
    providedOptions: Partial<ErrorHandlerOptions> = {}
  ): boolean {
    const options = providedOptions as ErrorHandlerOptions;
    const result = handler(error);

    // Log the error with context
    logDatabaseError(error, {
      operation: options.context || 'Unknown operation',
      table: options.table,
      recordId: options.recordId,
    });

    // Show error to user unless silent
    if (!options.silent) {
      showError(options.fallbackMessage || result.userMessage);
    }

    // Handle retry or critical callbacks
    if (result.shouldRetry && options.onRetry) {
      options.onRetry();
    } else if (!result.shouldRetry && options.onCritical) {
      options.onCritical();
    }

    return result.shouldRetry;
  }

  return {
    /**
     * Handle generic database errors
     */
    handleDatabaseError: (error: any, options?: Partial<ErrorHandlerOptions>): boolean => {
      return processError(error, handleDatabaseError, options);
    },

    /**
     * Handle reservation-specific errors
     */
    handleReservationError: (error: any, options?: Partial<ErrorHandlerOptions>): boolean => {
      return processError(error, handleReservationError, {
        ...options,
        table: options?.table || 'reservations',
      });
    },

    /**
     * Handle court-specific errors
     */
    handleCourtError: (error: any, options?: Partial<ErrorHandlerOptions>): boolean => {
      return processError(error, handleCourtError, {
        ...options,
        table: options?.table || 'courts',
      });
    },

    /**
     * Handle blocked slot errors
     */
    handleBlockedSlotError: (error: any, options?: Partial<ErrorHandlerOptions>): boolean => {
      return processError(error, handleBlockedSlotError, {
        ...options,
        table: options?.table || 'reservations',
      });
    },

    /**
     * Log error without showing to user
     */
    logError: (error: any, context: string, additionalInfo?: Record<string, unknown>): void => {
      logDatabaseError(error, {
        operation: context,
        additionalInfo,
      });
    },
  };
}

/**
 * Wrapper component for handling errors in async operations
 * Returns an object with error handling utilities
 */
export function createErrorHandler(context: string, table?: string) {
  const { showError, showWarning } = useToast();

  const handleError = (
    error: any,
    options?: {
      fallbackMessage?: string;
      silent?: boolean;
      onRetry?: () => void;
      onCritical?: () => void;
    }
  ): boolean => {
    const result = handleDatabaseError(error);

    logDatabaseError(error, {
      operation: context,
      table,
    });

    if (!options?.silent) {
      showError(options?.fallbackMessage || result.userMessage);
    }

    if (result.shouldRetry && options?.onRetry) {
      options.onRetry();
    } else if (!result.shouldRetry && options?.onCritical) {
      options.onCritical();
    }

    return result.shouldRetry;
  };

  const handleReservationSpecificError = (
    error: any,
    options?: {
      fallbackMessage?: string;
      silent?: boolean;
      onRetry?: () => void;
      onCritical?: () => void;
    }
  ): boolean => {
    const result = handleReservationError(error);

    logDatabaseError(error, {
      operation: context,
      table: table || 'reservations',
    });

    if (!options?.silent) {
      showError(options?.fallbackMessage || result.userMessage);
    }

    if (result.shouldRetry && options?.onRetry) {
      options.onRetry();
    } else if (!result.shouldRetry && options?.onCritical) {
      options.onCritical();
    }

    return result.shouldRetry;
  };

  return {
    handleError,
    handleReservationSpecificError,
    logError: (error: any, additionalInfo?: Record<string, unknown>) => {
      logDatabaseError(error, { operation: context, table, additionalInfo });
    },
  };
}

export default useDatabaseErrors;