import { describe, it, expect } from 'vitest';
import { handleDatabaseError, handleReservationError } from '@/utils/databaseErrors';

// Connection failures as the browser reports them. supabase-js hands them over as
// an error with an empty code and the browser message.
describe('network failures are not reported as database errors', () => {
  const CONNECTION = 'Error de conexi\u00f3n. Por favor verifica tu conexi\u00f3n a internet e intenta de nuevo.';

  it.each([
    ['Safari (iPhone)', 'TypeError: Load failed'],
    ['Chrome', 'TypeError: Failed to fetch'],
    ['Firefox', 'TypeError: NetworkError when attempting to fetch resource.'],
  ])('%s: "%s"', (_browser, message) => {
    const error = { message, code: '', details: 'TypeError', hint: '' };
    expect(handleDatabaseError(error).userMessage).toBe(CONNECTION);
    expect(handleReservationError(error).userMessage).toBe(CONNECTION);
  });

  it('still maps real database codes', () => {
    expect(handleDatabaseError({ message: 'duplicate key value', code: '23505' }).userMessage).toMatch(/ya existe/);
    expect(handleDatabaseError({ message: 'error: 23503 violates foreign key' }).userMessage).toMatch(/Referencia inv/);
    expect(handleDatabaseError({ message: 'something', code: 'XX000' }).userMessage).toBe(
      'Error de base de datos. Por favor intenta de nuevo.'
    );
  });
});