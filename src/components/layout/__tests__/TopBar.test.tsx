import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import TopBar, { getInitials } from '../TopBar';
import { CLUB_NAME } from '@/lib/club';

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  navigate: vi.fn(),
  auth: {
    user: null as null | { id: string; full_name: string },
    isAuthenticated: false,
    isAdmin: false,
  },
  whatsapp: '+51 999 888 777',
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));

vi.mock('@/context/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/context/AuthContext')>()),
  default: () => ({ ...mocks.auth, signOut: mocks.signOut }),
}));

vi.mock('@/context/SettingsContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/context/SettingsContext')>()),
  useSocialSettings: () => ({ whatsappNumber: mocks.whatsapp, facebookUrl: '', instagramUrl: '' }),
}));

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => mocks.navigate,
}));

const signIn = (overrides: Partial<typeof mocks.auth> = {}) => {
  mocks.auth = {
    user: { id: 'u1', full_name: 'Mar\u00eda Castillo' },
    isAuthenticated: true,
    isAdmin: false,
    ...overrides,
  };
};

const renderBar = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <TopBar />
    </MemoryRouter>
  );

const accountButton = () => screen.getByRole('button', { name: 'Men\u00fa de cuenta' });

describe('getInitials', () => {
  it('uses the first and last name', () => {
    expect(getInitials('Mar\u00eda Castillo')).toBe('MC');
    expect(getInitials('Juan Carlos P\u00e9rez Soto')).toBe('JS');
  });

  it('uses one letter for a single name and upper-cases it', () => {
    expect(getInitials('ana')).toBe('A');
  });

  it('handles extra spaces and empty values', () => {
    expect(getInitials('  Mar\u00eda   Castillo ')).toBe('MC');
    expect(getInitials('')).toBe('?');
    expect(getInitials(null)).toBe('?');
    expect(getInitials(undefined)).toBe('?');
  });
});

describe('TopBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth = { user: null, isAuthenticated: false, isAdmin: false };
    mocks.whatsapp = '+51 999 888 777';
    mocks.signOut.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  describe('Visibility', () => {
    it.each(['/', '/my-reservations', '/reservation'])('is shown on %s', (path) => {
      renderBar(path);
      expect(screen.getByRole('banner')).toBeInTheDocument();
    });

    it.each(['/admin', '/admin/pending', '/admin/settings', '/login', '/register'])(
      'is hidden on %s (those screens bring their own header)',
      (path) => {
        renderBar(path);
        expect(screen.queryByRole('banner')).not.toBeInTheDocument();
      }
    );

    it('is not confused by routes that merely start with the same letters', () => {
      renderBar('/administracion-publica');
      expect(screen.getByRole('banner')).toBeInTheDocument();
    });
  });

  describe('Brand', () => {
    it('links to the home page', () => {
      renderBar('/my-reservations');
      const brand = screen.getByRole('link', { name: new RegExp(CLUB_NAME, 'i') });
      expect(brand).toHaveAttribute('href', '/');
      expect(brand).toHaveTextContent(CLUB_NAME);
    });
  });

  describe('Help link', () => {
    it('opens a WhatsApp chat with the club number and a prepared message', () => {
      renderBar();
      const help = screen.getByRole('link', { name: '\u00bfNecesitas ayuda?' });

      const href = help.getAttribute('href') as string;
      expect(href.startsWith('https://web.whatsapp.com/send?phone=51999888777&text=')).toBe(true);
      expect(decodeURIComponent(href.split('&text=')[1])).toBe('Hola, necesito ayuda con mi reserva.');
      expect(help).toHaveAttribute('target', '_blank');
      expect(help.getAttribute('rel')).toContain('noopener');
    });

    it('is hidden when the club has no WhatsApp number', () => {
      mocks.whatsapp = '';
      renderBar();
      expect(screen.queryByRole('link', { name: '\u00bfNecesitas ayuda?' })).not.toBeInTheDocument();
    });

    it('is hidden when the number is not usable', () => {
      mocks.whatsapp = '123';
      renderBar();
      expect(screen.queryByRole('link', { name: '\u00bfNecesitas ayuda?' })).not.toBeInTheDocument();
    });
  });

  describe('Signed out', () => {
    it('offers to sign in and remembers the current page', () => {
      renderBar('/my-reservations');
      expect(screen.getByRole('link', { name: 'Iniciar sesi\u00f3n' })).toHaveAttribute('href', '/login');
      expect(screen.queryByRole('button', { name: 'Men\u00fa de cuenta' })).not.toBeInTheDocument();
    });
  });

  describe('Signed in', () => {
    beforeEach(() => signIn());

    it('shows the initials in the avatar and hides the sign-in link', () => {
      renderBar();
      expect(accountButton()).toHaveTextContent('MC');
      expect(screen.queryByRole('link', { name: 'Iniciar sesi\u00f3n' })).not.toBeInTheDocument();
    });

    it('keeps the menu closed until the avatar is pressed', () => {
      renderBar();
      expect(accountButton()).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByRole('navigation', { name: 'Cuenta' })).not.toBeInTheDocument();
    });

    it('opens the menu with the name, the role and the links', async () => {
      const user = userEvent.setup();
      renderBar();
      await user.click(accountButton());

      expect(accountButton()).toHaveAttribute('aria-expanded', 'true');
      const menu = screen.getByRole('navigation', { name: 'Cuenta' });
      expect(screen.getByText('Mar\u00eda Castillo')).toBeInTheDocument();
      expect(screen.getByText('Cuenta de cliente')).toBeInTheDocument();
      expect(within(menu).getByRole('link', { name: 'Mis reservas' })).toHaveAttribute('href', '/my-reservations');
      expect(within(menu).getByRole('button', { name: 'Cerrar sesi\u00f3n' })).toBeInTheDocument();
    });

    it('does not offer the admin panel to a regular customer', async () => {
      const user = userEvent.setup();
      renderBar();
      await user.click(accountButton());
      expect(screen.queryByRole('link', { name: 'Panel de administraci\u00f3n' })).not.toBeInTheDocument();
    });

    it('closes when the avatar is pressed again', async () => {
      const user = userEvent.setup();
      renderBar();
      await user.click(accountButton());
      await user.click(accountButton());
      expect(screen.queryByRole('navigation', { name: 'Cuenta' })).not.toBeInTheDocument();
    });

    it('closes with Escape and returns the focus to the avatar', async () => {
      const user = userEvent.setup();
      renderBar();
      await user.click(accountButton());
      await user.keyboard('{Escape}');

      expect(screen.queryByRole('navigation', { name: 'Cuenta' })).not.toBeInTheDocument();
      expect(accountButton()).toHaveFocus();
    });

    it('closes when clicking outside', async () => {
      const user = userEvent.setup();
      renderBar();
      await user.click(accountButton());
      fireEvent.mouseDown(document.body);
      expect(screen.queryByRole('navigation', { name: 'Cuenta' })).not.toBeInTheDocument();
    });

    it('stays open when clicking inside the menu', async () => {
      const user = userEvent.setup();
      renderBar();
      await user.click(accountButton());
      fireEvent.mouseDown(screen.getByText('Mar\u00eda Castillo'));
      expect(screen.getByRole('navigation', { name: 'Cuenta' })).toBeInTheDocument();
    });

    it('signs out and goes back to the home page', async () => {
      const user = userEvent.setup();
      renderBar('/my-reservations');
      await user.click(accountButton());
      await user.click(screen.getByRole('button', { name: 'Cerrar sesi\u00f3n' }));

      await waitFor(() => expect(mocks.signOut).toHaveBeenCalledTimes(1));
      expect(mocks.navigate).toHaveBeenCalledWith('/');
      expect(screen.queryByRole('navigation', { name: 'Cuenta' })).not.toBeInTheDocument();
    });

    it('repeats the help link inside the menu for small screens', async () => {
      const user = userEvent.setup();
      renderBar();
      await user.click(accountButton());
      const menu = screen.getByRole('navigation', { name: 'Cuenta' });
      expect(within(menu).getByRole('link', { name: '\u00bfNecesitas ayuda?' })).toBeInTheDocument();
    });
  });

  describe('Administrator', () => {
    it('gets the link to the admin panel (there was none before)', async () => {
      signIn({ isAdmin: true, user: { id: 'a1', full_name: 'Carlos Admin' } });
      const user = userEvent.setup();
      renderBar();
      await user.click(accountButton());

      expect(screen.getByText('Administrador')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Panel de administraci\u00f3n' })).toHaveAttribute('href', '/admin');
    });
  });
});