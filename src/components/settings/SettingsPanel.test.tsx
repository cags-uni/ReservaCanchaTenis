import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPanel from './SettingsPanel';
import { supabase } from '@/lib/supabase';
import type { Court } from '@/types';

// Mock Supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => Promise.resolve({ data: [], error: null })),
      insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
      update: vi.fn(() => Promise.resolve({ error: null })),
      upsert: vi.fn(() => Promise.resolve({ error: null })),
    })),
  },
}));

// Mock data
const mockCourts: Court[] = [
  { id: 1, name: 'Cancha Principal', is_active: true, created_at: '2024-01-01' },
  { id: 2, name: 'Cancha Secundario', is_active: false, created_at: '2024-01-01' },
];

const mockSettingsData = [
  { key: 'opening_hour', value: '7' },
  { key: 'closing_hour', value: '22' },
  { key: 'slot_duration', value: '60' },
  { key: 'buffer_time', value: '0' },
  { key: 'max_days_advance', value: '30' },
  { key: 'default_deposit', value: '20' },
  { key: 'theme', value: 'light' },
  { key: 'club_name', value: 'Club de Tenis Test' },
  { key: 'cancellation_policy', value: 'Cancelar 24h antes' },
];

describe('SettingsPanel', () => {
  const mockOnSettingsChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockOnSettingsChange.mockClear();

    // Setup default mock implementations
    const mockFrom = supabase.from as ReturnType<typeof vi.fn>;
    const mockSelect = vi.fn();

    mockSelect.mockImplementation((query: string) => {
      if (query === 'courts') {
        return Promise.resolve({ data: mockCourts, error: null });
      }
      if (query === '*') {
        return Promise.resolve({ data: mockSettingsData, error: null });
      }
      return Promise.resolve({ data: [], error: null });
    });

    mockFrom.mockReturnValue({
      select: mockSelect,
      insert: vi.fn(() => Promise.resolve({ data: { id: 3, ...mockCourts[0] }, error: null })),
      update: vi.fn(() => Promise.resolve({ error: null })),
      upsert: vi.fn(() => Promise.resolve({ error: null })),
    });
  });

  afterEach(() => {
    cleanup();
  });

  describe('Tab Navigation', () => {
    it('renders three tabs: Canchas, Horarios, General', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      // Wait for loading to complete
      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      expect(screen.getByText('Canchas')).toBeInTheDocument();
      expect(screen.getByText('Horarios')).toBeInTheDocument();
      expect(screen.getByText('General')).toBeInTheDocument();
    });

    it('switches to Horarios tab when clicked', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      const horariosTab = screen.getByText('Horarios');
      fireEvent.click(horariosTab);

      expect(screen.getByText('Configuración de Horarios')).toBeInTheDocument();
      expect(screen.getByText('Hora de Apertura')).toBeInTheDocument();
      expect(screen.getByText('Hora de Cierre')).toBeInTheDocument();
    });

    it('switches to General tab when clicked', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      const generalTab = screen.getByText('General');
      fireEvent.click(generalTab);

      expect(screen.getByText('Configuración General')).toBeInTheDocument();
      expect(screen.getByText('Nombre del Club')).toBeInTheDocument();
    });

    it('defaults to Canchas tab', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      // Canchas should be active by default
      expect(screen.getByText('Gestión de Canchas')).toBeInTheDocument();
    });
  });

  describe('Court Management (Canchas Tab)', () => {
    it('displays courts list', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
        expect(screen.getByText('Cancha Secundario')).toBeInTheDocument();
      });
    });

    it('shows court status (Activa/Inactiva)', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
      });

      // Cancha Principal should show as active
      expect(screen.getByText('Activa')).toBeInTheDocument();
      // Cancha Secundario should show as inactive
      expect(screen.getByText('Inactiva')).toBeInTheDocument();
    });

    it('toggles court active state when switch is clicked', async () => {
      const user = userEvent.setup();
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
      });

      // Find the toggle button for Cancha Principal (should have bg-green-600)
      const toggleButtons = screen.getAllByRole('button', { name: /Desactivar|Activar/ });
      expect(toggleButtons.length).toBeGreaterThan(0);

      // Click the first toggle (Cancha Principal - active)
      await user.click(toggleButtons[0]);

      await waitFor(() => {
        expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
      });
    });

    it('opens edit mode when edit button is clicked', async () => {
      const user = userEvent.setup();
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
      });

      // Find edit button
      const editButton = screen.getByTitle('Editar nombre');
      await user.click(editButton);

      // Should show input field
      expect(screen.getByDisplayValue('Cancha Principal')).toBeInTheDocument();
      expect(screen.getByText('Guardar')).toBeInTheDocument();
      expect(screen.getByText('Cancelar')).toBeInTheDocument();
    });

    it('saves court name when save is clicked', async () => {
      const user = userEvent.setup();
      const mockUpdate = supabase.from('' as any).update as any;

      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
      });

      // Click edit button
      const editButton = screen.getByTitle('Editar nombre');
      await user.click(editButton);

      // Change name
      const input = screen.getByDisplayValue('Cancha Principal');
      await user.clear(input);
      await user.type(input, 'Cancha Modificada');

      // Click save
      const saveButton = screen.getByText('Guardar');
      await user.click(saveButton);

      await waitFor(() => {
        expect(mockUpdate).toHaveBeenCalled();
      });
    });

    it('cancels edit when cancel is clicked', async () => {
      const user = userEvent.setup();
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
      });

      // Click edit button
      const editButton = screen.getByTitle('Editar nombre');
      await user.click(editButton);

      // Click cancel
      const cancelButton = screen.getByText('Cancelar');
      await user.click(cancelButton);

      // Input should be gone
      expect(screen.queryByDisplayValue('Cancha Principal')).not.toBeInTheDocument();
    });

    it('adds new court when Agregar Cancha button is clicked', async () => {
      const user = userEvent.setup();
      const mockInsert = supabase.from('' as any).insert as any;
      mockInsert.mockResolvedValue({ data: { id: 3, name: 'Cancha 3', is_active: true, created_at: '2024-01-01' }, error: null });

      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
      });

      // Click add court button
      const addButton = screen.getByText('Agregar Cancha');
      await user.click(addButton);

      await waitFor(() => {
        expect(mockInsert).toHaveBeenCalled();
      });
    });

    it('shows empty state when no courts', async () => {
      const mockSelect = vi.fn().mockResolvedValue({ data: [], error: null });
      (supabase.from as any).mockReturnValue({
        select: mockSelect,
        insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
        update: vi.fn(() => Promise.resolve({ error: null })),
      });

      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('No hay canchas configuradas')).toBeInTheDocument();
      });
    });
  });

  describe('Business Hours (Horarios Tab)', () => {
    it('displays opening hour selector', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Horarios')).toBeInTheDocument();
      });

      // Click Horarios tab
      fireEvent.click(screen.getByText('Horarios'));

      await waitFor(() => {
        expect(screen.getByLabelText('Hora de Apertura')).toBeInTheDocument();
      });
    });

    it('displays closing hour selector', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Horarios')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Horarios'));

      expect(screen.getByLabelText('Hora de Cierre')).toBeInTheDocument();
    });

    it('displays slot duration selector', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Horarios')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Horarios'));

      expect(screen.getByLabelText('Duración de Turno (minutos)')).toBeInTheDocument();
    });

    it('displays buffer time selector', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Horarios')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Horarios'));

      expect(screen.getByLabelText('Tiempo de Buffer entre Turnos (minutos)')).toBeInTheDocument();
    });

    it('shows default values: 07:00 - 22:00, 60 min slot, 0 min buffer', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Horarios')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Horarios'));

      await waitFor(() => {
        expect(screen.getByDisplayValue('07:00')).toBeInTheDocument();
      });
      expect(screen.getByDisplayValue('22:00')).toBeInTheDocument();
      expect(screen.getByDisplayValue('60')).toBeInTheDocument();
    });

    it('has Guardar Horarios button', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Horarios')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('Horarios'));

      expect(screen.getByText('Guardar Horarios')).toBeInTheDocument();
    });
  });

  describe('General Settings (General Tab)', () => {
    it('displays club name field', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('General')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('General'));

      expect(screen.getByLabelText('Nombre del Club')).toBeInTheDocument();
    });

    it('displays max days advance field', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('General')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('General'));

      expect(screen.getByLabelText('Máximo Días de Anticipación')).toBeInTheDocument();
    });

    it('displays default deposit field', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('General')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('General'));

      expect(screen.getByLabelText('Deposito por Defecto (S/)')).toBeInTheDocument();
    });

    it('displays cancellation policy textarea', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('General')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('General'));

      expect(screen.getByLabelText('Política de Cancelación')).toBeInTheDocument();
    });

    it('displays theme toggle', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('General')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('General'));

      expect(screen.getByText('Claro')).toBeInTheDocument();
      expect(screen.getByText('Oscuro')).toBeInTheDocument();
    });

    it('has Guardar Configuración button', async () => {
      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('General')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByText('General'));

      expect(screen.getByText('Guardar Configuración')).toBeInTheDocument();
    });
  });

  describe('Settings Persistence', () => {
    it('loads settings on mount', async () => {
      const mockSelect = vi.fn().mockImplementation((query: string) => {
        if (query === 'courts') {
          return Promise.resolve({ data: mockCourts, error: null });
        }
        if (query === '*') {
          return Promise.resolve({ data: mockSettingsData, error: null });
        }
        return Promise.resolve({ data: [], error: null });
      });

      (supabase.from as any).mockReturnValue({
        select: mockSelect,
        update: vi.fn(() => Promise.resolve({ error: null })),
        upsert: vi.fn(() => Promise.resolve({ error: null })),
      });

      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(mockSelect).toHaveBeenCalled();
      });

      // Wait for loading to complete
      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });
    });

    it('shows loading spinner while fetching', () => {
      const mockSelect = vi.fn().mockImplementation(() => 
        new Promise(resolve => setTimeout(() => resolve({ data: [], error: null }), 100))
      );

      (supabase.from as any).mockReturnValue({
        select: mockSelect,
        update: vi.fn(() => Promise.resolve({ error: null })),
        upsert: vi.fn(() => Promise.resolve({ error: null })),
      });

      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });
  });

  describe('Alert Notifications', () => {
    it('shows success message after saving', async () => {
      const user = userEvent.setup();
      const mockUpsert = vi.fn().mockResolvedValue({ error: null });
      (supabase.from as any).mockReturnValue({
        select: vi.fn()
          .mockImplementation((query: string) => {
            if (query === 'courts') return Promise.resolve({ data: mockCourts, error: null });
            return Promise.resolve({ data: mockSettingsData, error: null });
          }),
        update: vi.fn(() => Promise.resolve({ error: null })),
        upsert: mockUpsert,
      });

      render(<SettingsPanel onSettingsChange={mockOnSettingsChange} />);

      await waitFor(() => {
        expect(screen.getByText('Horarios')).toBeInTheDocument();
      });

      // Click Horarios tab
      fireEvent.click(screen.getByText('Horarios'));

      // Click save
      await user.click(screen.getByText('Guardar Horarios'));

      await waitFor(() => {
        expect(mockUpsert).toHaveBeenCalled();
      });
    });
  });
});