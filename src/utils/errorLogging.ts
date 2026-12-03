/**
 * Error Logging Utility
 * Handles logging errors to monitoring services and local storage
 */

export interface ErrorLogEntry {
  id: string;
  timestamp: string;
  message: string;
  stack?: string;
  componentStack?: string;
  userAgent?: string;
  url?: string;
  userId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Send error to monitoring service (Sentry, LogRocket, etc.)
 * Currently logs to console - can be extended with actual monitoring service
 */
export function logErrorToMonitoring(error: Error, errorInfo?: React.ErrorInfo): void {
  const entry = createErrorLogEntry(error, errorInfo);

  // Console logging for development
  console.error('[ErrorBoundary] Error caught:', {
    id: entry.id,
    message: entry.message,
    timestamp: entry.timestamp,
    stack: entry.stack,
    componentStack: entry.componentStack,
  });

  // In production, send to monitoring service like Sentry
  // Example integration:
  // if (import.meta.env.PROD && window.Sentry) {
  //   window.Sentry.captureException(error, { extra: errorInfo });
  // }

  // Alternative: Send to custom API endpoint
  // await fetch('/api/errors', {
  //   method: 'POST',
  //   headers: { 'Content-Type': 'application/json' },
  //   body: JSON.stringify(entry),
  // });
}

/**
 * Create a structured error log entry
 */
export function createErrorLogEntry(
  error: Error,
  errorInfo?: React.ErrorInfo,
  metadata?: Record<string, unknown>
): ErrorLogEntry {
  return {
    id: generateErrorId(),
    timestamp: new Date().toISOString(),
    message: error.message,
    stack: error.stack,
    componentStack: errorInfo?.componentStack || undefined,
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
    url: typeof window !== 'undefined' ? window.location.href : undefined,
    metadata,
  };
}

/**
 * Generate a unique error ID
 */
function generateErrorId(): string {
  return `err_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Store error in localStorage for later review
 */
export function storeErrorForReview(error: Error, errorInfo?: React.ErrorInfo): void {
  const entry = createErrorLogEntry(error, errorInfo);
  const storageKey = 'error_review_queue';

  try {
    const existing = localStorage.getItem(storageKey);
    const errors: ErrorLogEntry[] = existing ? JSON.parse(existing) : [];

    // Keep only the last 10 errors
    errors.unshift(entry);
    const trimmedErrors = errors.slice(0, 10);

    localStorage.setItem(storageKey, JSON.stringify(trimmedErrors));
  } catch (e) {
    // If localStorage fails (e.g., quota exceeded), just log to console
    console.warn('[ErrorBoundary] Could not store error in localStorage:', e);
  }
}

/**
 * Retrieve stored errors from localStorage
 */
export function getStoredErrors(): ErrorLogEntry[] {
  const storageKey = 'error_review_queue';

  try {
    const existing = localStorage.getItem(storageKey);
    return existing ? JSON.parse(existing) : [];
  } catch {
    return [];
  }
}

/**
 * Clear stored errors
 */
export function clearStoredErrors(): void {
  const storageKey = 'error_review_queue';
  localStorage.removeItem(storageKey);
}

/**
 * Log and store an error
 */
export function handleCaughtError(error: Error, errorInfo?: React.ErrorInfo): void {
  logErrorToMonitoring(error, errorInfo);
  storeErrorForReview(error, errorInfo);
}