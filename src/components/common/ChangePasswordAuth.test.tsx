import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';
import { AuthProvider } from '@/context/AuthContext';
import useAuth from '@/context/AuthContext';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  from: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: mocks.from,
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: mocks.onAuthStateChange,
      signInWithPassword: mocks.signInWithPassword,
      updateUser: mocks.updateUser,
    },
  },
}));

const session = { access_token: 'a', user: { id: 'u1', email: 'juan@mail.com' } };
let change: ReturnType<typeof useAuth>['changePassword'];

const Probe = () => {
  change = useAuth().changePassword;
  return null;
};

const renderProvider = async () => {
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
  await waitFor(() => expect(mocks.getSession).toHaveBeenCalled());
  await act(async () => {});
};

describe('AuthContext.changePassword', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session } });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    mocks.from.mockReturnValue({
      select: () => ({ eq: () => ({ single: () => Promise.resolve({ data: { id: 'u1', role: 'client' }, error: null }) }) }),
    });
    mocks.signInWithPassword.mockResolvedValue({ error: null });
    mocks.updateUser.mockResolvedValue({ error: null });
  });
  afterEach(cleanup);

  it('checks the current password with the account email, then sets the new one', async () => {
    await renderProvider();
    const result = await change('vieja123', 'nueva456');

    expect(result).toEqual({ error: null });
    expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: 'juan@mail.com', password: 'vieja123' });
    expect(mocks.updateUser).toHaveBeenCalledWith({ password: 'nueva456' });
    // The check comes first
    expect(mocks.signInWithPassword.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.updateUser.mock.invocationCallOrder[0]
    );
  });

  it('does not change anything when the current password is wrong', async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    await renderProvider();
    const result = await change('equivocada', 'nueva456');

    expect(result.error?.message).toBe('La contraseña actual no es correcta.');
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it('explains when the new password is the same as the old one', async () => {
    mocks.updateUser.mockResolvedValue({
      error: { message: 'New password should be different from the old password.' },
    });
    await renderProvider();
    const result = await change('vieja123', 'nueva456');
    expect(result.error?.message).toBe('La nueva contraseña debe ser distinta a la actual.');
  });

  it('explains when the new password is too common', async () => {
    mocks.updateUser.mockResolvedValue({ error: { message: 'Password is known to be weak and easy to guess' } });
    await renderProvider();
    const result = await change('vieja123', '123456');
    expect(result.error?.message).toBe('Esa contraseña es demasiado común. Elige una más segura.');
  });

  it('reports too many attempts while checking the current password', async () => {
    mocks.signInWithPassword.mockResolvedValue({ error: { message: 'Too many requests' } });
    await renderProvider();
    const result = await change('vieja123', 'nueva456');
    expect(result.error?.message).toBe('Demasiados intentos. Por favor espera antes de intentar de nuevo.');
    expect(mocks.updateUser).not.toHaveBeenCalled();
  });

  it('reports a connection failure', async () => {
    mocks.signInWithPassword.mockRejectedValue(new TypeError('Load failed'));
    await renderProvider();
    const result = await change('vieja123', 'nueva456');
    expect(result.error?.message).toBe('Error de conexión. Verifica tu conexión a internet.');
  });

  it('requires a signed-in user', async () => {
    mocks.getSession.mockResolvedValue({ data: { session: null } });
    await renderProvider();
    const result = await change('vieja123', 'nueva456');
    expect(result.error?.message).toBe('Inicia sesión para cambiar tu contraseña.');
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
  });
});