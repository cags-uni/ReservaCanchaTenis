import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import TopBar from '../TopBar';

const mocks = vi.hoisted(() => ({
  user: { id: 'u1', full_name: 'Mar\u00eda Castillo', avatar_url: null as string | null },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({
    user: mocks.user,
    isAuthenticated: true,
    isAdmin: false,
    signOut: vi.fn(),
    refreshProfile: vi.fn(),
  }),
}));
vi.mock('@/context/SettingsContext', () => ({
  useSocialSettings: () => ({ whatsappNumber: '', facebookUrl: '', instagramUrl: '' }),
}));

const renderBar = () =>
  render(
    <MemoryRouter>
      <TopBar />
    </MemoryRouter>
  );

const openMenu = async () => {
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Men\u00fa de cuenta' }));
  return user;
};

describe('TopBar profile photo', () => {
  beforeEach(() => {
    mocks.user = { id: 'u1', full_name: 'Mar\u00eda Castillo', avatar_url: null };
  });
  afterEach(cleanup);

  it('shows the initials in the account button when there is no photo', () => {
    renderBar();
    expect(screen.getByRole('button', { name: 'Men\u00fa de cuenta' })).toHaveTextContent('MC');
  });

  it('shows the photo in the account button', () => {
    mocks.user = { ...mocks.user, avatar_url: 'https://cdn/a.jpg' };
    renderBar();
    const button = screen.getByRole('button', { name: 'Men\u00fa de cuenta' });
    expect(button.querySelector('img')).toHaveAttribute('src', 'https://cdn/a.jpg');
    expect(button).not.toHaveTextContent('MC');
  });

  it('offers to add a photo from the menu and opens the photo dialog', async () => {
    renderBar();
    const user = await openMenu();
    await user.click(screen.getByRole('button', { name: 'Agregar foto' }));

    expect(await screen.findByRole('dialog')).toHaveTextContent('Foto de perfil');
    // The menu closes
    expect(screen.queryByRole('navigation', { name: 'Cuenta' })).not.toBeInTheDocument();
  });

  it('offers to change the photo when there is one', async () => {
    mocks.user = { ...mocks.user, avatar_url: 'https://cdn/a.jpg' };
    renderBar();
    await openMenu();
    expect(screen.getByRole('button', { name: 'Cambiar foto' })).toBeInTheDocument();
  });
});