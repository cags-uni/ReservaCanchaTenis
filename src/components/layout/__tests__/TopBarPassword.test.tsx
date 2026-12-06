import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import TopBar from '../TopBar';

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({
    user: { id: 'u1', full_name: 'María Castillo', avatar_url: null },
    isAuthenticated: true,
    isAdmin: false,
    signOut: vi.fn(),
    refreshProfile: vi.fn(),
    changePassword: vi.fn(),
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

describe('TopBar change password option', () => {
  afterEach(cleanup);

  it('is in the account menu', async () => {
    await openMenu();
    const items = screen.getAllByRole('button').map((b) => b.textContent?.trim());
    expect(items).toContain('Cambiar contraseña');
  });

  it('opens the dialog and closes the menu', async () => {
    const user = await openMenu();
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Cambiar contraseña');
    expect(screen.getByLabelText('Contraseña actual')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Cuenta' })).not.toBeInTheDocument();
  });

});