import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ContactConfig from './ContactConfig';
import { CLUB_NAME } from '@/lib/club';

// settings -> select('key, value') | upsert(rows, { onConflict: 'key' })
// storage  -> storage.from('public').upload(path, file, opts) / getPublicUrl(path)
const mocks = vi.hoisted(() => {
  const settingsTable = { select: vi.fn(), upsert: vi.fn() };
  const bucket = { upload: vi.fn(), getPublicUrl: vi.fn(), remove: vi.fn() };
  return {
    settingsTable,
    bucket,
    from: vi.fn(() => settingsTable),
    storageFrom: vi.fn(() => bucket),
  };
});

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: mocks.from,
    storage: { from: mocks.storageFrom },
  },
}));

const { settingsTable, bucket } = mocks;

const savedSettings = [
  { key: 'club_name', value: 'Club de Tenis Test' },
  { key: 'club_address', value: 'Av. Test 123' },
  { key: 'club_phone', value: '+51 999 999 999' },
  { key: 'club_email', value: 'test@club.com' },
  { key: 'yape_number', value: '999999999' },
  { key: 'yape_qr_url', value: 'https://example.com/qr.png' },
  { key: 'plin_number', value: '888888888' },
  { key: 'bank_name', value: 'Banco de la Naci\u00f3n' },
  { key: 'bank_account_number', value: '123-4567890' },
  { key: 'bank_cci', value: '002-123-456789' },
  { key: 'facebook_url', value: 'https://facebook.com/test' },
  { key: 'instagram_url', value: 'https://instagram.com/test' },
  { key: 'whatsapp_number', value: '+51 999 888 777' },
  { key: 'operating_hours_weekday', value: '07:00 - 22:00' },
  { key: 'operating_hours_saturday', value: '08:00 - 20:00' },
  { key: 'operating_hours_sunday', value: '08:00 - 18:00' },
];

type SectionName = 'Informaci\u00f3n del Club' | 'Cuentas de Pago' | 'Redes Sociales' | 'Horario de Atenci\u00f3n';

const renderConfig = async (props: React.ComponentProps<typeof ContactConfig> = {}) => {
  const view = render(<ContactConfig {...props} />);
  await screen.findByText('Configuraci\u00f3n de Contacto');
  return view;
};

const openSection = (name: SectionName) => {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(name) }));
};

describe('ContactConfig', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    settingsTable.select.mockResolvedValue({ data: savedSettings, error: null });
    settingsTable.upsert.mockResolvedValue({ error: null });
    bucket.upload.mockResolvedValue({ error: null });
    bucket.remove.mockResolvedValue({ error: null });
    bucket.getPublicUrl.mockReturnValue({ data: { publicUrl: 'https://example.com/new-qr.png' } });
  });

  afterEach(() => {
    cleanup();
  });

  describe('Loading', () => {
    it('shows an accessible spinner while fetching', async () => {
      let resolveSelect: (value: unknown) => void = () => {};
      settingsTable.select.mockReturnValue(new Promise((resolve) => (resolveSelect = resolve)));

      render(<ContactConfig />);
      expect(screen.getByRole('status', { name: /cargando/i })).toBeInTheDocument();

      resolveSelect({ data: savedSettings, error: null });
      await screen.findByText('Configuraci\u00f3n de Contacto');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('reads the key/value pairs from the settings table', async () => {
      await renderConfig();
      expect(mocks.from).toHaveBeenCalledWith('settings');
      expect(settingsTable.select).toHaveBeenCalledWith('key, value');
    });

    it('shows an error when the settings cannot be loaded', async () => {
      settingsTable.select.mockResolvedValue({ data: null, error: new Error('boom') });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      render(<ContactConfig />);
      expect(await screen.findByText('Error al cargar la configuraci\u00f3n')).toBeInTheDocument();
      consoleError.mockRestore();
    });

    it('keeps the default hours for keys that are not stored yet', async () => {
      settingsTable.select.mockResolvedValue({ data: [], error: null });
      await renderConfig();
      openSection('Horario de Atenci\u00f3n');

      expect(screen.getByLabelText('Lunes a Viernes')).toHaveValue('07:00 - 22:00');
      expect(screen.getByLabelText('S\u00e1bado')).toHaveValue('08:00 - 20:00');
      expect(screen.getByLabelText('Domingo')).toHaveValue('08:00 - 18:00');
    });

    it('reports the loaded settings through onPreviewUpdate', async () => {
      const onPreviewUpdate = vi.fn();
      await renderConfig({ onPreviewUpdate });
      expect(onPreviewUpdate).toHaveBeenCalledWith(
        expect.objectContaining({ club_name: CLUB_NAME, yape_number: '999999999' })
      );
    });
  });

  describe('Initial Render', () => {
    it('has the four sections and starts on the club information', async () => {
      await renderConfig();
      for (const name of ['Informaci\u00f3n del Club', 'Cuentas de Pago', 'Redes Sociales', 'Horario de Atenci\u00f3n']) {
        expect(screen.getByRole('button', { name: new RegExp(name) })).toBeInTheDocument();
      }
      expect(screen.getByLabelText('Nombre del Club')).toBeInTheDocument();
    });

    it('has the save button and the preview toggle', async () => {
      await renderConfig();
      expect(screen.getByRole('button', { name: 'Guardar Cambios' })).toBeInTheDocument();
      expect(screen.getByLabelText('Vista previa')).not.toBeChecked();
    });
  });

  describe('Business Information Section', () => {
    it('shows the saved values in labelled fields', async () => {
      await renderConfig();
      // The club name comes from the environment, not from the stored 'club_name'
      expect(screen.getByLabelText('Nombre del Club')).toHaveValue(CLUB_NAME);
      expect(screen.getByLabelText('Direcci\u00f3n')).toHaveValue('Av. Test 123');
      expect(screen.getByLabelText('Tel\u00e9fono')).toHaveValue('+51 999 999 999');
      expect(screen.getByLabelText('Correo Electr\u00f3nico')).toHaveValue('test@club.com');
    });

    it('lets the admin edit a field', async () => {
      const user = userEvent.setup();
      await renderConfig();
      const address = screen.getByLabelText('Direcci\u00f3n');
      await user.clear(address);
      await user.type(address, 'Av. Nueva 456');
      expect(address).toHaveValue('Av. Nueva 456');
    });

    it('shows the club name as information only', async () => {
      const user = userEvent.setup();
      await renderConfig();
      const name = screen.getByLabelText('Nombre del Club');
      expect(name).toHaveAttribute('readonly');
      expect(screen.getByText(/Solo informativo/)).toHaveTextContent('VITE_CLUB_NAME');
      await user.type(name, 'Otro');
      expect(name).toHaveValue(CLUB_NAME);
    });
  });

  describe('Payment Accounts Section', () => {
    beforeEach(async () => {
      await renderConfig();
      openSection('Cuentas de Pago');
    });

    it('shows the Yape, Plin and bank transfer groups', () => {
      expect(screen.getByRole('heading', { name: /Yape/ })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Plin/ })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /Transferencia Bancaria/ })).toBeInTheDocument();
    });

    it('shows the saved account data', () => {
      expect(screen.getByLabelText('N\u00famero de Yape')).toHaveValue('999999999');
      expect(screen.getByLabelText('N\u00famero de Plin')).toHaveValue('888888888');
      expect(screen.getByLabelText('Banco')).toHaveValue('Banco de la Naci\u00f3n');
      expect(screen.getByLabelText('N\u00famero de Cuenta')).toHaveValue('123-4567890');
      expect(screen.getByLabelText(/CCI/)).toHaveValue('002-123-456789');
    });

    it('shows the saved Yape QR and a way to upload another', () => {
      expect(screen.getByAltText('QR Yape')).toHaveAttribute('src', 'https://example.com/qr.png');
      expect(screen.getByLabelText('Subir QR')).toHaveAttribute('type', 'file');
    });

    it('removes the QR image', () => {
      fireEvent.click(screen.getByRole('button', { name: 'Quitar QR' }));
      expect(screen.queryByAltText('QR Yape')).not.toBeInTheDocument();
    });
  });

  describe('Social Media Section', () => {
    it('shows the saved links and number', async () => {
      await renderConfig();
      openSection('Redes Sociales');

      expect(screen.getByLabelText('WhatsApp')).toHaveValue('+51 999 888 777');
      expect(screen.getByLabelText('Facebook')).toHaveValue('https://facebook.com/test');
      expect(screen.getByLabelText('Instagram')).toHaveValue('https://instagram.com/test');
    });
  });

  describe('Operating Hours Section', () => {
    it('shows the saved hours', async () => {
      await renderConfig();
      openSection('Horario de Atenci\u00f3n');

      expect(screen.getByLabelText('Lunes a Viernes')).toHaveValue('07:00 - 22:00');
      expect(screen.getByLabelText('S\u00e1bado')).toHaveValue('08:00 - 20:00');
      expect(screen.getByLabelText('Domingo')).toHaveValue('08:00 - 18:00');
    });
  });

  describe('Saving Settings', () => {
    it('upserts every key, resolving conflicts on the unique key', async () => {
      await renderConfig();
      fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

      await waitFor(() => expect(settingsTable.upsert).toHaveBeenCalledTimes(1));
      const [rows, options] = settingsTable.upsert.mock.calls[0];

      // Without onConflict a second save would fail with a duplicate key error
      expect(options).toEqual({ onConflict: 'key' });
      // Every key but club_name, which comes from the environment
      expect(rows).toHaveLength(15);
      expect(rows.map((r: { key: string }) => r.key)).not.toContain('club_name');
      expect(rows).toEqual(
        expect.arrayContaining([
          { key: 'club_address', value: 'Av. Test 123' },
          { key: 'yape_number', value: '999999999' },
          { key: 'whatsapp_number', value: '+51 999 888 777' },
        ])
      );
    });

    it('saves what the admin edited', async () => {
      const user = userEvent.setup();
      await renderConfig();
      const address = screen.getByLabelText('Direcci\u00f3n');
      await user.clear(address);
      await user.type(address, 'Av. Nueva 456');
      fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
      await waitFor(() => expect(settingsTable.upsert).toHaveBeenCalled());
      expect(settingsTable.upsert.mock.calls[0][0]).toEqual(
        expect.arrayContaining([{ key: 'club_address', value: 'Av. Nueva 456' }])
      );
    });

    it('stores empty fields as null', async () => {
      settingsTable.select.mockResolvedValue({ data: [], error: null });
      await renderConfig();
      fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

      await waitFor(() => expect(settingsTable.upsert).toHaveBeenCalled());
      expect(settingsTable.upsert.mock.calls[0][0]).toEqual(
        expect.arrayContaining([{ key: 'club_address', value: null }])
      );
    });

    it('shows a success message after saving', async () => {
      await renderConfig();
      fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
      expect(await screen.findByText('Configuraci\u00f3n guardada correctamente')).toBeInTheDocument();
    });

    it('shows an error message when saving fails', async () => {
      settingsTable.upsert.mockResolvedValue({ error: { message: 'Save failed' } });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      await renderConfig();

      fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

      expect(await screen.findByText('Error al guardar la configuraci\u00f3n')).toBeInTheDocument();
      consoleError.mockRestore();
    });
  });

  describe('Preview Mode', () => {
    const enablePreview = async () => {
      await renderConfig();
      fireEvent.click(screen.getByLabelText('Vista previa'));
      return screen.findByText('Vista Previa en P\u00e1gina Principal');
    };

    it('is hidden until the toggle is enabled', async () => {
      await renderConfig();
      expect(screen.queryByText('Vista Previa en P\u00e1gina Principal')).not.toBeInTheDocument();

      fireEvent.click(screen.getByLabelText('Vista previa'));
      expect(await screen.findByText('Vista Previa en P\u00e1gina Principal')).toBeInTheDocument();
    });

    it('shows the club data', async () => {
      await enablePreview();
      expect(screen.getByRole('heading', { name: CLUB_NAME })).toBeInTheDocument();
      expect(screen.getByText('Av. Test 123')).toBeInTheDocument();
      expect(screen.getByText('+51 999 999 999')).toBeInTheDocument();
      expect(screen.getByText('test@club.com')).toBeInTheDocument();
    });

    it('shows the operating hours', async () => {
      await enablePreview();
      expect(screen.getByText('Lunes - Viernes: 07:00 - 22:00')).toBeInTheDocument();
      expect(screen.getByText('S\u00e1bado: 08:00 - 20:00')).toBeInTheDocument();
      expect(screen.getByText('Domingo: 08:00 - 18:00')).toBeInTheDocument();
    });

    it('shows the Yape number and QR', async () => {
      await enablePreview();
      expect(screen.getByText('Yape: 999999999')).toBeInTheDocument();
      expect(screen.getByAltText('QR Yape')).toHaveAttribute('src', 'https://example.com/qr.png');
    });

    it('links to WhatsApp with the country code', async () => {
      await enablePreview();
      const link = screen.getByRole('link', { name: /Contactar por WhatsApp/ });
      expect(link).toHaveAttribute('href', 'https://wa.me/51999888777');
      expect(link).toHaveAttribute('target', '_blank');
      expect(link.getAttribute('rel')).toContain('noopener');
    });

    it('updates while the admin types', async () => {
      const user = userEvent.setup();
      const onPreviewUpdate = vi.fn();
      await renderConfig({ onPreviewUpdate });
      fireEvent.click(screen.getByLabelText('Vista previa'));

      const address = screen.getByLabelText('Direcci\u00f3n');
      await user.clear(address);
      await user.type(address, 'X');
      expect(screen.getByText('X')).toBeInTheDocument();
      expect(onPreviewUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ club_address: 'X' }));
    });
  });

  describe('Old QR files', () => {
    const BASE = 'https://abc.supabase.co/storage/v1/object/public/public';
    const OLD = `${BASE}/payment-qrcodes/yape_qr_url_1.png`;
    const withSavedQr = (url: string) =>
      settingsTable.select.mockResolvedValue({
        data: savedSettings.map((s) => (s.key === 'yape_qr_url' ? { ...s, value: url } : s)),
        error: null,
      });
    const save = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    const upload = async (user: ReturnType<typeof userEvent.setup>, name = 'qr.png') => {
      openSection('Cuentas de Pago');
      await user.upload(screen.getByLabelText('Subir QR'), new File(['png'], name, { type: 'image/png' }));
      await screen.findByText('Imagen subida correctamente');
    };

    it('deletes the QR it replaced once the new one is saved', async () => {
      const user = userEvent.setup();
      withSavedQr(OLD);
      bucket.getPublicUrl.mockReturnValue({ data: { publicUrl: `${BASE}/payment-qrcodes/yape_qr_url_2.png` } });
      await renderConfig();
      await upload(user);
      expect(bucket.remove).not.toHaveBeenCalled(); // nothing is deleted before saving

      save();
      await screen.findByText('Configuraci\u00f3n guardada correctamente');
      expect(bucket.remove).toHaveBeenCalledTimes(1);
      expect(bucket.remove).toHaveBeenCalledWith(['payment-qrcodes/yape_qr_url_1.png']);
      expect(settingsTable.upsert.mock.calls[0][0]).toEqual(
        expect.arrayContaining([{ key: 'yape_qr_url', value: `${BASE}/payment-qrcodes/yape_qr_url_2.png` }])
      );
    });

    it('also deletes the files uploaded and given up before saving', async () => {
      const user = userEvent.setup();
      withSavedQr(OLD);
      bucket.getPublicUrl
        .mockReturnValueOnce({ data: { publicUrl: `${BASE}/payment-qrcodes/yape_qr_url_2.png` } })
        .mockReturnValueOnce({ data: { publicUrl: `${BASE}/payment-qrcodes/yape_qr_url_3.png` } });
      await renderConfig();
      await upload(user, 'uno.png');
      await user.upload(screen.getByLabelText('Subir QR'), new File(['png'], 'dos.png', { type: 'image/png' }));
      await waitFor(() => expect(screen.getByAltText('QR Yape')).toHaveAttribute('src', expect.stringContaining('_3.png')));

      save();
      await screen.findByText('Configuraci\u00f3n guardada correctamente');
      const removed = bucket.remove.mock.calls[0][0] as string[];
      expect(removed.sort()).toEqual(['payment-qrcodes/yape_qr_url_1.png', 'payment-qrcodes/yape_qr_url_2.png']);
    });

    it('deletes the QR that was taken off once the change is saved', async () => {
      withSavedQr(OLD);
      await renderConfig();
      openSection('Cuentas de Pago');
      fireEvent.click(screen.getByRole('button', { name: 'Quitar QR' }));
      expect(bucket.remove).not.toHaveBeenCalled();

      save();
      await screen.findByText('Configuraci\u00f3n guardada correctamente');
      expect(bucket.remove).toHaveBeenCalledWith(['payment-qrcodes/yape_qr_url_1.png']);
      expect(settingsTable.upsert.mock.calls[0][0]).toEqual(
        expect.arrayContaining([{ key: 'yape_qr_url', value: null }])
      );
    });

    it('keeps the file when the QR does not change', async () => {
      withSavedQr(OLD);
      await renderConfig();
      save();
      await screen.findByText('Configuraci\u00f3n guardada correctamente');
      expect(bucket.remove).not.toHaveBeenCalled();
    });

    it('does not touch an address that was not uploaded from here', async () => {
      // The default saved QR is https://example.com/qr.png, outside the bucket
      const user = userEvent.setup();
      await renderConfig();
      await upload(user);
      save();
      await screen.findByText('Configuraci\u00f3n guardada correctamente');
      expect(bucket.remove).not.toHaveBeenCalled();
    });

    it('does not touch files outside its folder', async () => {
      withSavedQr(`${BASE}/avatars-copy/other.png`);
      await renderConfig();
      openSection('Cuentas de Pago');
      fireEvent.click(screen.getByRole('button', { name: 'Quitar QR' }));
      save();
      await screen.findByText('Configuraci\u00f3n guardada correctamente');
      expect(bucket.remove).not.toHaveBeenCalled();
    });

    it('deletes nothing when saving fails', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      withSavedQr(OLD);
      settingsTable.upsert.mockResolvedValue({ error: new Error('boom') });
      await renderConfig();
      openSection('Cuentas de Pago');
      fireEvent.click(screen.getByRole('button', { name: 'Quitar QR' }));
      save();
      expect(await screen.findByText('Error al guardar la configuraci\u00f3n')).toBeInTheDocument();
      expect(bucket.remove).not.toHaveBeenCalled();
      consoleError.mockRestore();
    });

    it('still saves when the old file cannot be deleted', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
      withSavedQr(OLD);
      bucket.remove.mockResolvedValue({ error: { message: 'denied' } });
      await renderConfig();
      openSection('Cuentas de Pago');
      fireEvent.click(screen.getByRole('button', { name: 'Quitar QR' }));
      save();
      expect(await screen.findByText('Configuraci\u00f3n guardada correctamente')).toBeInTheDocument();
      expect(warn).toHaveBeenCalled();
      warn.mockRestore();
    });
  });

  describe('QR Code Upload', () => {
    const uploadFile = async (file: File) => {
      const user = userEvent.setup();
      await renderConfig();
      openSection('Cuentas de Pago');
      await user.upload(screen.getByLabelText('Subir QR'), file);
    };

    it('uploads the image to the public bucket and shows the new QR', async () => {
      await uploadFile(new File(['png'], 'qr.png', { type: 'image/png' }));

      await waitFor(() => expect(bucket.upload).toHaveBeenCalledTimes(1));
      expect(mocks.storageFrom).toHaveBeenCalledWith('public');
      const [path, file, options] = bucket.upload.mock.calls[0];
      expect(path).toMatch(/^payment-qrcodes\/yape_qr_url_\d+\.png$/);
      expect(file.name).toBe('qr.png');
      expect(options).toEqual({ upsert: true });

      expect(await screen.findByText('Imagen subida correctamente')).toBeInTheDocument();
      expect(screen.getByAltText('QR Yape')).toHaveAttribute('src', 'https://example.com/new-qr.png');
    });

    it('refuses a file that is not JPG, PNG or WEBP, without uploading it', async () => {
      const user = userEvent.setup({ applyAccept: false });
      await renderConfig();
      openSection('Cuentas de Pago');
      await user.upload(screen.getByLabelText('Subir QR'), new File(['gif'], 'qr.gif', { type: 'image/gif' }));
      expect(await screen.findByText('La imagen debe ser JPG, PNG o WEBP.')).toBeInTheDocument();
      expect(bucket.upload).not.toHaveBeenCalled();
    });

    it('refuses a file over 2 MB and says so, without uploading it', async () => {
      const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'qr.png', { type: 'image/png' });
      await uploadFile(big);
      expect(await screen.findByText('La imagen pesa m\u00e1s de 2 MB. Elige una m\u00e1s liviana.')).toBeInTheDocument();
      expect(bucket.upload).not.toHaveBeenCalled();
    });

    it('accepts a file of exactly 2 MB', async () => {
      const exact = new File([new Uint8Array(2 * 1024 * 1024)], 'qr.webp', { type: 'image/webp' });
      await uploadFile(exact);
      await waitFor(() => expect(bucket.upload).toHaveBeenCalledTimes(1));
    });

    it('offers only the formats the bucket accepts', async () => {
      await renderConfig();
      openSection('Cuentas de Pago');
      expect(screen.getByLabelText('Subir QR')).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp');
    });

    it('shows an error when the upload fails', async () => {
      bucket.upload.mockResolvedValue({ error: { message: 'denied' } });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      await uploadFile(new File(['png'], 'qr.png', { type: 'image/png' }));

      expect(await screen.findByText('Error al subir la imagen')).toBeInTheDocument();
      expect(screen.getByAltText('QR Yape')).toHaveAttribute('src', 'https://example.com/qr.png');
      consoleError.mockRestore();
    });
  });
});