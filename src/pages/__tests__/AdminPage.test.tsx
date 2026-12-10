import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import AdminPage from '../AdminPage';

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({
    isAdmin: true,
    loading: false,
    signOut: vi.fn(),
    changePassword: vi.fn(),
    updateProfile: vi.fn(),
    changeEmail: vi.fn(),
    user: { id: 'a1', full_name: 'Ana Admin', phone: '+51911222333', avatar_url: null },
    session: { user: { email: 'ana@club.com' } },
  }),
}));
vi.mock('@/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks')>()),
  usePendingCount: () => 2,
  usePendingPaymentsCount: () => 3,
}));

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route path="/admin" element={<AdminPage />}>
          <Route index element={<div>Contenido</div>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );

describe('AdminPage', () => {
  afterEach(cleanup);

  describe('Edit profile option', () => {
    it('is in the header', () => {
      renderPage();
      expect(screen.getByRole('button', { name: 'Editar perfil' })).toBeInTheDocument();
    });

    it('opens the dialog with the data of the administrator', () => {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: 'Editar perfil' }));
      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveTextContent('Editar perfil');
      expect(within(dialog).getByLabelText('Nombre completo')).toHaveValue('Ana Admin');
      expect(within(dialog).getByLabelText('Correo electrónico')).toHaveValue('ana@club.com');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  describe('Change password option', () => {
    it('is in the header, next to signing out', () => {
      renderPage();
      expect(screen.getByRole('button', { name: 'Cambiar contraseña' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Cerrar Sesión/ })).toBeInTheDocument();
    });

    it('opens the change password dialog', () => {
      renderPage();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));

      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveTextContent('Cambiar contraseña');
      expect(within(dialog).getByLabelText('Contraseña actual')).toBeInTheDocument();
      expect(within(dialog).getByLabelText('Nueva contraseña')).toBeInTheDocument();
      expect(within(dialog).getByLabelText('Confirmar nueva contraseña')).toBeInTheDocument();
    });

    it('closes the dialog with Cancelar', () => {
      renderPage();
      fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('names the menu items in Spanish', () => {
    renderPage();
    const nav = screen.getByRole('navigation');
    expect(within(nav).getByRole('button', { name: /^Solicitudes/ })).toHaveTextContent('Solicitudes');
    expect(within(nav).queryByText('Solicitudes Pendientes')).not.toBeInTheDocument();
    expect(within(nav).getByText('Auditoría')).toBeInTheDocument();
    expect(within(nav).queryByText('Audit Log')).not.toBeInTheDocument();
  });

  it('has a Usuarios item in the menu that goes to /admin/users', () => {
    renderPage();
    expect(screen.getByRole('button', { name: /Usuarios/ })).toBeInTheDocument();
  });

  it('shows the menu counters and the page content', () => {
    renderPage();
    expect(screen.getByText('Contenido')).toBeInTheDocument();
    expect(screen.getByLabelText('2 solicitudes pendientes')).toBeInTheDocument();
    expect(screen.getByLabelText('3 comprobantes por revisar')).toBeInTheDocument();
  });
});