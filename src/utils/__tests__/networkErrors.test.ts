import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  classifyNetworkError,
  getUserMessage,
  shouldQueueForOffline,
  retryWithBackoff,
  type NetworkError,
  type NetworkErrorType,
} from '../networkErrors';

describe('networkErrors', () => {
  describe('classifyNetworkError', () => {
    describe('offline detection', () => {
      it('should classify as offline when navigator is offline', () => {
        // Save original navigator
        const originalNavigator = global.navigator;

        // Mock navigator as offline
        vi.spyOn(global, 'navigator', 'get').mockReturnValue({
          onLine: false,
        } as Navigator);

        const error = classifyNetworkError(new Error('Network request failed'));

        expect(error.type).toBe('offline');
        expect(error.isRetryable).toBe(true);
        expect(error.message).toBe('Sin conexión a internet');

        // Restore navigator
        vi.spyOn(global, 'navigator', 'get').mockReturnValue(originalNavigator as Navigator);
      });
    });

    describe('timeout detection', () => {
      it('should classify AbortError as timeout', () => {
        const error = { name: 'AbortError', message: 'Request aborted' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('timeout');
        expect(result.isRetryable).toBe(true);
        expect(result.message).toBe('La solicitud tardó demasiado');
      });

      it('should classify TimeoutError as timeout', () => {
        const error = { name: 'TimeoutError', message: 'Request timed out' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('timeout');
        expect(result.isRetryable).toBe(true);
      });
    });

    describe('HTTP status code handling', () => {
      it('should classify 400 as client error', () => {
        const error = { status: 400, message: 'Bad request' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('client_error');
        expect(result.statusCode).toBe(400);
        expect(result.isRetryable).toBe(false);
      });

      it('should classify 401 as client error requiring re-auth', () => {
        const error = { status: 401, message: 'Unauthorized' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('client_error');
        expect(result.statusCode).toBe(401);
        expect(result.message).toContain('Sesión expirada');
        expect(result.isRetryable).toBe(false);
      });

      it('should classify 403 as client error for forbidden', () => {
        const error = { status: 403, message: 'Forbidden' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('client_error');
        expect(result.statusCode).toBe(403);
        expect(result.message).toContain('No tienes permiso');
        expect(result.isRetryable).toBe(false);
      });

      it('should classify 404 as not found', () => {
        const error = { status: 404, message: 'Not found' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('client_error');
        expect(result.statusCode).toBe(404);
        expect(result.message).toContain('Recurso no encontrado');
      });

      it('should classify 409 as conflict with retryable', () => {
        const error = { status: 409, message: 'Conflict' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('client_error');
        expect(result.statusCode).toBe(409);
        expect(result.isRetryable).toBe(true);
      });

      it('should classify 500 as server error', () => {
        const error = { status: 500, message: 'Internal server error' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('server_error');
        expect(result.statusCode).toBe(500);
        expect(result.isRetryable).toBe(true);
      });

      it('should classify 502, 503, 504 as server errors', () => {
        [502, 503, 504].forEach((status) => {
          const error = { status, message: 'Server error' };
          const result = classifyNetworkError(error);

          expect(result.type).toBe('server_error');
          expect(result.isRetryable).toBe(true);
        });
      });
    });

    describe('Supabase error code handling', () => {
      it('should handle PGRST116 (not found)', () => {
        const error = { code: 'PGRST116', message: 'Row not found' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('client_error');
        expect(result.message).toContain('Recurso no encontrado');
      });

      it('should handle PGRST301 (conflict)', () => {
        const error = { code: 'PGRST301', message: 'Conflict' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('client_error');
        expect(result.isRetryable).toBe(true);
      });

      it('should handle PostgreSQL unique violation 23505', () => {
        const error = { code: '23505', message: 'duplicate key' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('client_error');
        expect(result.message).toContain('Ya existe');
      });

      it('should handle PostgreSQL foreign key violation 23503', () => {
        const error = { code: '23503', message: 'foreign key violation' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('client_error');
        expect(result.message).toContain('Referencia inválida');
      });
    });

    describe('error message pattern matching', () => {
      it('should detect network errors in message', () => {
        const error = { message: 'Network request failed' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('unknown');
        expect(result.message).toContain('Error de red');
      });

      it('should detect fetch errors in message', () => {
        const error = { message: 'Fetch error:Failed to fetch' };
        const result = classifyNetworkError(error);

        expect(result.message).toContain('Error de red');
      });

      it('should detect timeout in message', () => {
        const error = { message: 'Request timed out after 30s' };
        const result = classifyNetworkError(error);

        expect(result.type).toBe('timeout');
      });
    });

    describe('generic error handling', () => {
      it('should handle null error', () => {
        const result = classifyNetworkError(null);
        expect(result.type).toBe('unknown');
        expect(result.isRetryable).toBe(true);
      });

      it('should handle undefined error', () => {
        const result = classifyNetworkError(undefined);
        expect(result.type).toBe('unknown');
        expect(result.isRetryable).toBe(true);
      });

      it('should handle string error', () => {
        const result = classifyNetworkError('Something went wrong');
        expect(result.message).toBe('Something went wrong');
      });
    });
  });

  describe('getUserMessage', () => {
    it('should return offline message', () => {
      const error: NetworkError = {
        type: 'offline',
        message: 'Sin conexión',
        isRetryable: true,
      };
      const message = getUserMessage(error);

      expect(message).toContain('No tienes conexión a internet');
      expect(message).toContain('guardarán');
    });

    it('should return timeout message', () => {
      const error: NetworkError = {
        type: 'timeout',
        message: 'Timeout',
        isRetryable: true,
      };
      const message = getUserMessage(error);

      expect(message).toContain('tardó demasiado');
    });

    it('should return server error message', () => {
      const error: NetworkError = {
        type: 'server_error',
        message: '500',
        isRetryable: true,
      };
      const message = getUserMessage(error);

      expect(message).toContain('servidor tiene problemas');
    });

    it('should return client error message as-is', () => {
      const error: NetworkError = {
        type: 'client_error',
        message: 'Campo requerido',
        isRetryable: false,
      };
      const message = getUserMessage(error);

      expect(message).toBe('Campo requerido');
    });
  });

  describe('shouldQueueForOffline', () => {
    beforeEach(() => {
      vi.spyOn(global, 'navigator', 'get').mockReturnValue({
        onLine: true,
      } as Navigator);
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it('should return true for offline errors', () => {
      const error: NetworkError = { type: 'offline', message: '', isRetryable: true };
      expect(shouldQueueForOffline(error)).toBe(true);
    });

    it('should return true for retryable errors when offline', () => {
      vi.spyOn(global, 'navigator', 'get').mockReturnValue({
        onLine: false,
      } as Navigator);

      const error: NetworkError = { type: 'timeout', message: '', isRetryable: true };
      expect(shouldQueueForOffline(error)).toBe(true);
    });

    it('should return false when online', () => {
      const error: NetworkError = { type: 'timeout', message: '', isRetryable: true };
      expect(shouldQueueForOffline(error)).toBe(false);
    });

    it('should return false for non-retryable errors when offline', () => {
      vi.spyOn(global, 'navigator', 'get').mockReturnValue({
        onLine: false,
      } as Navigator);

      const error: NetworkError = { type: 'client_error', message: '', isRetryable: false };
      expect(shouldQueueForOffline(error)).toBe(false);
    });
  });

  describe('retryWithBackoff', () => {
    it('should succeed on first attempt', async () => {
      const mockFn = vi.fn().mockResolvedValue('success');
      const result = await retryWithBackoff(mockFn);

      expect(result).toBe('success');
      expect(mockFn).toHaveBeenCalledTimes(1);
    });

    it('should retry on failure', async () => {
      const mockFn = vi
        .fn()
        .mockRejectedValueOnce(new Error('fail 1'))
        .mockRejectedValueOnce(new Error('fail 2'))
        .mockResolvedValue('success');

      const result = await retryWithBackoff(mockFn, { maxRetries: 3, initialDelay: 1 });

      expect(result).toBe('success');
      expect(mockFn).toHaveBeenCalledTimes(3);
    });

    it('should throw after max retries', async () => {
      const mockFn = vi.fn().mockRejectedValue(new Error('always fails'));

      await expect(retryWithBackoff(mockFn, { maxRetries: 2, initialDelay: 1 })).rejects.toThrow('always fails');
      expect(mockFn).toHaveBeenCalledTimes(3); // Initial + 2 retries
    });

    it('should not retry non-retryable errors', async () => {
      const mockFn = vi.fn().mockRejectedValue({
        status: 400,
        message: 'Bad request',
      });

      await expect(retryWithBackoff(mockFn)).rejects.toBeDefined();
      expect(mockFn).toHaveBeenCalledTimes(1);
    });

    it('should use custom backoff options', async () => {
      const mockFn = vi
        .fn()
        .mockRejectedValueOnce(new Error('fail'))
        .mockResolvedValue('success');

      const start = Date.now();
      const result = await retryWithBackoff(mockFn, {
        maxRetries: 3,
        initialDelay: 100,
        maxDelay: 500,
        backoffMultiplier: 2,
      });

      const elapsed = Date.now() - start;
      expect(result).toBe('success');
      expect(elapsed).toBeGreaterThanOrEqual(100); // At least one backoff
    });
  });
});