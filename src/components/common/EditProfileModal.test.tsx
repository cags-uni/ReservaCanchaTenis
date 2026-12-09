import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EditProfileModal from './EditProfileModal';

const mocks = vi.hoisted(() => ({
  updateProfile: vi.fn(),
  changeEmail: vi.fn(),
  auth: {
    user: { id: 'u1', full_name: 'Juan Pérez', phone: '+51987654321' } as {
      id: string;
      full_name: string;
      phone: string | null;
    },
    session: { user: { id: 'u1', email: 'juan@mail.com', new_email: undefined as string | undefined } },
  },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({ ...mocks.auth, updateProfile: mocks.updateProfile, changeEmail: mocks.changeEmail }),
}));

describe('EditProfileModal', () => {
  const onClose = vi.fn();
  const renderModal = () => render(<EditProfileModal onClose={onClose} />);
  const name = () => screen.getByLabelText('Nombre completo') as HTMLInputElement;
  const phone = () => screen.getByPlaceholderText('999 999 999') as HTMLInputElement;
  const email = () => screen.getByLabelText('Correo electrónico') as HTMLInputElement;
  const save = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: 'Guardar' }));
  const replace = async (user: ReturnType<typeof userEvent.setup>, input: HTMLElement, text: string) => {
    await user.clear(input);
    if (text) await user.type(input, text);
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateProfile.mockResolvedValue({ error: null });
    mocks.changeEmail.mockResolvedValue({ error: null });
    mocks.auth.user = { id: 'u1', full_name: 'Juan Pérez', phone: '+51987654321' };
    mocks.auth.session = { user: { id: 'u1', email: 'juan@mail.com', new_email: undefined } };
  });
  afterEach(cleanup);

  it('starts with the saved name, phone and e-mail', () => {
    renderModal();
    expect(screen.getByRole('dialog')).toHaveTextContent('Editar perfil');
    expect(name().value).toBe('Juan Pérez');
    expect(phone().value).toBe('987654321');
    expect(screen.getByLabelText('Código de país')).toHaveValue('PE');
    expect(email().value).toBe('juan@mail.com');
  });

  it('shows a phone saved without a country code (older accounts)', () => {
    mocks.auth.user = { id: 'u1', full_name: 'Juan Pérez', phone: '987654321' };
    renderModal();
    expect(phone().value).toBe('987654321');
    expect(screen.getByLabelText('Código de país')).toHaveValue('PE');
  });

  it('shows the country of a foreign number', () => {
    mocks.auth.user = { id: 'u1', full_name: 'Juan Pérez', phone: '+573001234567' };
    renderModal();
    expect(screen.getByLabelText('Código de país')).toHaveValue('CO');
    expect(screen.getByPlaceholderText('Número')).toHaveValue('3001234567');
  });

  it('does not ask for the current password unless the e-mail changes', async () => {
    const user = userEvent.setup();
    renderModal();
    expect(screen.queryByLabelText('Contraseña actual')).not.toBeInTheDocument();

    await replace(user, email(), 'nuevo@mail.com');
    expect(screen.getByLabelText('Contraseña actual')).toHaveAttribute('autocomplete', 'current-password');

    await replace(user, email(), 'juan@mail.com');
    expect(screen.queryByLabelText('Contraseña actual')).not.toBeInTheDocument();
  });

  describe('validation', () => {
    it('does not accept an empty phone', async () => {
      const user = userEvent.setup();
      renderModal();
      await replace(user, phone(), '');
      await save(user);

      expect(await screen.findByText('Ingresa tu número de WhatsApp.')).toBeInTheDocument();
      expect(mocks.updateProfile).not.toHaveBeenCalled();
    });

    it('does not accept a Peruvian number that is not a mobile', async () => {
      const user = userEvent.setup();
      renderModal();
      await replace(user, phone(), '12345');
      await save(user);

      expect(await screen.findByText(/9 dígitos que empiecen con 9/)).toBeInTheDocument();
      expect(mocks.updateProfile).not.toHaveBeenCalled();
    });

    it('does not accept an empty or too short name', async () => {
      const user = userEvent.setup();
      renderModal();
      await replace(user, name(), '   ');
      await save(user);
      expect(await screen.findByText('Ingresa tu nombre completo.')).toBeInTheDocument();

      await replace(user, name(), 'Jo');
      await save(user);
      expect(await screen.findByText(/al menos 3 caracteres/)).toBeInTheDocument();
      expect(mocks.updateProfile).not.toHaveBeenCalled();
    });

    it('does not accept an e-mail that is not valid', async () => {
      const user = userEvent.setup();
      renderModal();
      await replace(user, email(), 'sin-arroba');
      await save(user);

      expect(await screen.findByText('Ingresa un correo electrónico válido.')).toBeInTheDocument();
      expect(mocks.changeEmail).not.toHaveBeenCalled();
    });

    it('requires the current password to change the e-mail', async () => {
      const user = userEvent.setup();
      renderModal();
      await replace(user, email(), 'nuevo@mail.com');
      await save(user);

      expect(await screen.findByText(/Ingresa tu contraseña actual para cambiar el correo/)).toBeInTheDocument();
      expect(mocks.changeEmail).not.toHaveBeenCalled();
    });
  });

  describe('saving', () => {
    it('says so when nothing changed, without calling anything', async () => {
      const user = userEvent.setup();
      renderModal();
      await save(user);

      expect(await screen.findByText('No hiciste ningún cambio.')).toBeInTheDocument();
      expect(mocks.updateProfile).not.toHaveBeenCalled();
      expect(mocks.changeEmail).not.toHaveBeenCalled();
    });

    it('saves the name and the phone in international format', async () => {
      const user = userEvent.setup();
      renderModal();
      await replace(user, name(), '  Juan Carlos Pérez ');
      await replace(user, phone(), '911 222 333');
      await save(user);

      await waitFor(() =>
        expect(mocks.updateProfile).toHaveBeenCalledWith({
          fullName: 'Juan Carlos Pérez',
          phone: '+51911222333',
        })
      );
      expect(await screen.findByRole('status')).toHaveTextContent('Tus datos se actualizaron');
      expect(mocks.changeEmail).not.toHaveBeenCalled();
    });

    it('saves a number of another country with its code', async () => {
      const user = userEvent.setup();
      renderModal();
      fireEvent.change(screen.getByLabelText('Código de país'), { target: { value: 'CO' } });
      await replace(user, screen.getByPlaceholderText('Número'), '3001234567');
      await save(user);

      await waitFor(() =>
        expect(mocks.updateProfile).toHaveBeenCalledWith({ fullName: 'Juan Pérez', phone: '+573001234567' })
      );
    });

    it('starts the e-mail change and explains that it must be confirmed', async () => {
      const user = userEvent.setup();
      renderModal();
      await replace(user, email(), 'nuevo@mail.com');
      await user.type(screen.getByLabelText('Contraseña actual'), 'secreto1');
      await save(user);

      await waitFor(() => expect(mocks.changeEmail).toHaveBeenCalledWith('nuevo@mail.com', 'secreto1'));
      const message = (await screen.findByRole('status')).parentElement as HTMLElement;
      expect(message).toHaveTextContent('Cambios guardados');
      expect(message).toHaveTextContent('nuevo@mail.com');
      expect(message).toHaveTextContent('seguirás entrando con juan@mail.com');
      // Only the e-mail changed
      expect(mocks.updateProfile).not.toHaveBeenCalled();
    });

    it('saves everything when the three change', async () => {
      const user = userEvent.setup();
      renderModal();
      await replace(user, name(), 'Juan Carlos');
      await replace(user, email(), 'nuevo@mail.com');
      await user.type(screen.getByLabelText('Contraseña actual'), 'secreto1');
      await save(user);

      await waitFor(() => expect(mocks.updateProfile).toHaveBeenCalled());
      await waitFor(() => expect(mocks.changeEmail).toHaveBeenCalled());
      expect(await screen.findByText(/Tu nombre y tu teléfono ya están actualizados/)).toBeInTheDocument();
    });

    it('closes from the final button', async () => {
      const user = userEvent.setup();
      renderModal();
      await replace(user, name(), 'Juan Carlos');
      await save(user);
      await user.click(await screen.findByRole('button', { name: 'Listo' }));
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('errors', () => {
    it('shows why the profile could not be saved and does not touch the e-mail', async () => {
      const user = userEvent.setup();
      mocks.updateProfile.mockResolvedValue({ error: new Error('No se pudieron guardar tus datos. Intenta de nuevo.') });
      renderModal();
      await replace(user, name(), 'Juan Carlos');
      await replace(user, email(), 'nuevo@mail.com');
      await user.type(screen.getByLabelText('Contraseña actual'), 'secreto1');
      await save(user);

      expect(await screen.findByText('No se pudieron guardar tus datos. Intenta de nuevo.')).toBeInTheDocument();
      expect(mocks.changeEmail).not.toHaveBeenCalled();
    });

    it('puts a wrong password in its own field', async () => {
      const user = userEvent.setup();
      mocks.changeEmail.mockResolvedValue({ error: new Error('La contraseña actual no es correcta.') });
      renderModal();
      await replace(user, email(), 'nuevo@mail.com');
      await user.type(screen.getByLabelText('Contraseña actual'), 'mala');
      await save(user);

      const alert = await screen.findByText('La contraseña actual no es correcta.');
      expect(alert).toHaveAttribute('id', 'profile-password-error');
    });

    it('puts an e-mail problem in the e-mail field, and says what was saved', async () => {
      const user = userEvent.setup();
      mocks.changeEmail.mockResolvedValue({ error: new Error('Ese correo ya está en uso por otra cuenta.') });
      renderModal();
      await replace(user, name(), 'Juan Carlos');
      await replace(user, email(), 'otro@mail.com');
      await user.type(screen.getByLabelText('Contraseña actual'), 'secreto1');
      await save(user);

      const alert = await screen.findByText('Ese correo ya está en uso por otra cuenta.');
      expect(alert).toHaveAttribute('id', 'profile-email-error');
      expect(screen.getByText('Tu nombre y tu teléfono sí se guardaron.')).toBeInTheDocument();
    });
  });

  it('shows an e-mail change still waiting for its confirmation', () => {
    mocks.auth.session = { user: { id: 'u1', email: 'juan@mail.com', new_email: 'pendiente@mail.com' } };
    renderModal();
    expect(screen.getByText(/Pendiente de confirmar/)).toHaveTextContent('pendiente@mail.com');
  });

  it('cancels without saving', async () => {
    const user = userEvent.setup();
    renderModal();
    await replace(user, name(), 'Otro nombre');
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
    expect(mocks.updateProfile).not.toHaveBeenCalled();
  });
});