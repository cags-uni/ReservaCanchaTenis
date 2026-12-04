/**
 * Network error utilities for classifying and handling network-related errors
 */

/**
 * Network error types
 */
export type NetworkErrorType =
  | 'offline'
  | 'timeout'
  | 'server_error'
  | 'client_error'
  | 'unknown';

/**
 * Structured network error information
 */
export interface NetworkError {
  type: NetworkErrorType;
  statusCode?: number;
  message: string;
  isRetryable: boolean;
}

/**
 * Classify a network error based on its properties
 */
export function classifyNetworkError(error: unknown): NetworkError {
  // Handle null/undefined
  if (error == null) {
    return {
      type: 'unknown',
      message: 'Error desconocido',
      isRetryable: true,
    };
  }

  // A plain string is treated as the error message
  const err: Record<string, unknown> =
    typeof error === 'string' ? { message: error } : (error as Record<string, unknown>);

  // Check if navigator is offline
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      type: 'offline',
      message: 'Sin conexión a internet',
      isRetryable: true,
    };
  }

  // Check for fetch abort (timeout)
  if (err.name === 'AbortError' || err.name === 'TimeoutError') {
    return {
      type: 'timeout',
      message: 'La solicitud tardó demasiado',
      isRetryable: true,
    };
  }

  // Check HTTP status codes
  if (err.status) {
    const statusCode = typeof err.status === 'number' ? err.status : parseInt(String(err.status), 10);

    switch (statusCode) {
      case 400:
        return {
          type: 'client_error',
          statusCode: 400,
          message: 'Solicitud inválida',
          isRetryable: false,
        };
      case 401:
        return {
          type: 'client_error',
          statusCode: 401,
          message: 'Sesión expirada. Por favor inicia sesión de nuevo',
          isRetryable: false,
        };
      case 403:
        return {
          type: 'client_error',
          statusCode: 403,
          message: 'No tienes permiso para esta acción',
          isRetryable: false,
        };
      case 404:
        return {
          type: 'client_error',
          statusCode: 404,
          message: 'Recurso no encontrado',
          isRetryable: false,
        };
      case 409:
        return {
          type: 'client_error',
          statusCode: 409,
          message: 'Conflicto: el recurso ya existe o fue modificado',
          isRetryable: true,
        };
      case 422:
        return {
          type: 'client_error',
          statusCode: 422,
          message: 'Datos inválidos',
          isRetryable: false,
        };
      case 429:
        return {
          type: 'client_error',
          statusCode: 429,
          message: 'Demasiadas solicitudes. Por favor espera un momento',
          isRetryable: true,
        };
      case 500:
      case 501:
      case 502:
      case 503:
      case 504:
        return {
          type: 'server_error',
          statusCode,
          message: 'Error del servidor. Por favor intenta más tarde',
          isRetryable: true,
        };
      default:
        return {
          type: 'client_error',
          statusCode,
          message: `Error ${statusCode}`,
          isRetryable: statusCode >= 500,
        };
    }
  }

  // Check for Supabase error codes
  if (err.code) {
    const code = err.code as string;
    switch (code) {
      case 'PGRST116':
        return {
          type: 'client_error',
          message: 'Recurso no encontrado',
          isRetryable: false,
        };
      case 'PGRST301':
        return {
          type: 'client_error',
          message: 'Conflicto de datos',
          isRetryable: true,
        };
      case '23505':
        return {
          type: 'client_error',
          message: 'Ya existe un registro con estos datos',
          isRetryable: false,
        };
      case '23503':
        return {
          type: 'client_error',
          message: 'Referencia inválida',
          isRetryable: false,
        };
    }
  }

  // Check error message for common patterns
  const rawMessage = err.message ? String(err.message) : '';
  const errorMessage = rawMessage.toLowerCase();

  if (errorMessage.includes('network') || errorMessage.includes('fetch')) {
    return {
      type: 'unknown',
      message: 'Error de red. Por favor verifica tu conexión',
      isRetryable: true,
    };
  }

  if (errorMessage.includes('timeout') || errorMessage.includes('timed out')) {
    return {
      type: 'timeout',
      message: 'La solicitud tardó demasiado',
      isRetryable: true,
    };
  }

  // Generic network error
  return {
    type: 'unknown',
    message: rawMessage || 'Error de conexión',
    isRetryable: true,
  };
}

/**
 * Get user-friendly message for a network error
 */
export function getUserMessage(error: NetworkError): string {
  switch (error.type) {
    case 'offline':
      return 'No tienes conexión a internet. Tus cambios se guardarán cuando vuelvas a tener conexión.';
    case 'timeout':
      return 'La solicitud tardó demasiado. Por favor intenta de nuevo.';
    case 'server_error':
      return 'El servidor tiene problemas. Por favor espera un momento e intenta de nuevo.';
    case 'client_error':
      return error.message;
    default:
      return error.message || 'Ocurrió un error. Por favor intenta de nuevo.';
  }
}

/**
 * Determine if an error should trigger offline queue
 */
export function shouldQueueForOffline(error: NetworkError): boolean {
  return error.type === 'offline' || (error.isRetryable && !navigator.onLine);
}

/**
 * Retry a function with exponential backoff
 */
export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options?: {
    maxRetries?: number;
    initialDelay?: number;
    maxDelay?: number;
    backoffMultiplier?: number;
  }
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 10000,
    backoffMultiplier = 2,
  } = options || {};

  let lastError: Error | undefined;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // Check if it's a retryable error
      const networkError = classifyNetworkError(error);
      if (!networkError.isRetryable || !networkError.type) {
        throw lastError;
      }

      // Don't delay after the last attempt
      if (attempt < maxRetries) {
        const delay = Math.min(initialDelay * Math.pow(backoffMultiplier, attempt), maxDelay);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  throw lastError;
}