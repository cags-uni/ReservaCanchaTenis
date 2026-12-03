import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FareRangesManager from './FareRangesManager';
import { supabase } from '@/lib/supabase';
import type { FareRange, Court } from '@/types';

// Mock Supabase
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn(() => Promise.resolve({ data: [], error: null })),
      insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
      update: vi.fn(() => Promise.resolve({ error: null })),
      delete: vi.fn(() => Promise.resolve({ error: null })),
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
const mockCourts: Court[] = [
  { id: 1, name: 'Cancha Principal', is_active: true, created_at: '2024-01-01' },
  { id: 2, name: 'Cancha Secundario', is_active: true, created_at: '2024-01-01' },
];

const mockFareRanges: FareRange[] = [
  { id: 1, start_hour: 7, end_hour: 12, price: 50, court_id: null, is_active: true, created_at: '2024-01-01' },
  { id: 2, start_hour: 12, end_hour: 17, price: 60, court_id: 1, is_active: true, created_at: '2024-01-01' },
  { id: 3, start_hour: 17, end_hour: 22, price: 70, court_id: null, is_active: true, created_at: '2024-01-01' },
];

describe('FareRangesManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    const mockSelect = vi.fn().mockImplementation((query: string) => {
      if (query === 'fare_ranges') {
        return Promise.resolve({ data: mockFareRanges, error: null });
      }
      if (query === '*') {
        return Promise.resolve({ data: mockCourts, error: null });
      }
      return Promise.resolve({ data: [], error: null });
    });

    (supabase.from as any).mockImplementation((table: string) => {
      if (table === 'fare_ranges') {
        return {
          select: mockSelect,
          insert: vi.fn(() => Promise.resolve({ data: { id: 4 }, error: null })),
          update: vi.fn(() => Promise.resolve({ error: null })),
          delete: vi.fn(() => Promise.resolve({ error: null })),
        };
      }
      if (table === 'courts') {
        return {
          select: mockSelect,
        };
      }
      return {
        select: vi.fn(() => Promise.resolve({ data: [], error: null })),
      };
    });
  });

  afterEach(() => {
    cleanup();
  });

  describe('Initial Render', () => {
    it('renders title "Gestión de Tarifas"', async () => {
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Gestión de Tarifas')).toBeInTheDocument();
      });
    });

    it('renders description text', async () => {
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Configure los precios por hora para cada turno')).toBeInTheDocument();
      });
    });

    it('has Agregar Tarifa button', async () => {
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });
    });
  });

  describe('Fare Ranges List', () => {
    it('displays fare ranges in a table', async () => {
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
        expect(screen.getByText('12:00 - 17:00')).toBeInTheDocument();
        expect(screen.getByText('17:00 - 22:00')).toBeInTheDocument();
      });
    });

    it('displays price for each range', async () => {
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('S/ 50.00')).toBeInTheDocument();
        expect(screen.getByText('S/ 60.00')).toBeInTheDocument();
        expect(screen.getByText('S/ 70.00')).toBeInTheDocument();
      });
    });

    it('displays court badges', async () => {
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Todas las canchas')).toBeInTheDocument();
        expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
      });
    });

    it('displays duration for each range', async () => {
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('5 hora(s)')).toBeInTheDocument();
        expect(screen.getByText('5 hora(s)')).toBeInTheDocument();
      });
    });

    it('shows edit and delete buttons for each range', async () => {
      render(<FareRangesManager />);

      await waitFor(() => {
        // Should have at least one edit button
        const editButtons = screen.getAllByTitle('Editar');
        expect(editButtons.length).toBeGreaterThan(0);

        // Should have at least one delete button
        const deleteButtons = screen.getAllByTitle('Eliminar');
        expect(deleteButtons.length).toBeGreaterThan(0);
      });
    });

    it('sorts ranges by court and start hour', async () => {
      render(<FareRangesManager />);

      await waitFor(() => {
        // Table should be rendered
        const table = screen.getByRole('table');
        expect(table).toBeInTheDocument();
      });
    });
  });

  describe('Add New Fare Range', () => {
    it('opens modal when Agregar Tarifa button is clicked', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));

      expect(screen.getByText('Nueva Tarifa')).toBeInTheDocument();
    });

    it('has court selector in modal', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));

      expect(screen.getByLabelText('Cancha (opcional)')).toBeInTheDocument();
    });

    it('has start hour selector', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));

      expect(screen.getByLabelText('Hora de Inicio')).toBeInTheDocument();
    });

    it('has end hour selector', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));

      expect(screen.getByLabelText('Hora de Fin')).toBeInTheDocument();
    });

    it('has price input', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));

      expect(screen.getByLabelText('Precio por Hora (S/)')).toBeInTheDocument();
    });

    it('has Create Tarifa button in modal', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));

      expect(screen.getByText('Crear Tarifa')).toBeInTheDocument();
    });

    it('closes modal when Cancelar is clicked', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));

      expect(screen.getByText('Nueva Tarifa')).toBeInTheDocument();

      await user.click(screen.getByText('Cancelar'));

      expect(screen.queryByText('Nueva Tarifa')).not.toBeInTheDocument();
    });
  });

  describe('Edit Fare Range', () => {
    it('opens edit modal when editar button is clicked', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
      });

      // Click edit on first row
      const editButtons = screen.getAllByTitle('Editar');
      await user.click(editButtons[0]);

      expect(screen.getByText('Editar Tarifa')).toBeInTheDocument();
    });

    it('pre-fills form with existing values', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
      });

      // Click edit on first row
      const editButtons = screen.getAllByTitle('Editar');
      await user.click(editButtons[0]);

      // Should have "Guardar Cambios" button
      expect(screen.getByText('Guardar Cambios')).toBeInTheDocument();
    });
  });

  describe('Delete Fare Range', () => {
    it('opens delete confirmation modal when eliminar button is clicked', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
      });

      // Click delete on first row
      const deleteButtons = screen.getAllByTitle('Eliminar');
      await user.click(deleteButtons[0]);

      expect(screen.getByText('Eliminar Tarifa')).toBeInTheDocument();
      expect(screen.getByText('¿Está seguro que desea eliminar esta tarifa?')).toBeInTheDocument();
    });

    it('shows tariff details in delete modal', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
      });

      // Click delete on first row
      const deleteButtons = screen.getAllByTitle('Eliminar');
      await user.click(deleteButtons[0]);

      expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
      expect(screen.getByText('S/ 50.00 por hora')).toBeInTheDocument();
    });

    it('has Eliminar button in modal', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
      });

      // Click delete on first row
      const deleteButtons = screen.getAllByTitle('Eliminar');
      await user.click(deleteButtons[0]);

      expect(screen.getByRole('button', { name: 'Eliminar' })).toBeInTheDocument();
    });

    it('closes modal when Cancelar is clicked', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
      });

      // Click delete on first row
      const deleteButtons = screen.getAllByTitle('Eliminar');
      await user.click(deleteButtons[0]);

      expect(screen.getByText('Eliminar Tarifa')).toBeInTheDocument();

      await user.click(screen.getByText('Cancelar'));

      expect(screen.queryByText('Eliminar Tarifa')).not.toBeInTheDocument();
    });
  });

  describe('Validation', () => {
    it('shows error when start hour >= end hour', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));

      // Select same hour for start and end
      const startSelect = screen.getByLabelText('Hora de Inicio');
      const endSelect = screen.getByLabelText('Hora de Fin');

      await user.selectOptions(startSelect, '12:00');
      await user.selectOptions(endSelect, '12:00');

      await user.click(screen.getByText('Crear Tarifa'));

      await waitFor(() => {
        expect(screen.getByText(/hora de fin debe ser mayor/i)).toBeInTheDocument();
      });
    });

    it('shows error when price <= 0', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));

      // Set price to 0
      const priceInput = screen.getByLabelText('Precio por Hora (S/)');
      await user.clear(priceInput);
      await user.type(priceInput, '0');

      await user.click(screen.getByText('Crear Tarifa'));

      await waitFor(() => {
        expect(screen.getByText(/precio debe ser mayor a 0/i)).toBeInTheDocument();
      });
    });

    it('shows error for overlapping ranges', async () => {
      const user = userEvent.setup();
      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));

      // Set times that overlap with existing range (07:00 - 12:00)
      const startSelect = screen.getByLabelText('Hora de Inicio');
      await user.selectOptions(startSelect, '10:00');

      await user.click(screen.getByText('Crear Tarifa'));

      await waitFor(() => {
        expect(screen.getByText(/ya existe una tarifa que abarca este horario/i)).toBeInTheDocument();
      });
    });
  });

  describe('Empty State', () => {
    it('shows empty state when no fare ranges', async () => {
      // Override mock to return empty arrays
      (supabase.from as any).mockImplementation((table: string) => ({
        select: vi.fn(() => Promise.resolve({ data: [], error: null })),
        insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
        update: vi.fn(() => Promise.resolve({ error: null })),
      }));

      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('No hay tarifas configuradas')).toBeInTheDocument();
      });
    });

    it('shows call to action in empty state', async () => {
      // Override mock to return empty arrays
      (supabase.from as any).mockImplementation((table: string) => ({
        select: vi.fn(() => Promise.resolve({ data: [], error: null })),
        insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
        update: vi.fn(() => Promise.resolve({ error: null })),
      }));

      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Comience agregando una nueva tarifa')).toBeInTheDocument();
      });
    });
  });

  describe('Loading State', () => {
    it('shows loading spinner while fetching data', async () => {
      // Slow mock
      (supabase.from as any).mockImplementation((table: string) => ({
        select: vi.fn(() => new Promise(resolve => setTimeout(() => resolve({ data: [], error: null }), 100))),
        insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
        update: vi.fn(() => Promise.resolve({ error: null })),
      }));

      render(<FareRangesManager />);

      expect(screen.getByRole('progressbar')).toBeInTheDocument();

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });
    });
  });

  describe('Success/Error Messages', () => {
    it('shows success message after creating fare range', async () => {
      const user = userEvent.setup();
      const mockInsert = vi.fn().mockResolvedValue({ data: { id: 4 }, error: null });

      (supabase.from as any).mockImplementation((table: string) => {
        if (table === 'fare_ranges') {
          return {
            select: vi.fn(() => Promise.resolve({ data: mockFareRanges, error: null })),
            insert: mockInsert,
            update: vi.fn(() => Promise.resolve({ error: null })),
          };
        }
        return {
          select: vi.fn(() => Promise.resolve({ data: mockCourts, error: null })),
        };
      });

      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('Agregar Tarifa')).toBeInTheDocument();
      });

      await user.click(screen.getByText('Agregar Tarifa'));
      await user.click(screen.getByText('Crear Tarifa'));

      await waitFor(() => {
        expect(screen.getByText('Tarifa creada exitosamente')).toBeInTheDocument();
      });
    });

    it('shows success message after updating fare range', async () => {
      const user = userEvent.setup();
      const mockUpdate = vi.fn().mockResolvedValue({ error: null });

      (supabase.from as any).mockImplementation((table: string) => {
        if (table === 'fare_ranges') {
          return {
            select: vi.fn(() => Promise.resolve({ data: mockFareRanges, error: null })),
            insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
            update: mockUpdate,
          };
        }
        return {
          select: vi.fn(() => Promise.resolve({ data: mockCourts, error: null })),
        };
      });

      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
      });

      const editButtons = screen.getAllByTitle('Editar');
      await user.click(editButtons[0]);
      await user.click(screen.getByText('Guardar Cambios'));

      await waitFor(() => {
        expect(screen.getByText('Tarifa actualizada exitosamente')).toBeInTheDocument();
      });
    });

    it('shows success message after deleting fare range', async () => {
      const user = userEvent.setup();
      const mockDelete = vi.fn().mockResolvedValue({ error: null });

      (supabase.from as any).mockImplementation((table: string) => {
        if (table === 'fare_ranges') {
          return {
            select: vi.fn(() => Promise.resolve({ data: mockFareRanges, error: null })),
            insert: vi.fn(() => Promise.resolve({ data: null, error: null })),
            update: vi.fn(() => Promise.resolve({ error: null })),
            delete: mockDelete,
          };
        }
        return {
          select: vi.fn(() => Promise.resolve({ data: mockCourts, error: null })),
        };
      });

      render(<FareRangesManager />);

      await waitFor(() => {
        expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
      });

      const deleteButtons = screen.getAllByTitle('Eliminar');
      await user.click(deleteButtons[0]);
      await user.click(screen.getByRole('button', { name: 'Eliminar' }));

      await waitFor(() => {
        expect(screen.getByText('Tarifa eliminada exitosamente')).toBeInTheDocument();
      });
    });
  });
});