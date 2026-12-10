import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router-dom';
import LoginPage from '../LoginPage';
import { CLUB_NAME } from '@/lib/club';

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  auth: {
    user: null as null | { id: string; role: string },
    isAdmin: false,
    loading: false,
    error: null as string | null,
  },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({ ...mocks.auth, signIn: mocks.signIn, clearError: vi.fn() }),
}));

function Where() {
  const location = useLocation();
  return <div data-testid="where">{location.pathname}</div>;
}

const Tree = () => (
  <Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="*" element={<Where />} />
  </Routes>
);

const renderLogin = (state?: { from: string }) =>
  render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state }]}><Tree /></MemoryRouter>
  );

const submit = () => {
  fireEvent.change(screen.getByLabelText('Correo Electr\u00f3nico'), {
    target: { value: 'a@b.com' },
  });
  fireEvent.change(screen.getByLabelText('Contrase\u00f1a'), { target: { value: 'secret1' } });
  fireEvent.click(screen.getByRole('button', { name: 'Iniciar Sesi\u00f3n' }));
};

describe('LoginPage', () => {
  beforeEach(() => {
    mocks.signIn.mockReset();
    mocks.signIn.mockResolvedValue({ error: null });
    mocks.auth.user = null;
    mocks.auth.isAdmin = false;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('links to the password recovery page', () => {
    renderLogin();
    expect(screen.getByRole('link', { name: /Olvidaste tu contrase\u00f1a/ })).toHaveAttribute(
      'href',
      '/recuperar-contrasena'
    );
  });

  it('shows the club name', () => {
    renderLogin();
    expect(
      screen.getByRole('heading', { level: 1, name: CLUB_NAME })
    ).toBeInTheDocument();
  });

  // The profile arrives after signIn resolves, so each test re-renders with the user
  const loginAs = async (
    user: { id: string; role: string },
    isAdmin: boolean,
    state?: { from: string }
  ) => {
    const view = renderLogin(state);
    submit();
    await waitFor(() => expect(mocks.signIn).toHaveBeenCalledWith('a@b.com', 'secret1'));
    expect(screen.queryByTestId('where')).not.toBeInTheDocument();
    mocks.auth.user = user;
    mocks.auth.isAdmin = isAdmin;
    view.rerender(
      <MemoryRouter initialEntries={[{ pathname: '/login', state }]}><Tree /></MemoryRouter>
    );
    return view;
  };

  it('sends administrators to /admin', async () => {
    await loginAs({ id: '1', role: 'administrator' }, true);
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/admin'));
  });

  it('sends clients to the home page', async () => {
    await loginAs({ id: '1', role: 'client' }, false);
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/));
  });

  it('sends clients back to the page they came from', async () => {
    await loginAs({ id: '1', role: 'client' }, false, { from: '/reservation' });
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/reservation'));
  });

  it('keeps an explicit destination for administrators', async () => {
    await loginAs({ id: '1', role: 'administrator' }, true, { from: '/reservation' });
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/reservation'));
  });

  it('sends administrators to /admin when they came from the home page', async () => {
    await loginAs({ id: '1', role: 'administrator' }, true, { from: '/' });
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/admin'));
  });

  it('falls back to the previous page if the profile never loads', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    renderLogin({ from: '/my-reservations' });
    submit();
    await act(async () => {
      await Promise.resolve();
    });
    expect(screen.queryByTestId('where')).not.toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(3100);
    });
    expect(screen.getByTestId('where')).toHaveTextContent('/my-reservations');
  });

  it('stays on the page and shows the error when signing in fails', async () => {
    mocks.signIn.mockResolvedValue({ error: { message: 'Credenciales inv\u00e1lidas' } });
    renderLogin();
    submit();
    expect(await screen.findByText('Credenciales inv\u00e1lidas')).toBeInTheDocument();
    expect(screen.queryByTestId('where')).not.toBeInTheDocument();
  });
});