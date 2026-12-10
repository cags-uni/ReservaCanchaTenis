import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UserManagement from './UserManagement';
import type { ManagedUser } from '@/api/users';

const mocks = vi.hoisted(() => ({
  listUsers: vi.fn(),
  setUserRole: vi.fn(),
  me: { id: 'me' },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({ default: () => ({ user: mocks.me }) }));
vi.mock('@/api/users', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/users')>()),
  listUsers: mocks.listUsers,
  setUserRole: mocks.setUserRole,
}));

const make = (overrides: Partial<ManagedUser> = {}): ManagedUser => ({
  id: 'u1',
  fullName: 'Beto Gómez',
  phone: '+51911222333',
  role: 'administrator',
  email: 'beto@club.com',
  createdAt: '2026-01-10T15:00:00Z',
  lastSignInAt: null,
  ...overrides,
});

const ME = make({ id: 'me', fullName: 'Ana Admin', email: 'ana@club.com', phone: '+51987654321' });
const BETO = make();
const CARLA = make({
  id: 'u3',
  fullName: 'Carla Cliente',
  role: 'client',
  email: 'carla@mail.com',
  phone: null,
  lastSignInAt: '2026-06-01T17:30:00Z',
});

const respond = (users: ManagedUser[], total = users.length) =>
  mocks.listUsers.mockResolvedValue({ users, total });

const renderPage = async () => {
  render(<UserManagement />);
  await screen.findByRole('heading', { name: 'Usuarios' });
};

describe('UserManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    respond([ME, BETO]);
    mocks.setUserRole.mockResolvedValue({ success: true });
  });
  afterEach(() => {
    cleanup();
    delete (window as unknown as { matchMedia?: unknown }).matchMedia;
  });

  describe('Loading', () => {
    it('opens on the administrators and loads only them', async () => {
      await renderPage();
      await screen.findByText('Beto Gómez');

      expect(screen.getByLabelText('Filtrar por rol')).toHaveValue('administrator');
      expect(mocks.listUsers).toHaveBeenCalledTimes(1);
      expect(mocks.listUsers).toHaveBeenCalledWith({ search: '', role: 'administrator', page: 0 });
    });

    it('offers administrators, clients and all', async () => {
      await renderPage();
      const options = within(screen.getByLabelText('Filtrar por rol')).getAllByRole('option');
      expect(options.map((o) => o.textContent)).toEqual(['Administradores', 'Clientes', 'Todos']);
    });

    it('shows name, e-mail, phone, role and last sign-in of each user', async () => {
      respond([ME, CARLA]);
      await renderPage();
      const row = (await screen.findByText('Carla Cliente')).closest('tr') as HTMLElement;
      // Registered on 2026-01-10 (a full timestamp from the database, not a bare date)
      expect(within(row).getByText('10/01/2026')).toBeInTheDocument();
      expect(screen.queryByText(/Invalid Date/)).not.toBeInTheDocument();

      expect(within(row).getByText('carla@mail.com')).toBeInTheDocument();
      expect(within(row).getByText('Cliente')).toBeInTheDocument();
      expect(within(row).getByText(/01\/06\/2026/)).toBeInTheDocument();

      const mine = screen.getByText('Ana Admin').closest('tr') as HTMLElement;
      expect(within(mine).getByText('987 654 321')).toBeInTheDocument();
      expect(within(mine).getByText('Administrador')).toBeInTheDocument();
      expect(within(mine).getByText('Nunca')).toBeInTheDocument();
    });

    it('shows an error when the list cannot be loaded', async () => {
      mocks.listUsers.mockRejectedValue(new Error('No tienes permiso para gestionar usuarios.'));
      await renderPage();
      expect(await screen.findByText('No tienes permiso para gestionar usuarios.')).toBeInTheDocument();
    });

    it('says when there is nobody to show', async () => {
      respond([], 0);
      await renderPage();
      expect(await screen.findByText('No hay administradores')).toBeInTheDocument();
    });
  });

  describe('Filter and search', () => {
    it('loads the clients when the filter changes', async () => {
      respond([CARLA]);
      await renderPage();
      await screen.findByText('Carla Cliente');

      fireEvent.change(screen.getByLabelText('Filtrar por rol'), { target: { value: 'client' } });
      await waitFor(() =>
        expect(mocks.listUsers).toHaveBeenLastCalledWith({ search: '', role: 'client', page: 0 })
      );

      fireEvent.change(screen.getByLabelText('Filtrar por rol'), { target: { value: 'all' } });
      await waitFor(() =>
        expect(mocks.listUsers).toHaveBeenLastCalledWith({ search: '', role: 'all', page: 0 })
      );
    });

    it('searches while typing, with one request after a short pause', async () => {
      const user = userEvent.setup();
      await renderPage();
      await screen.findByText('Beto Gómez');
      mocks.listUsers.mockClear();

      await user.type(screen.getByLabelText('Buscar usuario'), 'carla');
      await waitFor(() =>
        expect(mocks.listUsers).toHaveBeenLastCalledWith({ search: 'carla', role: 'administrator', page: 0 })
      );
      // Not one request per letter
      expect(mocks.listUsers.mock.calls.length).toBeLessThanOrEqual(2);
    });

    it('names the search when nothing matches', async () => {
      const user = userEvent.setup();
      await renderPage();
      await screen.findByText('Beto Gómez');
      respond([], 0);

      await user.type(screen.getByLabelText('Buscar usuario'), 'zzz');
      expect(await screen.findByText(/No hay administradores que coincidan con «zzz»/)).toBeInTheDocument();
    });

    it('goes back to the first page when the filter changes', async () => {
      respond([ME], 45);
      await renderPage();
      await screen.findByText('Ana Admin');
      fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
      await waitFor(() =>
        expect(mocks.listUsers).toHaveBeenLastCalledWith({ search: '', role: 'administrator', page: 1 })
      );

      fireEvent.change(screen.getByLabelText('Filtrar por rol'), { target: { value: 'client' } });
      await waitFor(() =>
        expect(mocks.listUsers).toHaveBeenLastCalledWith({ search: '', role: 'client', page: 0 })
      );
    });
  });

  describe('Pages', () => {
    it('says which users are shown and walks through the pages', async () => {
      respond([ME, BETO], 45);
      await renderPage();
      expect(await screen.findByText('1–20 de 45')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled();

      fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
      expect(await screen.findByText('21–40 de 45')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Anterior' })).toBeEnabled();
    });

    it('does not offer a next page after the last one', async () => {
      respond([ME], 1);
      await renderPage();
      await screen.findByText('Ana Admin');
      expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
    });
  });

  describe('Changing a role', () => {
    it('makes a client an administrator after confirming', async () => {
      const user = userEvent.setup();
      respond([CARLA]);
      await renderPage();
      await screen.findByText('Carla Cliente');

      await user.click(screen.getByRole('button', { name: 'Hacer administrador a Carla Cliente' }));
      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent('Hacer administrador');
      expect(dialog).toHaveTextContent('Carla Cliente');
      expect(dialog).toHaveTextContent('carla@mail.com');
      expect(mocks.setUserRole).not.toHaveBeenCalled();

      respond([]); // she is no longer in the list of clients
      await user.click(within(dialog).getByRole('button', { name: 'Confirmar' }));

      await waitFor(() => expect(mocks.setUserRole).toHaveBeenCalledWith('u3', 'administrator'));
      expect(await screen.findByText(/Carla Cliente ahora es administrador/)).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    });

    it('turns an administrator back into a client after confirming', async () => {
      const user = userEvent.setup();
      await renderPage();
      await screen.findByText('Beto Gómez');

      await user.click(screen.getByRole('button', { name: 'Quitar administrador a Beto Gómez' }));
      const dialog = await screen.findByRole('dialog');
      expect(dialog).toHaveTextContent('Perderá el acceso al panel');

      respond([ME]);
      await user.click(within(dialog).getByRole('button', { name: 'Confirmar' }));

      await waitFor(() => expect(mocks.setUserRole).toHaveBeenCalledWith('u1', 'client'));
      expect(await screen.findByText('Beto Gómez ahora es cliente.')).toBeInTheDocument();
      expect(screen.queryByText('beto@club.com')).not.toBeInTheDocument();
    });

    it('does not change anything when the dialog is cancelled', async () => {
      const user = userEvent.setup();
      await renderPage();
      await screen.findByText('Beto Gómez');

      await user.click(screen.getByRole('button', { name: 'Quitar administrador a Beto Gómez' }));
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancelar' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(mocks.setUserRole).not.toHaveBeenCalled();
    });

    it('does not let an administrator remove their own role', async () => {
      await renderPage();
      await screen.findByText('Ana Admin');

      const own = screen.getByRole('button', { name: 'Quitar administrador a Ana Admin' });
      expect(own).toBeDisabled();
      expect(own).toHaveAttribute('title', 'No puedes quitarte el rol a ti mismo');
      expect(screen.getByText('Tú')).toBeInTheDocument();
      // The others can be changed
      expect(screen.getByRole('button', { name: 'Quitar administrador a Beto Gómez' })).toBeEnabled();
    });

    it('keeps the dialog open and says why when the change is refused', async () => {
      const user = userEvent.setup();
      mocks.setUserRole.mockResolvedValue({
        success: false,
        error: 'No se puede quitar al último administrador: el sistema no puede quedar sin uno.',
      });
      await renderPage();
      await screen.findByText('Beto Gómez');

      await user.click(screen.getByRole('button', { name: 'Quitar administrador a Beto Gómez' }));
      const dialog = await screen.findByRole('dialog');
      await user.click(within(dialog).getByRole('button', { name: 'Confirmar' }));

      expect(await within(dialog).findByText(/último administrador/)).toBeInTheDocument();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(screen.getByText('Beto Gómez', { selector: 'span' })).toBeInTheDocument();
    });

    it('goes back a page when the last user of the page changes role', async () => {
      const user = userEvent.setup();
      respond([CARLA], 21);
      await renderPage();
      await screen.findByText('Carla Cliente');
      fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
      await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1 })));

      await user.click(screen.getByRole('button', { name: 'Hacer administrador a Carla Cliente' }));
      // After the change page 1 is empty but there are still 20 users
      mocks.listUsers.mockResolvedValueOnce({ users: [], total: 20 });
      mocks.listUsers.mockResolvedValue({ users: [CARLA], total: 20 });
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Confirmar' }));

      await waitFor(() => expect(mocks.listUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 0 })));
    });
  });

  describe('On a phone', () => {
    beforeEach(() => {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }),
      });
    });

    it('shows one card per user instead of a table', async () => {
      await renderPage();
      await screen.findByText('Beto Gómez');

      expect(screen.queryByRole('table')).not.toBeInTheDocument();
      const list = screen.getByRole('list', { name: 'Usuarios' });
      expect(within(list).getAllByRole('listitem')).toHaveLength(2);
      expect(screen.getByRole('button', { name: 'Quitar administrador a Beto Gómez' })).toBeInTheDocument();
    });
  });
});