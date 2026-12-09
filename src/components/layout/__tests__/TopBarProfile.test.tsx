import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import TopBar from '../TopBar';

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({
    user: { id: 'u1', full_name: 'María Castillo', phone: '+51987654321', avatar_url: null },
    session: { user: { id: 'u1', email: 'maria@mail.com' } },
    isAuthenticated: true,
    isAdmin: false,
    signOut: vi.fn(),
    refreshProfile: vi.fn(),
    changePassword: vi.fn(),
    updateProfile: vi.fn(),
    changeEmail: vi.fn(),
  }),
}));
vi.mock('@/context/SettingsContext', () => ({
  useSocialSettings: () => ({ whatsappNumber: '', facebookUrl: '', instagramUrl: '' }),
}));

const openMenu = async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <TopBar />
    </MemoryRouter>
  );
  await user.click(screen.getByRole('button', { name: 'Menú de cuenta' }));
  return user;
};

describe('TopBar edit profile option', () => {
  afterEach(cleanup);

  it('is in the account menu', async () => {
    await openMenu();
    const items = screen.getAllByRole('button').map((b) => b.textContent?.trim());
    expect(items).toContain('Editar perfil');
  });

  it('opens the dialog with the saved data and closes the menu', async () => {
    const user = await openMenu();
    await user.click(screen.getByRole('button', { name: 'Editar perfil' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Editar perfil');
    expect(within(dialog).getByLabelText('Nombre completo')).toHaveValue('María Castillo');
    expect(within(dialog).getByLabelText('Correo electrónico')).toHaveValue('maria@mail.com');
    expect(screen.queryByRole('navigation', { name: 'Cuenta' })).not.toBeInTheDocument();
  });

  it('closes with Cancelar and starts fresh the next time', async () => {
    const user = await openMenu();
    await user.click(screen.getByRole('button', { name: 'Editar perfil' }));
    const dialog = await screen.findByRole('dialog');
    await user.clear(within(dialog).getByLabelText('Nombre completo'));
    await user.type(within(dialog).getByLabelText('Nombre completo'), 'Otro');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Menú de cuenta' }));
    await user.click(screen.getByRole('button', { name: 'Editar perfil' }));
    expect(within(await screen.findByRole('dialog')).getByLabelText('Nombre completo')).toHaveValue('María Castillo');
  });
});