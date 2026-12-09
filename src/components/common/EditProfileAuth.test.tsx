import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, act } from '@testing-library/react';
import { AuthProvider } from '@/context/AuthContext';
import useAuth from '@/context/AuthContext';

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  signInWithPassword: vi.fn(),
  updateUser: vi.fn(),
  update: vi.fn(),
  eqUpdate: vi.fn(),
  selectUpdated: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({
          single: () =>
            Promise.resolve({
              data: { id: 'u1', role: 'client', full_name: 'Juan Pérez', phone: '+51987654321' },
              error: null,
            }),
        }),
      }),
      update: mocks.update,
    }),
    auth: {
      getSession: mocks.getSession,
      onAuthStateChange: mocks.onAuthStateChange,
      signInWithPassword: mocks.signInWithPassword,
      updateUser: mocks.updateUser,
    },
  },
}));

const session = { access_token: 'a', user: { id: 'u1', email: 'juan@mail.com' } };
let auth: ReturnType<typeof useAuth>;
const Probe = () => {
  auth = useAuth();
  return <div data-testid="who">{auth.user ? `${auth.user.full_name}|${auth.user.phone}` : 'none'}</div>;
};

const renderProvider = async () => {
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
  await waitFor(() => expect(screen.getByTestId('who')).toHaveTextContent('Juan Pérez|+51987654321'));
};

describe('AuthContext: personal data', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getSession.mockResolvedValue({ data: { session } });
    mocks.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    mocks.signInWithPassword.mockResolvedValue({ error: null });
    mocks.updateUser.mockResolvedValue({ error: null });
    mocks.selectUpdated.mockResolvedValue({ data: [{ id: 'u1' }], error: null });
    mocks.eqUpdate.mockReturnValue({ select: mocks.selectUpdated });
    mocks.update.mockReturnValue({ eq: mocks.eqUpdate });
  });
  afterEach(cleanup);

  describe('updateProfile', () => {
    it('saves the name and the phone in the profile of the signed-in user and shows them', async () => {
      await renderProvider();
      let result: { error: Error | null } | undefined;
      await act(async () => {
        result = await auth.updateProfile({ fullName: '  Juan Carlos Pérez ', phone: '+51911222333' });
      });

      expect(result?.error).toBeNull();
      expect(mocks.update).toHaveBeenCalledWith(
        expect.objectContaining({ full_name: 'Juan Carlos Pérez', phone: '+51911222333' })
      );
      // Only the own row, and nothing about the role
      expect(mocks.eqUpdate).toHaveBeenCalledWith('id', 'u1');
      expect(Object.keys(mocks.update.mock.calls[0][0])).not.toContain('role');
      expect(screen.getByTestId('who')).toHaveTextContent('Juan Carlos Pérez|+51911222333');
    });

    it('fails when the database does not return the row (blocked by the access rules)', async () => {
      mocks.selectUpdated.mockResolvedValue({ data: [], error: null });
      await renderProvider();
      let result: { error: Error | null } | undefined;
      await act(async () => {
        result = await auth.updateProfile({ fullName: 'Otro Nombre', phone: '+51911222333' });
      });

      expect(result?.error?.message).toBe('No se pudieron guardar tus datos. Intenta de nuevo.');
      expect(screen.getByTestId('who')).toHaveTextContent('Juan Pérez|+51987654321');
    });

    it('fails with a database error without changing what is shown', async () => {
      mocks.selectUpdated.mockResolvedValue({ data: null, error: { message: 'boom' } });
      await renderProvider();
      let result: { error: Error | null } | undefined;
      await act(async () => {
        result = await auth.updateProfile({ fullName: 'Otro Nombre', phone: '+51911222333' });
      });
      expect(result?.error).not.toBeNull();
      expect(screen.getByTestId('who')).toHaveTextContent('Juan Pérez|+51987654321');
    });

    it('reports a connection failure', async () => {
      mocks.selectUpdated.mockRejectedValue(new Error('Failed to fetch'));
      await renderProvider();
      let result: { error: Error | null } | undefined;
      await act(async () => {
        result = await auth.updateProfile({ fullName: 'Otro Nombre', phone: '+51911222333' });
      });
      expect(result?.error?.message).toMatch(/conexión/);
    });
  });

  describe('changeEmail', () => {
    it('checks the current password with the current e-mail, then asks Supabase for the change', async () => {
      await renderProvider();
      let result: { error: Error | null } | undefined;
      await act(async () => {
        result = await auth.changeEmail(' nuevo@mail.com ', 'secreto1');
      });

      expect(result?.error).toBeNull();
      expect(mocks.signInWithPassword).toHaveBeenCalledWith({ email: 'juan@mail.com', password: 'secreto1' });
      expect(mocks.updateUser).toHaveBeenCalledWith(
        { email: 'nuevo@mail.com' },
        { emailRedirectTo: `${window.location.origin}/` }
      );
      expect(mocks.signInWithPassword.mock.invocationCallOrder[0]).toBeLessThan(
        mocks.updateUser.mock.invocationCallOrder[0]
      );
    });

    it('changes nothing when the current password is wrong', async () => {
      mocks.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
      await renderProvider();
      let result: { error: Error | null } | undefined;
      await act(async () => {
        result = await auth.changeEmail('nuevo@mail.com', 'mala');
      });
      expect(result?.error?.message).toBe('La contraseña actual no es correcta.');
      expect(mocks.updateUser).not.toHaveBeenCalled();
    });

    it('explains when the e-mail already belongs to another account', async () => {
      mocks.updateUser.mockResolvedValue({
        error: { message: 'A user with this email address has already been registered' },
      });
      await renderProvider();
      let result: { error: Error | null } | undefined;
      await act(async () => {
        result = await auth.changeEmail('otro@mail.com', 'secreto1');
      });
      expect(result?.error?.message).toBe('Ese correo ya está en uso por otra cuenta.');
    });

    it('explains when the new e-mail is the same as the current one', async () => {
      mocks.updateUser.mockResolvedValue({
        error: { message: 'New email address should be different from the current email address.' },
      });
      await renderProvider();
      let result: { error: Error | null } | undefined;
      await act(async () => {
        result = await auth.changeEmail('juan@mail.com', 'secreto1');
      });
      expect(result?.error?.message).toBe('El nuevo correo debe ser distinto al actual.');
    });

    it('translates the e-mail rate limit', async () => {
      mocks.updateUser.mockResolvedValue({ error: { message: 'email rate limit exceeded' } });
      await renderProvider();
      let result: { error: Error | null } | undefined;
      await act(async () => {
        result = await auth.changeEmail('nuevo@mail.com', 'secreto1');
      });
      expect(result?.error?.message).toMatch(/demasiados correos/);
    });
  });
});