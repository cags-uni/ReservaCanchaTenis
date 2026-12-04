import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AvatarModal from './AvatarModal';

const mocks = vi.hoisted(() => ({
  uploadAvatar: vi.fn(),
  removeAvatar: vi.fn(),
  refreshProfile: vi.fn(),
  user: { id: 'user-1', full_name: 'Mar\u00eda Castillo', avatar_url: null as string | null },
}));

vi.mock('@/lib/supabase', () => ({ supabase: { from: vi.fn(), auth: { getSession: vi.fn() } } }));
vi.mock('@/api/avatar', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/avatar')>()),
  uploadAvatar: mocks.uploadAvatar,
  removeAvatar: mocks.removeAvatar,
}));
vi.mock('@/context/AuthContext', () => ({
  default: () => ({ user: mocks.user, refreshProfile: mocks.refreshProfile }),
}));

const photo = (type = 'image/png') => new File(['x'], 'foto.png', { type });

describe('AvatarModal', () => {
  const onClose = vi.fn();

  const renderModal = () => render(<AvatarModal isOpen onClose={onClose} />);
  const input = () => screen.getByLabelText('Elegir foto', { selector: 'input' });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.user = { id: 'user-1', full_name: 'Mar\u00eda Castillo', avatar_url: null };
    mocks.uploadAvatar.mockResolvedValue({ success: true, url: 'https://cdn/a.jpg' });
    mocks.removeAvatar.mockResolvedValue({ success: true, url: null });
    mocks.refreshProfile.mockResolvedValue(undefined);
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
  });
  afterEach(cleanup);

  it('shows the initials while there is no photo, and cannot save yet', () => {
    renderModal();
    expect(screen.getByText('MC')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Elegir foto' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Guardar foto' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Quitar foto' })).not.toBeInTheDocument();
  });

  it('previews the chosen photo before saving', async () => {
    const user = userEvent.setup();
    const { baseElement } = renderModal();
    await user.upload(input(), photo());

    expect(baseElement.querySelector('img')).toHaveAttribute('src', 'blob:preview');
    expect(screen.getByRole('button', { name: 'Guardar foto' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Elegir otra foto' })).toBeInTheDocument();
  });

  it('uploads the photo, reloads the profile and closes', async () => {
    const user = userEvent.setup();
    renderModal();
    const file = photo();
    await user.upload(input(), file);
    await user.click(screen.getByRole('button', { name: 'Guardar foto' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.uploadAvatar).toHaveBeenCalledWith('user-1', file);
    expect(mocks.refreshProfile).toHaveBeenCalledTimes(1);
  });

  it('shows the error and stays open when the upload fails', async () => {
    mocks.uploadAvatar.mockResolvedValue({ success: false, error: 'No se pudo guardar la foto.' });
    const user = userEvent.setup();
    renderModal();
    await user.upload(input(), photo());
    await user.click(screen.getByRole('button', { name: 'Guardar foto' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar la foto.');
    expect(onClose).not.toHaveBeenCalled();
    expect(mocks.refreshProfile).not.toHaveBeenCalled();
  });

  it('rejects a file that is not an image', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderModal();
    await user.upload(input(), new File(['x'], 'cv.pdf', { type: 'application/pdf' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Usa una imagen JPG, PNG o WebP.');
    expect(screen.getByRole('button', { name: 'Guardar foto' })).toBeDisabled();
  });

  it('offers to remove the current photo', async () => {
    mocks.user = { ...mocks.user, avatar_url: 'https://cdn/a.jpg' };
    const user = userEvent.setup();
    renderModal();

    expect(screen.getByRole('button', { name: 'Elegir otra foto' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Quitar foto' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.removeAvatar).toHaveBeenCalledWith('user-1');
    expect(mocks.refreshProfile).toHaveBeenCalledTimes(1);
  });

  it('does not offer to remove while a new photo is chosen', async () => {
    mocks.user = { ...mocks.user, avatar_url: 'https://cdn/a.jpg' };
    const user = userEvent.setup();
    renderModal();
    await user.upload(input(), photo());
    expect(screen.queryByRole('button', { name: 'Quitar foto' })).not.toBeInTheDocument();
  });
});