import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ChangePasswordModal from './ChangePasswordModal';

const mocks = vi.hoisted(() => ({ changePassword: vi.fn() }));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({ changePassword: mocks.changePassword }),
}));

describe('ChangePasswordModal', () => {
  const onClose = vi.fn();

  const renderModal = () => render(<ChangePasswordModal isOpen onClose={onClose} />);
  const field = (label: string) => screen.getByLabelText(label);
  const fill = async (user: ReturnType<typeof userEvent.setup>, current: string, next: string, confirm = next) => {
    await user.type(field('Contraseña actual'), current);
    await user.type(field('Nueva contraseña'), next);
    await user.type(field('Confirmar nueva contraseña'), confirm);
  };
  const submit = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Guardar' }));

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.changePassword.mockResolvedValue({ error: null });
  });
  afterEach(cleanup);

  it('asks for the current password, the new one and its confirmation', () => {
    renderModal();
    expect(screen.getByRole('dialog')).toHaveTextContent('Cambiar contraseña');
    expect(field('Contraseña actual')).toHaveAttribute('type', 'password');
    expect(field('Contraseña actual')).toHaveAttribute('autocomplete', 'current-password');
    expect(field('Nueva contraseña')).toHaveAttribute('autocomplete', 'new-password');
    expect(field('Confirmar nueva contraseña')).toHaveAttribute('type', 'password');
  });

  it('changes the password and confirms it', async () => {
    const user = userEvent.setup();
    renderModal();
    await fill(user, 'vieja123', 'nueva456');
    await submit(user);

    await waitFor(() => expect(mocks.changePassword).toHaveBeenCalledWith('vieja123', 'nueva456'));
    expect(await screen.findByRole('status')).toHaveTextContent('Tu contraseña se actualizó');
    // The form is gone, so the passwords are not left on screen
    expect(screen.queryByLabelText('Nueva contraseña')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Listo' }));
    expect(onClose).toHaveBeenCalled();
  });

  describe('Validation (nothing is sent)', () => {
    it('requires the current password', async () => {
      const user = userEvent.setup();
      renderModal();
      await user.type(field('Nueva contraseña'), 'nueva456');
      await user.type(field('Confirmar nueva contraseña'), 'nueva456');
      await submit(user);
      expect(screen.getByText('Ingresa tu contraseña actual.')).toBeInTheDocument();
      expect(mocks.changePassword).not.toHaveBeenCalled();
    });

    it('requires at least 6 characters', async () => {
      const user = userEvent.setup();
      renderModal();
      await fill(user, 'vieja123', 'abc12');
      await submit(user);
      expect(screen.getByText('La nueva contraseña debe tener al menos 6 caracteres.')).toBeInTheDocument();
      expect(mocks.changePassword).not.toHaveBeenCalled();
    });

    it('requires the new password to differ from the current one', async () => {
      const user = userEvent.setup();
      renderModal();
      await fill(user, 'misma123', 'misma123');
      await submit(user);
      expect(screen.getByText('La nueva contraseña debe ser distinta a la actual.')).toBeInTheDocument();
      expect(mocks.changePassword).not.toHaveBeenCalled();
    });

    it('requires both new passwords to match', async () => {
      const user = userEvent.setup();
      renderModal();
      await fill(user, 'vieja123', 'nueva456', 'nueva457');
      await submit(user);
      expect(screen.getByText('Las contraseñas no coinciden.')).toBeInTheDocument();
      expect(mocks.changePassword).not.toHaveBeenCalled();
    });

    it('marks the wrong fields as invalid', async () => {
      const user = userEvent.setup();
      renderModal();
      await submit(user);
      expect(field('Contraseña actual')).toHaveAttribute('aria-invalid', 'true');
      expect(field('Nueva contraseña')).toHaveAttribute('aria-invalid', 'true');
    });
  });

  describe('Errors from the server', () => {
    it('shows a wrong current password on its own field and keeps the form', async () => {
      mocks.changePassword.mockResolvedValue({ error: new Error('La contraseña actual no es correcta.') });
      const user = userEvent.setup();
      renderModal();
      await fill(user, 'equivocada', 'nueva456');
      await submit(user);

      expect(await screen.findByText('La contraseña actual no es correcta.')).toBeInTheDocument();
      expect(field('Contraseña actual')).toHaveAttribute('aria-invalid', 'true');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('shows any other error above the buttons', async () => {
      mocks.changePassword.mockResolvedValue({ error: new Error('Esa contraseña es demasiado común. Elige una más segura.') });
      const user = userEvent.setup();
      renderModal();
      await fill(user, 'vieja123', '123456');
      await submit(user);
      expect(await screen.findByText('Esa contraseña es demasiado común. Elige una más segura.')).toBeInTheDocument();
    });
  });

  it('disables the form while saving, so it cannot be sent twice', async () => {
    let finish: (value: { error: null }) => void = () => {};
    mocks.changePassword.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    renderModal();
    await fill(user, 'vieja123', 'nueva456');
    await submit(user);

    expect(await screen.findByRole('button', { name: 'Guardando...' })).toBeDisabled();
    expect(field('Nueva contraseña')).toBeDisabled();
    expect(mocks.changePassword).toHaveBeenCalledTimes(1);

    finish({ error: null });
    expect(await screen.findByRole('status')).toBeInTheDocument();
  });

  it('shows and hides the passwords', async () => {
    const user = userEvent.setup();
    renderModal();
    await user.click(screen.getByLabelText('Mostrar contraseñas'));
    expect(field('Contraseña actual')).toHaveAttribute('type', 'text');
    expect(field('Nueva contraseña')).toHaveAttribute('type', 'text');
    expect(field('Confirmar nueva contraseña')).toHaveAttribute('type', 'text');
    await user.click(screen.getByLabelText('Mostrar contraseñas'));
    expect(field('Nueva contraseña')).toHaveAttribute('type', 'password');
  });

  it('cancels without sending anything', async () => {
    const user = userEvent.setup();
    renderModal();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
    expect(mocks.changePassword).not.toHaveBeenCalled();
  });
});