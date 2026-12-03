import React from 'react';

// ============================================
// Component Props
// ============================================

interface FieldErrorProps {
  /**
   * The error message to display
   */
  error?: string | null;
  /**
   * Optional ID for aria-describedby linking
   */
  id?: string;
  /**
   * Optional className for additional styling
   */
  className?: string;
}

// ============================================
// Component
// ============================================

/**
 * FieldError - A reusable component for displaying form field validation errors
 *
 * Features:
 * - Uses role="alert" for screen reader accessibility
 * - Conditionally renders only when there's an error message
 * - Supports custom IDs for linking with form fields via aria-describedby
 *
 * @example
 * ```tsx
 * <Input id="email" aria-describedby="email-error" />
 * <FieldError error={errors.email} id="email-error" />
 * ```
 */
export const FieldError: React.FC<FieldErrorProps> = ({
  error,
  id,
  className = '',
}) => {
  // Don't render if there's no error message
  if (!error) {
    return null;
  }

  // Generate accessible ID if not provided but field ID is expected
  const errorId = id || `field-error-${error.substring(0, 20).toLowerCase().replace(/\s+/g, '-')}`;

  return (
    <p
      id={errorId}
      className={`mt-1 text-sm text-red-600 flex items-center gap-1 ${className}`}
      role="alert"
      aria-live="polite"
    >
      {/* Error icon */}
      <svg
        className="w-4 h-4 flex-shrink-0"
        fill="currentColor"
        viewBox="0 0 20 20"
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z"
          clipRule="evenodd"
        />
      </svg>
      {/* Error message */}
      <span>{error}</span>
    </p>
  );
};

export default FieldError;