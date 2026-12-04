import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  uploadComprobante,
  getComprobantesByReservation,
  getComprobanteUrl,
} from '../comprobantes';

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  createSignedUrl: vi.fn(),
  storageFrom: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  resizeImage: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: mocks.storageFrom }, rpc: mocks.rpc, from: mocks.from },
}));
vi.mock('@/lib/imageUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/imageUtils')>()),
  resizeImage: mocks.resizeImage,
}));

const image = (name = 'yape.png', type = 'image/png') => new File(['x'], name, { type });
const compressed = new Blob(['small'], { type: 'image/jpeg' });

describe('comprobantes API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.storageFrom.mockReturnValue({
      upload: mocks.upload,
      remove: mocks.remove,
      createSignedUrl: mocks.createSignedUrl,
    });
    mocks.upload.mockResolvedValue({ error: null });
    mocks.remove.mockResolvedValue({ error: null });
    mocks.rpc.mockResolvedValue({ data: 'voucher-1', error: null });
    mocks.resizeImage.mockResolvedValue(compressed);
  });

  describe('uploadComprobante', () => {
    it('uploads the compressed image to the private bucket, inside the user folder', async () => {
      const result = await uploadComprobante({
        userId: 'user-1',
        file: image(),
        reservationIds: ['r1', 'r2'],
      });

      expect(result).toEqual({ success: true });
      expect(mocks.storageFrom).toHaveBeenCalledWith('comprobantes');
      const [path, body, options] = mocks.upload.mock.calls[0];
      expect(path).toMatch(/^user-1\/[0-9a-f-]+\.jpg$/);
      expect(body).toBe(compressed);
      expect(options).toMatchObject({ contentType: 'image/jpeg' });
    });

    it('registers the comprobante for every selected reservation', async () => {
      await uploadComprobante({ userId: 'user-1', file: image(), reservationIds: ['r1', 'r2'], note: ' Yape ' });

      const [name, args] = mocks.rpc.mock.calls[0];
      expect(name).toBe('register_payment_voucher');
      expect(args.p_reservation_ids).toEqual(['r1', 'r2']);
      expect(args.p_note).toBe('Yape');
      expect(args.p_file_path).toBe(mocks.upload.mock.calls[0][0]);
    });

    it('removes the file when the registration fails and explains why', async () => {
      mocks.rpc.mockResolvedValue({ data: null, error: { message: 'reservation_not_payable' } });

      const result = await uploadComprobante({ userId: 'user-1', file: image(), reservationIds: ['r1'] });

      expect(result.success).toBe(false);
      expect(result.error).toMatch(/ya no admite pagos/);
      expect(mocks.remove).toHaveBeenCalledWith([mocks.upload.mock.calls[0][0]]);
    });

    it('uses a generic message for unknown database errors', async () => {
      mocks.rpc.mockResolvedValue({ data: null, error: { message: 'something else' } });
      const result = await uploadComprobante({ userId: 'user-1', file: image(), reservationIds: ['r1'] });
      expect(result.error).toBe('No se pudo registrar el comprobante. Intenta de nuevo.');
    });

    it('fails when the storage upload fails, without registering anything', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      mocks.upload.mockResolvedValue({ error: new Error('offline') });

      const result = await uploadComprobante({ userId: 'user-1', file: image(), reservationIds: ['r1'] });

      expect(result.success).toBe(false);
      expect(mocks.rpc).not.toHaveBeenCalled();
    });

    it('rejects files that are not images, before doing anything', async () => {
      const result = await uploadComprobante({
        userId: 'user-1',
        file: image('nota.txt', 'text/plain'),
        reservationIds: ['r1'],
      });
      expect(result).toEqual({ success: false, error: 'Usa una imagen JPG, PNG o WebP.' });
      expect(mocks.upload).not.toHaveBeenCalled();
    });

    it('requires at least one reservation', async () => {
      const result = await uploadComprobante({ userId: 'user-1', file: image(), reservationIds: [] });
      expect(result.success).toBe(false);
      expect(mocks.upload).not.toHaveBeenCalled();
    });

    it('shows the reason when the image cannot be read', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      mocks.resizeImage.mockRejectedValue(new Error('No se pudo leer la imagen. Prueba con otra.'));
      const result = await uploadComprobante({ userId: 'user-1', file: image(), reservationIds: ['r1'] });
      expect(result.error).toBe('No se pudo leer la imagen. Prueba con otra.');
    });
  });

  describe('getComprobantesByReservation', () => {
    const voucher = (id: string, created_at: string, links: string[]) => ({
      id,
      user_id: 'user-1',
      file_path: `user-1/${id}.jpg`,
      note: null,
      created_at,
      payment_voucher_reservations: links.map((reservation_id) => ({ reservation_id })),
    });

    it('returns the comprobantes of each reservation, newest first, with how many reservations they cover', async () => {
      const inFn = vi.fn().mockResolvedValue({
        data: [
          { reservation_id: 'r1', payment_vouchers: voucher('v1', '2026-06-10T10:00:00Z', ['r1', 'r2']) },
          { reservation_id: 'r2', payment_vouchers: voucher('v1', '2026-06-10T10:00:00Z', ['r1', 'r2']) },
          { reservation_id: 'r1', payment_vouchers: voucher('v2', '2026-06-12T10:00:00Z', ['r1']) },
        ],
        error: null,
      });
      mocks.from.mockReturnValue({ select: vi.fn().mockReturnValue({ in: inFn }) });

      const result = await getComprobantesByReservation(['r1', 'r2']);

      expect(mocks.from).toHaveBeenCalledWith('payment_voucher_reservations');
      expect(inFn).toHaveBeenCalledWith('reservation_id', ['r1', 'r2']);
      expect(result.r1.map((c) => [c.id, c.reservation_count])).toEqual([
        ['v2', 1],
        ['v1', 2],
      ]);
      expect(result.r2.map((c) => c.id)).toEqual(['v1']);
      expect(result.r1[0]).not.toHaveProperty('payment_voucher_reservations');
    });

    it('does not query anything without reservations', async () => {
      expect(await getComprobantesByReservation([])).toEqual({});
      expect(mocks.from).not.toHaveBeenCalled();
    });

    it('throws when the query fails', async () => {
      mocks.from.mockReturnValue({
        select: vi.fn().mockReturnValue({ in: vi.fn().mockResolvedValue({ data: null, error: { message: 'denied' } }) }),
      });
      await expect(getComprobantesByReservation(['r1'])).rejects.toThrow('denied');
    });
  });

  describe('getComprobanteUrl', () => {
    it('returns a temporary signed link', async () => {
      mocks.createSignedUrl.mockResolvedValue({ data: { signedUrl: 'https://signed/x' }, error: null });
      expect(await getComprobanteUrl('user-1/a.jpg')).toBe('https://signed/x');
      expect(mocks.createSignedUrl).toHaveBeenCalledWith('user-1/a.jpg', 3600);
    });

    it('returns null when it cannot be signed', async () => {
      mocks.createSignedUrl.mockResolvedValue({ data: null, error: { message: 'not found' } });
      expect(await getComprobanteUrl('user-1/a.jpg')).toBeNull();
    });
  });
});