import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import ResetPasswordPage, { LINK_WAIT_MS } from '../ResetPasswordPage';

const mocks = vi.hoisted(() => ({
  updatePassword: vi.fn(),
  auth: {
    loading: false,
    session: null as null | { user: { id: string } },
    isPasswordRecovery: false,
    isAdmin: false,
  },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({ ...mocks.auth, updatePassword: mocks.updatePassword }),
}));

function Where() {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/restablecer-contrasena']}>
      <Routes>
        <Route path="/restablecer-contrasena" element={<ResetPasswordPage />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );

const fill = (password: string, confirm: string) => {
  fireEvent.change(screen.getByLabelText('Nueva contrase\u00f1a'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Confirmar nueva contrase\u00f1a'), { target: { value: confirm } });
};
const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar contrase\u00f1a' }));

describe('ResetPasswordPage', () => {
  beforeEach(() => {
    mocks.updatePassword.mockReset();
    mocks.updatePassword.mockResolvedValue({ error: null });
    mocks.auth.loading = false;
    mocks.auth.session = { user: { id: 'u1' } };
    mocks.auth.isPasswordRecovery = true;
    mocks.auth.isAdmin = false;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  describe('with the link of the email', () => {
    it('asks for the new password twice', () => {
      renderPage();
      expect(screen.getByRole('heading', { name: 'Nueva contrase\u00f1a' })).toBeInTheDocument();
      expect(screen.getByLabelText('Confirmar nueva contrase\u00f1a')).toBeInTheDocument();
    });

    it('requires the minimum length', () => {
      renderPage();
      fill('12345', '12345');
      save();
      expect(screen.getByText(/al menos 6 caracteres/)).toBeInTheDocument();
      expect(mocks.updatePassword).not.toHaveBeenCalled();
    });

    it('requires both passwords to match', () => {
      renderPage();
      fill('secreto1', 'secreto2');
      save();
      expect(screen.getByText('Las contrase\u00f1as no coinciden.')).toBeInTheDocument();
      expect(mocks.updatePassword).not.toHaveBeenCalled();
    });

    it('saves the password and offers to continue', async () => {
      renderPage();
      fill('secreto1', 'secreto1');
      save();

      await waitFor(() => expect(mocks.updatePassword).toHaveBeenCalledWith('secreto1'));
      expect(await screen.findByText('Tu contrase\u00f1a se actualiz\u00f3')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
      expect(screen.getByTestId('where')).toHaveTextContent('/');
    });

    it('takes an administrator to the admin panel', async () => {
      mocks.auth.isAdmin = true;
      renderPage();
      fill('secreto1', 'secreto1');
      save();
      fireEvent.click(await screen.findByRole('button', { name: 'Continuar' }));
      expect(screen.getByTestId('where')).toHaveTextContent('/admin');
    });

    it('shows why the password could not be saved', async () => {
      mocks.updatePassword.mockResolvedValue({ error: new Error('El enlace venci\u00f3 o ya se us\u00f3.') });
      renderPage();
      fill('secreto1', 'secreto1');
      save();
      expect(await screen.findByText('El enlace venci\u00f3 o ya se us\u00f3.')).toBeInTheDocument();
      expect(screen.queryByText('Tu contrase\u00f1a se actualiz\u00f3')).not.toBeInTheDocument();
    });
  });

  describe('without a valid link', () => {
    beforeEach(() => {
      mocks.auth.session = null;
      mocks.auth.isPasswordRecovery = false;
      vi.useFakeTimers({ shouldAdvanceTime: true });
    });

    it('waits a moment for the link before giving up', async () => {
      renderPage();
      expect(screen.getByText('Verificando enlace...')).toBeInTheDocument();
      expect(screen.queryByText('Enlace no v\u00e1lido')).not.toBeInTheDocument();

      await act(async () => {
        await vi.advanceTimersByTimeAsync(LINK_WAIT_MS);
      });
      expect(screen.getByRole('heading', { name: 'Enlace no v\u00e1lido' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Solicitar un enlace nuevo' })).toHaveAttribute(
        'href',
        '/recuperar-contrasena'
      );
      expect(screen.queryByLabelText('Nueva contrase\u00f1a')).not.toBeInTheDocument();
    });

    it('does not let a signed-in user change the password without the link', async () => {
      // A normal session (no recovery) must use "Cambiar contrase\u00f1a", which asks for the current one
      mocks.auth.session = { user: { id: 'u1' } };
      renderPage();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(LINK_WAIT_MS);
      });
      expect(screen.getByRole('heading', { name: 'Enlace no v\u00e1lido' })).toBeInTheDocument();
      expect(screen.queryByLabelText('Nueva contrase\u00f1a')).not.toBeInTheDocument();
    });

    it('does not decide while the session is loading', async () => {
      mocks.auth.loading = true;
      renderPage();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(LINK_WAIT_MS);
      });
      expect(screen.queryByText('Enlace no v\u00e1lido')).not.toBeInTheDocument();
    });
  });
});