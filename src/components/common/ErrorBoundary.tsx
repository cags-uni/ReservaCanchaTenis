import React from 'react';
import { handleCaughtError } from '@/utils/errorLogging';
import { DefaultErrorFallback } from './DefaultErrorFallback';

interface ErrorBoundaryProps {
  /** Child components to render */
  children: React.ReactNode;
  /** Custom fallback UI - can be a component or a function that receives error and reset handler */
  fallback?: React.ReactNode | ((error: Error, reset: () => void) => React.ReactNode);
  /** Optional label for identifying which boundary caught the error */
  boundaryName?: string;
}

interface ErrorBoundaryState {
  /** Whether an error has been caught */
  hasError: boolean;
  /** The caught error */
  error: Error | null;
}

/**
 * ErrorBoundary component that catches JavaScript errors in child components
 * and displays a fallback UI instead of crashing the entire application.
 */
export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  /**
   * Static method called when a child component throws an error
   * Updates state to trigger fallback UI
   */
  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  /**
   * Lifecycle method called after an error has been caught
   * Logs the error to monitoring service
   */
  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    handleCaughtError(error, errorInfo);
  }

  /**
   * Reset the error state to recover from the error
   */
  private handleReset = (): void => {
    this.setState({ hasError: false, error: null });
  };

  render(): React.ReactNode {
    const { hasError, error } = this.state;
    const { fallback, children } = this.props;

    if (hasError && error) {
      // If a custom fallback is provided as a function, call it with error and reset handler
      if (typeof fallback === 'function') {
        return fallback(error, this.handleReset);
      }

      // If a custom fallback node is provided, use it
      if (fallback) {
        return fallback;
      }

      // Default fallback component
      return <DefaultErrorFallback error={error} onReset={this.handleReset} />;
    }

    return children;
  }
}

export default ErrorBoundary;