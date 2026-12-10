import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import FareRangesManager from './FareRangesManager';
import type { FareRange } from '@/types';

// fare_ranges -> select('*').order('start_hour') | insert(row) | update(row).eq('id', n) | delete().eq('id', n)
const mocks = vi.hoisted(() => {
  const fareTable = {
    select: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
  return { fareTable, from: vi.fn(() => fareTable) };
});

vi.mock('@/lib/supabase', () => ({
  supabase: { from: mocks.from },
}));

const { fareTable } = mocks;

const mockFareRanges: FareRange[] = [
  { id: 1, start_hour: 7, end_hour: 12, price: 50, is_active: true, created_at: '2024-01-01' },
  { id: 2, start_hour: 12, end_hour: 17, price: 60, is_active: true, created_at: '2024-01-01' },
  { id: 3, start_hour: 17, end_hour: 22, price: 70, is_active: true, created_at: '2024-01-01' },
];

// Columns of fare_ranges, read from the SQL migrations: a column that does not exist makes
// the database refuse the save (PGRST204), and mocks accept any field.
function fareRangeColumns(): Set<string> {
  const dir = join(process.cwd(), 'supabase', 'migrations');
  const columns = new Set<string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(dir, file), 'utf8');
    const create = sql.match(/CREATE TABLE (?:IF NOT EXISTS )?(?:public\.)?fare_ranges \(([\s\S]*?)\n\);/);
    if (create) {
      for (const line of create[1].split('\n').map((l) => l.trim())) {
        const name = line.match(/^([a-z_]+)\s+[A-Za-z]/)?.[1];
        if (name) columns.add(name);
      }
    }
    for (const m of sql.matchAll(/ALTER TABLE (?:public\.)?fare_ranges ADD COLUMN (?:IF NOT EXISTS )?([a-z_]+)/g)) {
      columns.add(m[1]);
    }
  }
  return columns;
}

const setupSupabase = (ranges: FareRange[] = mockFareRanges) => {
  const eqUpdate = vi.fn().mockResolvedValue({ error: null });
  const eqDelete = vi.fn().mockResolvedValue({ error: null });
  fareTable.select.mockReturnValue({
    order: vi.fn().mockResolvedValue({ data: ranges, error: null }),
  });
  fareTable.insert.mockResolvedValue({ error: null });
  fareTable.update.mockReturnValue({ eq: eqUpdate });
  fareTable.delete.mockReturnValue({ eq: eqDelete });
  return { eqUpdate, eqDelete };
};

// Intl formats S/ with a non-breaking space, so match with \s
const price = (amount: string) => new RegExp(`S/\\s*${amount.replace('.', '\\.')}`);

const renderManager = async () => {
  render(<FareRangesManager />);
  await screen.findByText('Gesti\u00f3n de Tarifas');
  await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
};

const openAddModal = async () => {
  fireEvent.click(screen.getAllByRole('button', { name: /agregar tarifa/i })[0]);
  return screen.findByRole('dialog');
};

const fillForm = (values: { start?: string; end?: string; price?: string }) => {
  if (values.start !== undefined) fireEvent.change(screen.getByLabelText('Hora de Inicio'), { target: { value: values.start } });
  if (values.end !== undefined) fireEvent.change(screen.getByLabelText('Hora de Fin'), { target: { value: values.end } });
  if (values.price !== undefined) fireEvent.change(screen.getByLabelText(/Precio por Hora/), { target: { value: values.price } });
};

describe('FareRangesManager', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupSupabase();
  });

  afterEach(() => {
    cleanup();
  });

  describe('Initial Render', () => {
    it('renders the title, description and add button', async () => {
      await renderManager();
      expect(screen.getByText('Gesti\u00f3n de Tarifas')).toBeInTheDocument();
      expect(screen.getByText(/Configure los precios por hora para cada turno/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /agregar tarifa/i })).toBeInTheDocument();
    });

    it('says that the fares are the same for every court', async () => {
      await renderManager();
      expect(screen.getByText(/Valen para todas las canchas/)).toBeInTheDocument();
      expect(screen.queryByText('Cancha')).not.toBeInTheDocument();
    });

    it('shows an accessible spinner while loading', async () => {
      let resolveRanges: (value: unknown) => void = () => {};
      fareTable.select.mockReturnValue({ order: vi.fn().mockReturnValue(new Promise((r) => (resolveRanges = r))) });
      render(<FareRangesManager />);
      expect(screen.getByRole('status', { name: /cargando/i })).toBeInTheDocument();
      resolveRanges({ data: mockFareRanges, error: null });
      await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    });

    it('shows the error when the data cannot be loaded', async () => {
      fareTable.select.mockReturnValue({
        order: vi.fn().mockResolvedValue({ data: null, error: { message: 'No se pudo conectar' } }),
      });
      render(<FareRangesManager />);
      expect(await screen.findByText('No se pudo conectar')).toBeInTheDocument();
    });
  });

  describe('Fare Ranges List', () => {
    it('lists the ranges with hours and duration', async () => {
      await renderManager();
      expect(screen.getByText('07:00 - 12:00')).toBeInTheDocument();
      expect(screen.getByText('12:00 - 17:00')).toBeInTheDocument();
      expect(screen.getByText('17:00 - 22:00')).toBeInTheDocument();
      expect(screen.getAllByText('5 hora(s)')).toHaveLength(3);
    });

    it('shows the price of each range', async () => {
      await renderManager();
      expect(screen.getByText(price('50.00'))).toBeInTheDocument();
      expect(screen.getByText(price('60.00'))).toBeInTheDocument();
      expect(screen.getByText(price('70.00'))).toBeInTheDocument();
    });

    it('orders the ranges by start hour, whatever order the database returns', async () => {
      setupSupabase([mockFareRanges[2], mockFareRanges[0], mockFareRanges[1]]);
      await renderManager();
      const rows = screen.getAllByRole('row').slice(1); // skip header
      expect(within(rows[0]).getByText('07:00 - 12:00')).toBeInTheDocument();
      expect(within(rows[1]).getByText('12:00 - 17:00')).toBeInTheDocument();
      expect(within(rows[2]).getByText('17:00 - 22:00')).toBeInTheDocument();
    });

    it('shows an empty state with its own add button', async () => {
      setupSupabase([]);
      await renderManager();
      expect(screen.getByText('No hay tarifas configuradas')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /agregar tarifa/i })).toHaveLength(2);
    });
  });

  describe('Add Range', () => {
    it('opens the form with default values and no court selector', async () => {
      await renderManager();
      const dialog = await openAddModal();
      expect(within(dialog).getByText('Nueva Tarifa')).toBeInTheDocument();
      expect(screen.getByLabelText('Hora de Inicio')).toHaveDisplayValue('07:00');
      expect(screen.getByLabelText('Hora de Fin')).toHaveDisplayValue('09:00');
      expect(screen.getByLabelText(/Precio por Hora/)).toHaveValue(50);
      expect(screen.queryByLabelText(/Cancha/)).not.toBeInTheDocument();
    });

    it('moves the end hour forward when the start passes it', async () => {
      await renderManager();
      await openAddModal();
      fillForm({ start: '15' });
      expect(screen.getByLabelText('Hora de Fin')).toHaveDisplayValue('16:00');
    });

    it('creates a range that does not overlap another one', async () => {
      setupSupabase([mockFareRanges[0], mockFareRanges[2]]); // 07-12 and 17-22
      await renderManager();
      const dialog = await openAddModal();
      fillForm({ start: '12', end: '14', price: '55' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Crear Tarifa' }));

      await waitFor(() => {
        expect(fareTable.insert).toHaveBeenCalledWith({
          start_hour: 12,
          end_hour: 14,
          price: 55,
          is_active: true,
        });
      });
      expect(await screen.findByText('Tarifa creada exitosamente')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      // The list is reloaded after saving
      expect(fareTable.select).toHaveBeenCalledTimes(2);
    });

    it('only writes columns that exist in the fare_ranges table', async () => {
      setupSupabase([mockFareRanges[0], mockFareRanges[2]]);
      await renderManager();
      const dialog = await openAddModal();
      fillForm({ start: '12', end: '14' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Crear Tarifa' }));
      await waitFor(() => expect(fareTable.insert).toHaveBeenCalled());

      const columns = fareRangeColumns();
      expect(columns.has('price')).toBe(true);
      expect(columns.has('court_id')).toBe(false);
      const unknown = Object.keys(fareTable.insert.mock.calls[0][0]).filter((key) => !columns.has(key));
      expect(unknown).toEqual([]);
    });

    it('closes the form without saving when cancelled', async () => {
      await renderManager();
      const dialog = await openAddModal();
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(fareTable.insert).not.toHaveBeenCalled();
    });

    it('shows the database error when saving fails', async () => {
      setupSupabase([mockFareRanges[0], mockFareRanges[2]]);
      fareTable.insert.mockResolvedValue({ error: { message: 'Fallo en la base de datos' } });
      await renderManager();
      const dialog = await openAddModal();
      fillForm({ start: '12', end: '14' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Crear Tarifa' }));
      expect(await screen.findByText('Fallo en la base de datos')).toBeInTheDocument();
    });
  });

  describe('Validation', () => {
    const submit = async () => {
      const dialog = screen.getByRole('dialog');
      fireEvent.click(within(dialog).getByRole('button', { name: /Crear Tarifa|Guardar Cambios/ }));
      return dialog;
    };

    it('rejects a range that overlaps another one', async () => {
      await renderManager();
      await openAddModal(); // default 07-09 overlaps 07-12
      const dialog = await submit();
      expect(await within(dialog).findByText('Ya existe una tarifa que abarca este horario')).toBeInTheDocument();
      expect(fareTable.insert).not.toHaveBeenCalled();
    });

    it('accepts a range that only touches the edge of another one', async () => {
      setupSupabase([mockFareRanges[0]]); // 07-12
      await renderManager();
      await openAddModal();
      fillForm({ start: '12', end: '14' });
      await submit();
      await waitFor(() => expect(fareTable.insert).toHaveBeenCalledTimes(1));
    });

    it('rejects a price of zero', async () => {
      setupSupabase([]);
      await renderManager();
      await openAddModal();
      fillForm({ price: '0' });
      const dialog = await submit();
      expect((await within(dialog).findAllByText('El precio debe ser mayor a 0')).length).toBeGreaterThan(0);
      expect(fareTable.insert).not.toHaveBeenCalled();
    });

    it('rejects a price above S/ 10,000', async () => {
      setupSupabase([]);
      await renderManager();
      await openAddModal();
      fillForm({ price: '10001' });
      const dialog = await submit();
      expect((await within(dialog).findAllByText(/El precio m\u00e1ximo es S\/ 10,000/)).length).toBeGreaterThan(0);
      expect(fareTable.insert).not.toHaveBeenCalled();
    });

    it('rejects an end hour that is not after the start hour', async () => {
      setupSupabase([]);
      await renderManager();
      await openAddModal();
      fillForm({ start: '10' });
      fillForm({ end: '9' });
      const dialog = await submit();
      expect(await within(dialog).findByText('La hora de fin debe ser mayor a la hora de inicio')).toBeInTheDocument();
      expect(fareTable.insert).not.toHaveBeenCalled();
    });
  });

  describe('Edit Range', () => {
    const openEdit = async (row: number) => {
      fireEvent.click(screen.getAllByTitle('Editar')[row]);
      return screen.findByRole('dialog');
    };

    it('opens the form filled with the range values', async () => {
      await renderManager();
      const dialog = await openEdit(1);
      expect(within(dialog).getByText('Editar Tarifa')).toBeInTheDocument();
      expect(screen.getByLabelText('Hora de Inicio')).toHaveDisplayValue('12:00');
      expect(screen.getByLabelText('Hora de Fin')).toHaveDisplayValue('17:00');
      expect(screen.getByLabelText(/Precio por Hora/)).toHaveValue(60);
    });

    it('updates the range and ignores its own hours when checking overlaps', async () => {
      const { eqUpdate } = setupSupabase();
      await renderManager();
      const dialog = await openEdit(1);
      fillForm({ price: '65' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Guardar Cambios' }));

      await waitFor(() => {
        expect(fareTable.update).toHaveBeenCalledWith({
          start_hour: 12,
          end_hour: 17,
          price: 65,
        });
      });
      expect(eqUpdate).toHaveBeenCalledWith('id', 2);
      expect(await screen.findByText('Tarifa actualizada exitosamente')).toBeInTheDocument();
      const unknown = Object.keys(fareTable.update.mock.calls[0][0]).filter((key) => !fareRangeColumns().has(key));
      expect(unknown).toEqual([]);
    });
  });

  describe('Delete Range', () => {
    const openDelete = async (row: number) => {
      fireEvent.click(screen.getAllByTitle('Eliminar')[row]);
      return screen.findByRole('dialog');
    };

    it('asks for confirmation and shows the range', async () => {
      await renderManager();
      const dialog = await openDelete(0);
      expect(within(dialog).getByText('Eliminar Tarifa')).toBeInTheDocument();
      expect(within(dialog).getByText('07:00 - 12:00')).toBeInTheDocument();
      expect(within(dialog).getByText(/Esta acci\u00f3n no se puede deshacer/)).toBeInTheDocument();
      expect(fareTable.delete).not.toHaveBeenCalled();
    });

    it('deletes the range after confirming', async () => {
      const { eqDelete } = setupSupabase();
      await renderManager();
      const dialog = await openDelete(0);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Eliminar' }));

      await waitFor(() => expect(eqDelete).toHaveBeenCalledWith('id', 1));
      expect(await screen.findByText('Tarifa eliminada exitosamente')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('does nothing when the confirmation is cancelled', async () => {
      await renderManager();
      const dialog = await openDelete(0);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(fareTable.delete).not.toHaveBeenCalled();
    });
  });
});