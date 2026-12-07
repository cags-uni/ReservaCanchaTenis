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
      'Error de base de datos (XX000). Por favor intenta de nuevo.'
    );
  });
});

// A phone that comes back from the background can lose its session. supabase-js then falls
// back to the public key, so the insert reaches the database as an anonymous user and a
// row-level security policy refuses it (42501). That is not a "database error".
describe('permission and session errors', () => {
  const SESSION = 'Tu sesión venció o no tienes permiso para esta acción. Cierra sesión, vuelve a iniciar sesión e intenta de nuevo.';

  it.each(['42501', 'PGRST302', 'PGRST303'])('%s asks to sign in again', (code) => {
    const error = { code, message: 'new row violates row-level security policy for table "reservations"' };
    expect(handleDatabaseError(error).userMessage).toBe(SESSION);
    expect(handleReservationError(error).userMessage).toBe(SESSION);
    expect(handleDatabaseError(error).shouldRetry).toBe(false);
  });

  it('keeps the code in the message for the errors that are not translated', () => {
    const error = { code: 'PGRST204', message: "Could not find the 'customer_email' column of 'reservations'" };
    expect(handleDatabaseError(error).userMessage).toBe(
      'Error de base de datos (PGRST204). Por favor intenta de nuevo.'
    );
  });

  it('keeps the technical detail in the log', () => {
    const error = { code: '42501', message: 'new row violates row-level security policy', details: 'Failing row' };
    expect(handleDatabaseError(error).logMessage).toContain('42501');
    expect(handleDatabaseError(error).logMessage).toContain('row-level security');
  });
});