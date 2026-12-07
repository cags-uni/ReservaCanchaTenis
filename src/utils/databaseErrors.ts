/**
 * Database Error Handling Utility
 * Translates Supabase/PostgreSQL errors into user-friendly messages
 * while logging detailed information for debugging
 */

// PostgreSQL error codes (https://www.postgresql.org/docs/current/errcodes-appendix.html)
export type DatabaseErrorCode =
  | '23505' // unique_violation
  | '23503' // foreign_key_violation
  | '23502' // not_null_violation
  | '23514' // check_violation
  | 'PGRST301' // PostgreSQL error from PostgREST
  | '23506' // exclusion_violation
  | '40P01' // deadlock_detected
  | '55P03' // lock_not_available;

export interface DatabaseError {
  code: string;
  message: string;
  details?: string;
  hint?: string;
}

export interface HandledError {
  userMessage: string;
  logMessage: string;
  shouldRetry: boolean;
}

/**
 * Extract Supabase error code from error object
 * Handles various error formats from Supabase
 */
function extractErrorCode(error: any): string | null {
  // Direct code property (Supabase format)
  if (error.code) {
    return String(error.code);
  }

  // Error message containing code
  const message = error.message || String(error);
  // Only something that looks like a real code counts: a 5-character SQLSTATE ("23505") or
  // a PostgREST code ("PGRST301"). Otherwise "TypeError: Load failed" (a dropped connection)
  // would be read as the code "Load" and reported as a database error.
  const codeMatch = message.match(/(?:error|code)[:\s]+(\w+)/i);
  if (codeMatch && /^(?:[0-9A-Z]{5}|PGRST\d+)$/.test(codeMatch[1])) {
    return codeMatch[1];
  }

  // Postgres-specific error in message
  if (message.includes('duplicate key') || message.includes('already exists')) {
    return '23505'; // unique_violation
  }
  if (message.includes('foreign key') || message.includes('references')) {
    return '23503'; // foreign_key_violation
  }
  if (message.includes('null value') || message.includes('not null')) {
    return '23502'; // not_null_violation
  }
  if (message.includes('check constraint') || message.includes('violates check')) {
    return '23514'; // check_violation
  }

  return null;
}

/**
 * Handle database errors and return user-friendly message
 * Supabase error mapping based on PostgreSQL error codes
 */
export function handleDatabaseError(error: any): HandledError {
  const errorCode = extractErrorCode(error);
  const errorMessage = error.message || String(error);
  const errorDetails = error.details || error.detail;
  const errorHint = error.hint || error.hint;

  // Handle specific PostgreSQL error codes
  if (errorCode) {
    switch (errorCode) {
      case '23505': // unique_violation
        return {
          userMessage: 'Este registro ya existe. Por favor verifica los datos.',
          logMessage: `Unique constraint violation (${errorCode}): ${errorMessage}. Details: ${errorDetails || 'N/A'}`,
          shouldRetry: false,
        };

      case '23503': // foreign_key_violation
        return {
          userMessage: 'Referencia inválida. El recurso relacionado no existe.',
          logMessage: `Foreign key violation (${errorCode}): ${errorMessage}. Details: ${errorDetails || 'N/A'}`,
          shouldRetry: false,
        };

      case '23502': // not_null_violation
        return {
          userMessage: 'Falta información requerida. Por favor completa todos los campos.',
          logMessage: `Not null violation (${errorCode}): ${errorMessage}. Details: ${errorDetails || 'N/A'}`,
          shouldRetry: false,
        };

      case '23514': // check_violation
        return {
          userMessage: 'Los datos no cumplen con los requisitos establecidos.',
          logMessage: `Check constraint violation (${errorCode}): ${errorMessage}. Details: ${errorDetails || 'N/A'}. Hint: ${errorHint || 'N/A'}`,
          shouldRetry: false,
        };

      case '23506': // exclusion_violation
        return {
          userMessage: 'Este horario entra en conflicto con otro registro.',
          logMessage: `Exclusion violation (${errorCode}): ${errorMessage}. Details: ${errorDetails || 'N/A'}`,
          shouldRetry: false,
        };

      case '40P01': // deadlock_detected
        return {
          userMessage: 'Conflicto temporal. Por favor intenta de nuevo.',
          logMessage: `Deadlock detected (${errorCode}): ${errorMessage}`,
          shouldRetry: true,
        };

      case '55P03': // lock_not_available
        return {
          userMessage: 'El recurso está ocupado. Por favor espera e intenta de nuevo.',
          logMessage: `Lock not available (${errorCode}): ${errorMessage}`,
          shouldRetry: true,
        };

      case '42501': // insufficient_privilege: a row-level security policy refused the operation
      case 'PGRST302': // anonymous access is not allowed
      case 'PGRST303': // the session token was rejected (for example, it expired)
        return {
          userMessage:
            'Tu sesión venció o no tienes permiso para esta acción. Cierra sesión, vuelve a iniciar sesión e intenta de nuevo.',
          logMessage: `Permission or session error (${errorCode}): ${errorMessage}. Details: ${errorDetails || 'N/A'}`,
          shouldRetry: false,
        };

      case 'PGRST301':
        return {
          userMessage: 'Error de consulta. Por favor intenta de nuevo.',
          logMessage: `PostgREST error (${errorCode}): ${errorMessage}`,
          shouldRetry: true,
        };

      default:
        // Unknown PostgreSQL error
        return {
          // The code travels with the message so a failure reported from a phone can be traced
          userMessage: `Error de base de datos (${errorCode}). Por favor intenta de nuevo.`,
          logMessage: `Database error (${errorCode}): ${errorMessage}. Details: ${errorDetails || 'N/A'}`,
          shouldRetry: true,
        };
    }
  }

  // Network errors
  if (
    errorMessage.includes('fetch') ||
    errorMessage.includes('network') ||
    errorMessage.includes('Failed to fetch') ||
    errorMessage.toLowerCase().includes('load failed') // Safari
  ) {
    return {
      userMessage: 'Error de conexión. Por favor verifica tu conexión a internet e intenta de nuevo.',
      logMessage: `Network error: ${errorMessage}`,
      shouldRetry: true,
    };
  }

  // Timeout errors
  if (errorMessage.includes('timeout') || errorMessage.includes('timed out')) {
    return {
      userMessage: 'La operación tardó demasiado. Por favor intenta de nuevo.',
      logMessage: `Timeout error: ${errorMessage}`,
      shouldRetry: true,
    };
  }

  // Authentication errors
  if (errorMessage.includes('auth') || errorMessage.includes('session') || errorMessage.includes('JWT')) {
    return {
      userMessage: 'Tu sesión ha expirado. Por favor inicia sesión de nuevo.',
      logMessage: `Authentication error: ${errorMessage}`,
      shouldRetry: false, // Should redirect to login instead
    };
  }

  // Permission/authorization errors
  if (errorMessage.includes('permission') || errorMessage.includes('authorization') || errorMessage.includes('RLS')) {
    return {
      userMessage: 'No tienes permisos para realizar esta acción.',
      logMessage: `Authorization error: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Unknown error
  return {
    userMessage: 'Ocurrió un error inesperado. Por favor intenta de nuevo.',
    logMessage: `Unknown error: ${errorMessage}`,
    shouldRetry: true,
  };
}

/**
 * Handle reservation-specific errors with context-aware messages
 */
export function handleReservationError(error: any): HandledError {
  const errorMessage = error.message || String(error);

  // Check for duplicate reservation
  if (
    errorMessage.includes('duplicate key') ||
    errorMessage.includes('already exists') ||
    errorMessage.includes('already reserved') ||
    errorMessage.includes('unique constraint')
  ) {
    return {
      userMessage: 'Ya existe una reserva para este horario. Por favor selecciona otro.',
      logMessage: `Duplicate reservation attempt: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Check for slot already taken
  if (
    (errorMessage.includes('slot') && errorMessage.includes('taken')) ||
    errorMessage.includes('time slot') ||
    errorMessage.includes('not available')
  ) {
    return {
      userMessage: 'Este horario ya fue reservado. Por favor selecciona otro.',
      logMessage: `Slot not available: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Check for blocked slot
  if (
    errorMessage.includes('blocked') ||
    errorMessage.includes('block_reason')
  ) {
    return {
      userMessage: 'Este horario está bloqueado y no está disponible.',
      logMessage: `Blocked slot access attempt: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Check for invalid court
  if (
    errorMessage.includes('court') &&
    (errorMessage.includes('not found') || errorMessage.includes('does not exist') || errorMessage.includes('invalid'))
  ) {
    return {
      userMessage: 'La cancha seleccionada no existe.',
      logMessage: `Invalid court reference: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Check for invalid date/time
  if (
    (errorMessage.includes('date') && errorMessage.includes('invalid')) ||
    (errorMessage.includes('hour') && errorMessage.includes('invalid')) ||
    (errorMessage.includes('start_hour') && errorMessage.includes('constraint'))
  ) {
    return {
      userMessage: 'La fecha u hora seleccionada no es válida.',
      logMessage: `Invalid date/time: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Check for past date
  if (
    errorMessage.includes('past') ||
    errorMessage.includes('before now') ||
    errorMessage.includes('cannot reserve')
  ) {
    return {
      userMessage: 'No se puede reservar en fechas pasadas.',
      logMessage: `Past date reservation attempt: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Check for payment-related errors
  if (
    errorMessage.includes('voucher') ||
    errorMessage.includes('payment') ||
    errorMessage.includes('upload')
  ) {
    return {
      userMessage: 'Error con el pago. Por favor verifica el comprobante e intenta de nuevo.',
      logMessage: `Payment/voucher error: ${errorMessage}`,
      shouldRetry: true,
    };
  }

  // Check for price/amount errors
  if (
    (errorMessage.includes('price') && errorMessage.includes('invalid')) ||
    (errorMessage.includes('amount') && errorMessage.includes('invalid'))
  ) {
    return {
      userMessage: 'El precio no es válido.',
      logMessage: `Invalid price/amount: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Fallback to general database error handler
  return handleDatabaseError(error);
}

/**
 * Handle court-related errors
 */
export function handleCourtError(error: any): HandledError {
  const errorMessage = error.message || String(error);

  // Check for court not found
  if (
    errorMessage.includes('court') &&
    (errorMessage.includes('not found') || errorMessage.includes('does not exist') || errorMessage.includes('null'))
  ) {
    return {
      userMessage: 'La cancha no fue encontrada.',
      logMessage: `Court not found: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Check for inactive court
  if (
    (errorMessage.includes('court') && errorMessage.includes('inactive')) ||
    errorMessage.includes('is_active')
  ) {
    return {
      userMessage: 'Esta cancha no está disponible actualmente.',
      logMessage: `Inactive court access: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Check for duplicate court name
  if (
    (errorMessage.includes('name') && errorMessage.includes('duplicate')) ||
    errorMessage.includes('unique constraint')
  ) {
    return {
      userMessage: 'Ya existe una cancha con este nombre.',
      logMessage: `Duplicate court name: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  return handleDatabaseError(error);
}

/**
 * Handle blocked slot errors
 */
export function handleBlockedSlotError(error: any): HandledError {
  const errorMessage = error.message || String(error);

  // Check for already blocked
  if (
    (errorMessage.includes('already') && errorMessage.includes('blocked')) ||
    (errorMessage.includes('duplicate') && errorMessage.includes('block'))
  ) {
    return {
      userMessage: 'Este horario ya está bloqueado.',
      logMessage: `Slot already blocked: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  // Check for invalid block reason
  if (
    (errorMessage.includes('reason') && errorMessage.includes('null')) ||
    (errorMessage.includes('reason') && errorMessage.includes('empty'))
  ) {
    return {
      userMessage: 'Debes proporcionar un motivo para bloquear el horario.',
      logMessage: `Missing block reason: ${errorMessage}`,
      shouldRetry: false,
    };
  }

  return handleReservationError(error);
}

/**
 * Log database error with full context
 */
export function logDatabaseError(
  error: any,
  context: {
    operation: string;
    table?: string;
    recordId?: string;
    userId?: string;
    additionalInfo?: Record<string, unknown>;
  }
): void {
  const { userMessage, logMessage, shouldRetry } = handleDatabaseError(error);

  const logData = {
    timestamp: new Date().toISOString(),
    operation: context.operation,
    table: context.table,
    recordId: context.recordId,
    userId: context.userId,
    shouldRetry,
    errorCode: error.code || extractErrorCode(error),
    originalMessage: error.message || String(error),
    additionalInfo: context.additionalInfo,
  };

  console.error('[Database Error]', logMessage, '\nContext:', JSON.stringify(logData, null, 2));

  // In production, send to monitoring service
  // if (import.meta.env.PROD) {
  //   sendToMonitoringService(logData);
  // }
}