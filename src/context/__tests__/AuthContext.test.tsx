import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';
import { AuthProvider } from '../AuthContext';
import useAuth from '../AuthContext';

const mocks = vi.hoisted(() => ({
  profile: { id: 'u1', role: 'client', full_name: 'Ana', phone: null as string | null },
  listener: null as null | ((event: string, session: unknown) => void | Promise<void>),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () => Promise.resolve({ data: { ...mocks.profile }, error: null }),
        }),
      }),
    }),
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        mocks.listener = cb;
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
      resetPasswordForEmail: mocks.resetPasswordForEmail,
      updateUser: mocks.updateUser,
      signOut: vi.fn(),
    },
  },
}));

let auth: ReturnType<typeof useAuth>;
function Probe() {
  auth = useAuth();
  return <div data-testid="recovery">{String(auth.isPasswordRecovery)}</div>;
}

const renderProvider = async () => {
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
  await waitFor(() => expect(auth.loading).toBe(false));
};

describe('AuthContext: forgot password', () => {
  beforeEach(() => {
    mocks.profile = { id: 'u1', role: 'client', full_name: 'Ana', phone: null };
    mocks.resetPasswordForEmail.mockReset();
    mocks.updateUser.mockReset();
    mocks.resetPasswordForEmail.mockResolvedValue({ error: null });
    mocks.updateUser.mockResolvedValue({ error: null });
  });
  afterEach(cleanup);

  it('asks Supabase for the email, with the page the link must return to', async () => {
    await renderProvider();
    const result = await auth.requestPasswordReset(' ana@club.com ');

    expect(result.error).toBeNull();
    expect(mocks.resetPasswordForEmail).toHaveBeenCalledWith('ana@club.com', {
      redirectTo: `${window.location.origin}/restablecer-contrasena`,
    });
  });

  it('translates the email rate limit', async () => {
    mocks.resetPasswordForEmail.mockResolvedValue({ error: { message: 'email rate limit exceeded' } });
    await renderProvider();
    const { error } = await auth.requestPasswordReset('ana@club.com');
    expect(error?.message).toBe('Se enviaron demasiados correos. Espera unos minutos e intenta de nuevo.');
  });

  it('reports a connection failure', async () => {
    mocks.resetPasswordForEmail.mockRejectedValue(new Error('Failed to fetch'));
    await renderProvider();
    const { error } = await auth.requestPasswordReset('ana@club.com');
    expect(error?.message).toMatch(/conexi\u00f3n/);
  });

  it('is in recovery mode only after the email link signs the user in', async () => {
    await renderProvider();
    expect(screen.getByTestId('recovery')).toHaveTextContent('false');

    await act(async () => {
      await mocks.listener?.('PASSWORD_RECOVERY', { user: { id: 'u1' } });
    });
    expect(screen.getByTestId('recovery')).toHaveTextContent('true');
    expect(auth.session?.user.id).toBe('u1');
  });

  it('sets the new password and leaves recovery mode', async () => {
    await renderProvider();
    await act(async () => {
      await mocks.listener?.('PASSWORD_RECOVERY', { user: { id: 'u1' } });
    });

    let result: { error: Error | null } | undefined;
    await act(async () => {
      result = await auth.updatePassword('nueva123');
    });

    expect(mocks.updateUser).toHaveBeenCalledWith({ password: 'nueva123' });
    expect(result?.error).toBeNull();
    expect(screen.getByTestId('recovery')).toHaveTextContent('false');
  });

  it('stays in recovery mode when the password could not be saved', async () => {
    mocks.updateUser.mockResolvedValue({ error: { message: 'Auth session missing!' } });
    await renderProvider();
    await act(async () => {
      await mocks.listener?.('PASSWORD_RECOVERY', { user: { id: 'u1' } });
    });

    let result: { error: Error | null } | undefined;
    await act(async () => {
      result = await auth.updatePassword('nueva123');
    });

    expect(result?.error?.message).toBe('El enlace venci\u00f3 o ya se us\u00f3. Solicita uno nuevo.');
    expect(screen.getByTestId('recovery')).toHaveTextContent('true');
  });

  it('leaves recovery mode when the user signs out', async () => {
    await renderProvider();
    await act(async () => {
      await mocks.listener?.('PASSWORD_RECOVERY', { user: { id: 'u1' } });
    });
    await act(async () => {
      await mocks.listener?.('SIGNED_OUT', null);
    });
    expect(screen.getByTestId('recovery')).toHaveTextContent('false');
  });
});
describe('AuthContext: phone of the user', () => {
  beforeEach(() => {
    mocks.profile = { id: 'u1', role: 'client', full_name: 'Ana', phone: null };
  });
  afterEach(cleanup);

  const signIn = async (metadata: Record<string, unknown>) => {
    await act(async () => {
      await mocks.listener?.('SIGNED_IN', { user: { id: 'u1', user_metadata: metadata } });
    });
  };

  it('uses the phone given when registering when the profile has none', async () => {
    await renderProvider();
    await signIn({ phone: '+51987654321' });
    await waitFor(() => expect(auth.user?.phone).toBe('+51987654321'));
  });

  it('keeps the phone of the profile when it has one', async () => {
    mocks.profile.phone = '+51911222333';
    await renderProvider();
    await signIn({ phone: '+51987654321' });
    await waitFor(() => expect(auth.user?.phone).toBe('+51911222333'));
  });

  it('has no phone when neither the profile nor the registration has one', async () => {
    await renderProvider();
    await signIn({ phone: '  ' });
    await waitFor(() => expect(auth.user).not.toBeNull());
    expect(auth.user?.phone ?? null).toBeNull();
  });
});
