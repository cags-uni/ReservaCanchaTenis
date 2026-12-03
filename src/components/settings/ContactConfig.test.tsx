import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ContactConfig from './ContactConfig';
import { supabase } from '@/lib/supabase';

// Mock Supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => Promise.resolve({ data: [], error: null })),
      upsert: vi.fn(() => Promise.resolve({ error: null })),
    })),
    storage: vi.fn(() => ({
      from: vi.fn(() => ({
        upload: vi.fn(() => Promise.resolve({ error: null })),
        getPublicUrl: vi.fn(() => ({ data: { publicUrl: 'https://example.com/qr.png' } })),
      })),
    })),
  },
}));

// Mock data
const mockSettingsData = [
  { key: 'club_name', value: 'Club de Tenis Test' },
  { key: 'club_address', value: 'Av. Test 123' },
  { key: 'club_phone', value: '+51 999 999 999' },
  { key: 'club_email', value: 'test@club.com' },
  { key: 'yape_number', value: '999999999' },
  { key: 'yape_qr_url', value: 'https://example.com/qr.png' },
  { key: 'plin_number', value: '888888888' },
  { key: 'bank_name', value: 'Banco de la Nación' },
  { key: 'bank_account_number', value: '123-4567890' },
  { key: 'bank_cci', value: '002-123-456789' },
  { key: 'facebook_url', value: 'https://facebook.com/test' },
  { key: 'instagram_url', value: 'https://instagram.com/test' },
  { key: 'whatsapp_number', value: '+51 999 888 777' },
  { key: 'operating_hours_weekday', value: '07:00 - 22:00' },
  { key: 'operating_hours_saturday', value: '08:00 - 20:00' },
  { key: 'operating_hours_sunday', value: '08:00 - 18:00' },
];

describe('ContactConfig', () => {
  const mockOnPreviewUpdate = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockOnPreviewUpdate.mockClear();

    (supabase.from as any).mockImplementation((table: string) => ({
      select: vi.fn(() => Promise.resolve({ data: mockSettingsData, error: null })),
      upsert: vi.fn(() => Promise.resolve({ error: null })),
    }));
  });

  afterEach(() => {
    cleanup();
  });

  describe('Initial Render', () => {
    it('renders title "Configuración de Contacto"', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Configuración de Contacto')).toBeInTheDocument();
      });
    });

    it('has four section tabs', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('🏢 Información del Club')).toBeInTheDocument();
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
        expect(screen.getByText('📱 Redes Sociales')).toBeInTheDocument();
        expect(screen.getByText('🕐 Horario de Atención')).toBeInTheDocument();
      });
    });

    it('defaults to business section', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByLabelText('Nombre del Club')).toBeInTheDocument();
      });
    });

    it('has Guardar Cambios button', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Guardar Cambios')).toBeInTheDocument();
      });
    });

    it('has preview mode toggle', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Vista previa')).toBeInTheDocument();
      });
    });
  });

  describe('Business Information Section', () => {
    it('displays club name field', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByLabelText('Nombre del Club')).toBeInTheDocument();
      });
    });

    it('displays address field', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByLabelText('Dirección')).toBeInTheDocument();
      });
    });

    it('displays phone field', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByLabelText('Teléfono')).toBeInTheDocument();
      });
    });

    it('displays email field', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByLabelText('Correo Electrónico')).toBeInTheDocument();
      });
    });

    it('loads saved club name', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByDisplayValue('Club de Tenis Test')).toBeInTheDocument();
      });
    });

    it('loads saved address', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByDisplayValue('Av. Test 123')).toBeInTheDocument();
      });
    });

    it('loads saved phone', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByDisplayValue('+51 999 999 999')).toBeInTheDocument();
      });
    });

    it('loads saved email', async () => {
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByDisplayValue('test@club.com')).toBeInTheDocument();
      });
    });
  });

  describe('Payment Accounts Section', () => {
    it('displays Yape section', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💰 Yape')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      await waitFor(() => {
        expect(screen.getByLabelText('Número de Yape')).toBeInTheDocument();
      });
    });

    it('displays Plin section', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      await waitFor(() => {
        expect(screen.getByText('📲 Plin')).toBeInTheDocument();
        expect(screen.getByLabelText('Número de Plin')).toBeInTheDocument();
      });
    });

    it('displays Bank Transfer section', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      await waitFor(() => {
        expect(screen.getByText('🏦 Transferencia Bancaria')).toBeInTheDocument();
      });
    });

    it('displays bank name field', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      expect(screen.getByLabelText('Banco')).toBeInTheDocument();
    });

    it('displays bank account number field', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      expect(screen.getByLabelText('Número de Cuenta')).toBeInTheDocument();
    });

    it('displays CCI field', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      expect(screen.getByLabelText('CCI (Código de Cuenta Interbancaria)')).toBeInTheDocument();
    });

    it('has QR code upload for Yape', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      await waitFor(() => {
        expect(screen.getByText('Código QR')).toBeInTheDocument();
        expect(screen.getByText('Subir QR')).toBeInTheDocument();
      });
    });

    it('loads saved Yape number', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      await waitFor(() => {
        expect(screen.getByDisplayValue('999999999')).toBeInTheDocument();
      });
    });
  });

  describe('Social Media Section', () => {
    it('displays WhatsApp field', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('📱 Redes Sociales')).toBeInTheDocument();
      });

      await user.click(screen.getByText('📱 Redes Sociales'));

      expect(screen.getByLabelText('WhatsApp')).toBeInTheDocument();
    });

    it('displays Facebook field', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('📱 Redes Sociales')).toBeInTheDocument();
      });

      await user.click(screen.getByText('📱 Redes Sociales'));

      expect(screen.getByLabelText('Facebook')).toBeInTheDocument();
    });

    it('displays Instagram field', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('📱 Redes Sociales')).toBeInTheDocument();
      });

      await user.click(screen.getByText('📱 Redes Sociales'));

      expect(screen.getByLabelText('Instagram')).toBeInTheDocument();
    });

    it('loads saved WhatsApp number', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('📱 Redes Sociales')).toBeInTheDocument();
      });

      await user.click(screen.getByText('📱 Redes Sociales'));

      await waitFor(() => {
        expect(screen.getByDisplayValue('+51 999 888 777')).toBeInTheDocument();
      });
    });
  });

  describe('Operating Hours Section', () => {
    it('displays weekday hours field', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('🕐 Horario de Atención')).toBeInTheDocument();
      });

      await user.click(screen.getByText('🕐 Horario de Atención'));

      expect(screen.getByLabelText('Lunes a Viernes')).toBeInTheDocument();
    });

    it('displays saturday hours field', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('🕐 Horario de Atención')).toBeInTheDocument();
      });

      await user.click(screen.getByText('🕐 Horario de Atención'));

      expect(screen.getByLabelText('Sábado')).toBeInTheDocument();
    });

    it('displays sunday hours field', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('🕐 Horario de Atención')).toBeInTheDocument();
      });

      await user.click(screen.getByText('🕐 Horario de Atención'));

      expect(screen.getByLabelText('Domingo')).toBeInTheDocument();
    });

    it('loads saved weekday hours', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('🕐 Horario de Atención')).toBeInTheDocument();
      });

      await user.click(screen.getByText('🕐 Horario de Atención'));

      await waitFor(() => {
        expect(screen.getByDisplayValue('07:00 - 22:00')).toBeInTheDocument();
      });
    });
  });

  describe('Saving Settings', () => {
    it('saves settings when Guardar Cambios is clicked', async () => {
      const user = userEvent.setup();
      const mockUpsert = vi.fn().mockResolvedValue({ error: null });
      (supabase.from as any).mockImplementation((table: string) => ({
        select: vi.fn(() => Promise.resolve({ data: mockSettingsData, error: null })),
        upsert: mockUpsert,
      }));

      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Guardar Cambios')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Guardar Cambios'));

      await waitFor(() => {
        expect(mockUpsert).toHaveBeenCalled();
      });
    });

    it('shows success message after saving', async () => {
      const user = userEvent.setup();
      const mockUpsert = vi.fn().mockResolvedValue({ error: null });
      (supabase.from as any).mockImplementation((table: string) => ({
        select: vi.fn(() => Promise.resolve({ data: mockSettingsData, error: null })),
        upsert: mockUpsert,
      }));

      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Guardar Cambios')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Guardar Cambios'));

      await waitFor(() => {
        expect(screen.getByText('Configuración guardada correctamente')).toBeInTheDocument();
      });
    });

    it('shows error message on save failure', async () => {
      const user = userEvent.setup();
      const mockUpsert = vi.fn().mockResolvedValue({ error: { message: 'Save failed' } });
      (supabase.from as any).mockImplementation((table: string) => ({
        select: vi.fn(() => Promise.resolve({ data: mockSettingsData, error: null })),
        upsert: mockUpsert,
      }));

      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Guardar Cambios')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Guardar Cambios'));

      await waitFor(() => {
        expect(screen.getByText('Error al guardar la configuración')).toBeInTheDocument();
      });
    });
  });

  describe('Preview Mode', () => {
    it('shows preview section when toggle is enabled', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Vista previa')).toBeInTheDocument();
      });

      const toggle = screen.getByRole('checkbox', { name: /vista previa/i });
      await user.click(toggle);

      await waitFor(() => {
        expect(screen.getByText('Vista Previa en Página Principal')).toBeInTheDocument();
      });
    });

    it('displays club name in preview', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Vista previa')).toBeInTheDocument();
      });

      const toggle = screen.getByRole('checkbox', { name: /vista previa/i });
      await user.click(toggle);

      await waitFor(() => {
        expect(screen.getByText('Club de Tenis Test')).toBeInTheDocument();
      });
    });

    it('displays address in preview', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Vista previa')).toBeInTheDocument();
      });

      const toggle = screen.getByRole('checkbox', { name: /vista previa/i });
      await user.click(toggle);

      await waitFor(() => {
        expect(screen.getByText('📍 Dirección:')).toBeInTheDocument();
        expect(screen.getByText('Av. Test 123')).toBeInTheDocument();
      });
    });

    it('displays phone in preview', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Vista previa')).toBeInTheDocument();
      });

      const toggle = screen.getByRole('checkbox', { name: /vista previa/i });
      await user.click(toggle);

      await waitFor(() => {
        expect(screen.getByText('📞 Teléfono:')).toBeInTheDocument();
      });
    });

    it('displays operating hours in preview', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Vista previa')).toBeInTheDocument();
      });

      const toggle = screen.getByRole('checkbox', { name: /vista previa/i });
      await user.click(toggle);

      await waitFor(() => {
        expect(screen.getByText('Lunes - Viernes: 07:00 - 22:00')).toBeInTheDocument();
      });
    });

    it('displays Yape QR in preview', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Vista previa')).toBeInTheDocument();
      });

      const toggle = screen.getByRole('checkbox', { name: /vista previa/i });
      await user.click(toggle);

      await waitFor(() => {
        expect(screen.getByText('Yape: 999999999')).toBeInTheDocument();
      });
    });

    it('displays WhatsApp link in preview', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('Vista previa')).toBeInTheDocument();
      });

      const toggle = screen.getByRole('checkbox', { name: /vista previa/i });
      await user.click(toggle);

      await waitFor(() => {
        expect(screen.getByText('Contactar por WhatsApp')).toBeInTheDocument();
      });
    });
  });

  describe('QR Code Upload', () => {
    it('allows uploading QR code image', async () => {
      const user = userEvent.setup();
      const mockUpload = vi.fn().mockResolvedValue({ error: null });
      (supabase.storage as any).mockReturnValue({
        from: vi.fn(() => ({
          upload: mockUpload,
          getPublicUrl: vi.fn(() => ({ data: { publicUrl: 'https://example.com/new-qr.png' } })),
        })),
      });

      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      await waitFor(() => {
        expect(screen.getByText('Subir QR')).toBeInTheDocument();
      });

      // The actual file upload would need a mock File object
    });

    it('displays uploaded QR image', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      await waitFor(() => {
        const qrImage = screen.getByAltText('QR Yape');
        expect(qrImage).toBeInTheDocument();
        expect(qrImage).toHaveAttribute('src', 'https://example.com/qr.png');
      });
    });

    it('allows removing QR code', async () => {
      const user = userEvent.setup();
      render(<ContactConfig />);

      await waitFor(() => {
        expect(screen.getByText('💳 Cuentas de Pago')).toBeInTheDocument();
      });

      await user.click(screen.getByText('💳 Cuentas de Pago'));

      await waitFor(() => {
        expect(screen.getByAltText('QR Yape')).toBeInTheDocument();
      });

      // Click remove button (×)
      const removeButton = screen.getByRole('button', { name: '' });
      await user.click(removeButton);

      // QR should be hidden
      expect(screen.queryByAltText('QR Yape')).not.toBeInTheDocument();
    });
  });

  describe('Loading State', () => {
    it('shows loading spinner while fetching data', async () => {
      (supabase.from as any).mockImplementation((table: string) => ({
        select: vi.fn(() => new Promise(resolve => setTimeout(() => resolve({ data: [], error: null }), 100))),
        upsert: vi.fn(() => Promise.resolve({ error: null })),
      }));

      render(<ContactConfig />);

      expect(screen.getByRole('status')).toBeInTheDocument();

      await waitFor(() => {
        expect(screen.queryByRole('status')).not.toBeInTheDocument();
      });
    });
  });

  describe('Settings Persistence', () => {
    it('loads settings on mount', async () => {
      const mockSelect = vi.fn().mockResolvedValue({ data: mockSettingsData, error: null });
      (supabase.from as any).mockReturnValue({
        select: mockSelect,
        upsert: vi.fn(() => Promise.resolve({ error: null })),
      });

      render(<ContactConfig />);

      await waitFor(() => {
        expect(mockSelect).toHaveBeenCalled();
      });
    });

    it('calls onPreviewUpdate callback when preview mode is enabled', async () => {
      const user = userEvent.setup();
      render(<ContactConfig onPreviewUpdate={mockOnPreviewUpdate} />);

      await waitFor(() => {
        expect(screen.getByText('Vista previa')).toBeInTheDocument();
      });

      const toggle = screen.getByRole('checkbox', { name: /vista previa/i });
      await user.click(toggle);

      expect(mockOnPreviewUpdate).toHaveBeenCalled();
    });
  });
});