import { describe, it, expect, vi, beforeEach } from 'vitest';
import { uploadAvatar, removeAvatar } from '../avatar';

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  getPublicUrl: vi.fn(),
  storageFrom: vi.fn(),
  from: vi.fn(),
  resizeImage: vi.fn(),
  eq: vi.fn(),
  update: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: mocks.storageFrom }, from: mocks.from },
}));
vi.mock('@/lib/imageUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/imageUtils')>()),
  resizeImage: mocks.resizeImage,
}));

const photo = (type = 'image/jpeg') => new File(['x'], 'foto.jpg', { type });

describe('avatar API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.storageFrom.mockReturnValue({
      upload: mocks.upload,
      remove: mocks.remove,
      getPublicUrl: mocks.getPublicUrl,
    });
    mocks.upload.mockResolvedValue({ error: null });
    mocks.remove.mockResolvedValue({ error: null });
    mocks.getPublicUrl.mockReturnValue({ data: { publicUrl: 'https://cdn/avatars/user-1/avatar.jpg' } });
    mocks.resizeImage.mockResolvedValue(new Blob(['s'], { type: 'image/jpeg' }));
    mocks.eq.mockResolvedValue({ error: null });
    mocks.update.mockReturnValue({ eq: mocks.eq });
    mocks.from.mockReturnValue({ update: mocks.update });
  });

  describe('uploadAvatar', () => {
    it('resizes the photo to a 256 px square and uploads it to the user folder', async () => {
      await uploadAvatar('user-1', photo());

      expect(mocks.resizeImage).toHaveBeenCalledWith(expect.any(File), 256, expect.objectContaining({ square: true }));
      expect(mocks.storageFrom).toHaveBeenCalledWith('avatars');
      const [path, , options] = mocks.upload.mock.calls[0];
      expect(path).toBe('user-1/avatar.jpg');
      expect(options).toMatchObject({ upsert: true, contentType: 'image/jpeg' });
    });

    it('saves the public url, with a version so the browser does not show the old photo', async () => {
      const result = await uploadAvatar('user-1', photo());

      expect(result.success).toBe(true);
      expect(result.url).toMatch(/^https:\/\/cdn\/avatars\/user-1\/avatar\.jpg\?v=\d+$/);
      expect(mocks.from).toHaveBeenCalledWith('profiles');
      expect(mocks.update).toHaveBeenCalledWith({ avatar_url: result.url });
      expect(mocks.eq).toHaveBeenCalledWith('id', 'user-1');
    });

    it('rejects files that are not images', async () => {
      const result = await uploadAvatar('user-1', photo('application/pdf'));
      expect(result).toEqual({ success: false, error: 'Usa una imagen JPG, PNG o WebP.' });
      expect(mocks.upload).not.toHaveBeenCalled();
    });

    it('fails without saving the url when the upload fails', async () => {
      mocks.upload.mockResolvedValue({ error: new Error('offline') });
      const result = await uploadAvatar('user-1', photo());
      expect(result.success).toBe(false);
      expect(result.error).toBe('No se pudo guardar la foto. Intenta de nuevo.');
      expect(mocks.update).not.toHaveBeenCalled();
    });

    it('fails when the profile cannot be updated', async () => {
      mocks.eq.mockResolvedValue({ error: new Error('denied') });
      const result = await uploadAvatar('user-1', photo());
      expect(result.success).toBe(false);
    });
  });

  describe('removeAvatar', () => {
    it('deletes the file and clears the url', async () => {
      const result = await removeAvatar('user-1');

      expect(result).toEqual({ success: true, url: null });
      expect(mocks.remove).toHaveBeenCalledWith(['user-1/avatar.jpg']);
      expect(mocks.update).toHaveBeenCalledWith({ avatar_url: null });
    });

    it('fails when the file cannot be deleted', async () => {
      mocks.remove.mockResolvedValue({ error: new Error('denied') });
      const result = await removeAvatar('user-1');
      expect(result.success).toBe(false);
      expect(mocks.update).not.toHaveBeenCalled();
    });
  });
});