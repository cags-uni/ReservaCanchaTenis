import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SettingsPanel from './SettingsPanel';
import type { Court } from '@/types';
import { CLUB_NAME } from '@/lib/club';

// One mock per table, shaped like the queries the component really runs:
//   courts   -> select('*').order('name') | update(...).eq('id', n) | insert(...).select().single()
//   settings -> select('key, value')      | upsert(rows, { onConflict })
const mocks = vi.hoisted(() => {
  const courtsTable = {
    select: vi.fn(),
    update: vi.fn(),
    insert: vi.fn(),
  };
  const settingsTable = {
    select: vi.fn(),
    upsert: vi.fn(),
  };
  const from = vi.fn((table: string) => (table === 'courts' ? courtsTable : settingsTable));
  return { courtsTable, settingsTable, from };
});

vi.mock('@/lib/supabase', () => ({
  supabase: { from: mocks.from },
}));
// The two screens that live in their own tabs have their own tests; here only that they are shown
vi.mock('./FareRangesManager', () => ({ default: () => <div>Pantalla de tarifas</div> }));
vi.mock('./ContactConfig', () => ({ default: () => <div>Pantalla de contacto</div> }));

const { courtsTable, settingsTable } = mocks;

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

/** Default behaviour of every query; individual tests override pieces of it. */
const setupSupabase = ({
  courts = mockCourts,
  settings = mockSettingsData,
}: { courts?: Court[]; settings?: typeof mockSettingsData } = {}) => {
  const eq = vi.fn().mockResolvedValue({ error: null });

  courtsTable.select.mockReturnValue({
    order: vi.fn().mockResolvedValue({ data: courts, error: null }),
  });
  courtsTable.update.mockReturnValue({ eq });
  courtsTable.insert.mockReturnValue({
    select: vi.fn().mockReturnValue({
      single: vi.fn().mockResolvedValue({
        data: { id: 3, name: 'Cancha 3', is_active: true, created_at: '2024-01-01' },
        error: null,
      }),
    }),
  });

  settingsTable.select.mockResolvedValue({ data: settings, error: null });
  settingsTable.upsert.mockResolvedValue({ error: null });

  return { eq };
};

const renderPanel = async (onSettingsChange = vi.fn()) => {
  render(<SettingsPanel onSettingsChange={onSettingsChange} />);
  await screen.findByText('Gesti\u00f3n de Canchas');
  return onSettingsChange;
};

const openTab = async (name: 'Horarios' | 'General') => {
  fireEvent.click(screen.getByRole('button', { name }));
  await screen.findByText(name === 'Horarios' ? 'Configuraci\u00f3n de Horarios' : 'Configuraci\u00f3n General');
};

describe('SettingsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setupSupabase();
  });

  afterEach(() => {
    cleanup();
  });

  describe('Loading', () => {
    it('shows an accessible spinner while fetching', async () => {
      let resolveSettings: (value: unknown) => void = () => {};
      settingsTable.select.mockReturnValue(new Promise((resolve) => (resolveSettings = resolve)));

      render(<SettingsPanel />);
      expect(screen.getByRole('status', { name: /cargando/i })).toBeInTheDocument();

      resolveSettings({ data: mockSettingsData, error: null });
      await screen.findByText('Gesti\u00f3n de Canchas');
      expect(screen.queryByRole('status')).not.toBeInTheDocument();
    });

    it('reads courts ordered by name and the key/value pairs of settings', async () => {
      await renderPanel();
      expect(mocks.from).toHaveBeenCalledWith('courts');
      expect(mocks.from).toHaveBeenCalledWith('settings');
      expect(courtsTable.select).toHaveBeenCalledWith('*');
      expect(settingsTable.select).toHaveBeenCalledWith('key, value');
    });

    it('shows an error when the settings cannot be loaded', async () => {
      settingsTable.select.mockResolvedValue({ data: null, error: new Error('boom') });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      render(<SettingsPanel />);

      expect(await screen.findByText('Error al cargar la configuraci\u00f3n')).toBeInTheDocument();
      consoleError.mockRestore();
    });
  });

  describe('Tarifas and Contacto tabs', () => {
    it('shows the fare ranges screen in the Tarifas tab', async () => {
      await renderPanel();
      expect(screen.queryByText('Pantalla de tarifas')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Tarifas' }));
      expect(await screen.findByText('Pantalla de tarifas')).toBeInTheDocument();
      expect(screen.queryByText('Gesti\u00f3n de Canchas')).not.toBeInTheDocument();
    });

    it('shows the contact screen in the Contacto tab', async () => {
      await renderPanel();
      expect(screen.queryByText('Pantalla de contacto')).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Contacto' }));
      expect(await screen.findByText('Pantalla de contacto')).toBeInTheDocument();
    });

    it('goes back to the other tabs', async () => {
      await renderPanel();
      fireEvent.click(screen.getByRole('button', { name: 'Tarifas' }));
      await screen.findByText('Pantalla de tarifas');
      fireEvent.click(screen.getByRole('button', { name: 'Canchas' }));
      expect(await screen.findByText('Gesti\u00f3n de Canchas')).toBeInTheDocument();
      expect(screen.queryByText('Pantalla de tarifas')).not.toBeInTheDocument();
    });
  });

  describe('Tab Navigation', () => {
    it('renders five tabs: Canchas, Horarios, Tarifas, Contacto, General', async () => {
      await renderPanel();
      expect(
        within(screen.getByRole('navigation', { name: 'Tabs' }))
          .getAllByRole('button')
          .map((b) => b.textContent?.trim())
      ).toEqual(['Canchas', 'Horarios', 'Tarifas', 'Contacto', 'General']);
      expect(screen.getByRole('button', { name: 'Canchas' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Horarios' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'General' })).toBeInTheDocument();
    });

    it('defaults to the Canchas tab', async () => {
      await renderPanel();
      expect(screen.getByText('Gesti\u00f3n de Canchas')).toBeInTheDocument();
    });

    it('switches to the Horarios tab', async () => {
      await renderPanel();
      await openTab('Horarios');
      expect(screen.getByText('Hora de Apertura')).toBeInTheDocument();
      expect(screen.getByText('Hora de Cierre')).toBeInTheDocument();
      expect(screen.queryByText('Gesti\u00f3n de Canchas')).not.toBeInTheDocument();
    });

    it('switches to the General tab', async () => {
      await renderPanel();
      await openTab('General');
      expect(screen.getByText('Nombre del Club')).toBeInTheDocument();
    });
  });

  describe('Court Management (Canchas Tab)', () => {
    it('lists the courts with their status', async () => {
      await renderPanel();
      expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
      expect(screen.getByText('Cancha Secundario')).toBeInTheDocument();
      expect(screen.getByText('Activa')).toBeInTheDocument();
      expect(screen.getByText('Inactiva')).toBeInTheDocument();
    });

    it('deactivates an active court', async () => {
      const { eq } = setupSupabase();
      const user = userEvent.setup();
      await renderPanel();

      await user.click(screen.getByRole('button', { name: 'Desactivar' }));

      await waitFor(() => {
        expect(courtsTable.update).toHaveBeenCalledWith({ is_active: false });
      });
      expect(eq).toHaveBeenCalledWith('id', 1);
      expect(await screen.findByText('Cancha desactivada correctamente')).toBeInTheDocument();
      expect(screen.getAllByText('Inactiva')).toHaveLength(2);
    });

    it('activates an inactive court', async () => {
      const { eq } = setupSupabase();
      const user = userEvent.setup();
      await renderPanel();

      await user.click(screen.getByRole('button', { name: 'Activar' }));

      await waitFor(() => {
        expect(courtsTable.update).toHaveBeenCalledWith({ is_active: true });
      });
      expect(eq).toHaveBeenCalledWith('id', 2);
      expect(await screen.findByText('Cancha activada correctamente')).toBeInTheDocument();
    });

    it('opens edit mode with the current name', async () => {
      const user = userEvent.setup();
      await renderPanel();

      await user.click(screen.getAllByTitle('Editar nombre')[0]);

      expect(screen.getByDisplayValue('Cancha Principal')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Guardar' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument();
    });

    it('saves a new court name', async () => {
      const { eq } = setupSupabase();
      const user = userEvent.setup();
      await renderPanel();

      await user.click(screen.getAllByTitle('Editar nombre')[0]);
      const input = screen.getByDisplayValue('Cancha Principal');
      await user.clear(input);
      await user.type(input, 'Cancha Modificada');
      await user.click(screen.getByRole('button', { name: 'Guardar' }));

      await waitFor(() => {
        expect(courtsTable.update).toHaveBeenCalledWith({ name: 'Cancha Modificada' });
      });
      expect(eq).toHaveBeenCalledWith('id', 1);
      expect(await screen.findByText('Cancha Modificada')).toBeInTheDocument();
    });

    it('does not save an empty name', async () => {
      const user = userEvent.setup();
      await renderPanel();

      await user.click(screen.getAllByTitle('Editar nombre')[0]);
      await user.clear(screen.getByDisplayValue('Cancha Principal'));
      await user.click(screen.getByRole('button', { name: 'Guardar' }));

      expect(courtsTable.update).not.toHaveBeenCalled();
    });

    it('cancels the edit without saving', async () => {
      const user = userEvent.setup();
      await renderPanel();

      await user.click(screen.getAllByTitle('Editar nombre')[0]);
      await user.click(screen.getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByDisplayValue('Cancha Principal')).not.toBeInTheDocument();
      expect(screen.getByText('Cancha Principal')).toBeInTheDocument();
      expect(courtsTable.update).not.toHaveBeenCalled();
    });

    it('adds a new court named after the next number', async () => {
      const user = userEvent.setup();
      await renderPanel();

      await user.click(screen.getByRole('button', { name: 'Agregar Cancha' }));

      await waitFor(() => {
        expect(courtsTable.insert).toHaveBeenCalledWith({ name: 'Cancha 3', is_active: true });
      });
      expect(await screen.findByText('Cancha agregada correctamente')).toBeInTheDocument();
      expect(screen.getByText('Cancha 3')).toBeInTheDocument();
    });

    it('shows an empty state when there are no courts', async () => {
      setupSupabase({ courts: [] });
      await renderPanel();
      expect(screen.getByText('No hay canchas configuradas')).toBeInTheDocument();
    });
  });

  describe('Business Hours (Horarios Tab)', () => {
    it('shows the selectors linked to their labels', async () => {
      await renderPanel();
      await openTab('Horarios');

      expect(screen.getByLabelText('Hora de Apertura')).toBeInTheDocument();
      expect(screen.getByLabelText('Hora de Cierre')).toBeInTheDocument();
      expect(screen.getByLabelText('Duraci\u00f3n de Turno (minutos)')).toBeInTheDocument();
      expect(screen.getByLabelText('Tiempo de Buffer entre Turnos (minutos)')).toBeInTheDocument();
    });

    it('shows the stored values: 07:00 - 22:00, 60 min slot, 0 min buffer', async () => {
      await renderPanel();
      await openTab('Horarios');

      expect(screen.getByLabelText('Hora de Apertura')).toHaveDisplayValue('07:00');
      expect(screen.getByLabelText('Hora de Cierre')).toHaveDisplayValue('22:00');
      expect(screen.getByLabelText('Duraci\u00f3n de Turno (minutos)')).toHaveDisplayValue('60 minutos');
      expect(screen.getByLabelText('Tiempo de Buffer entre Turnos (minutos)')).toHaveDisplayValue('0 minutos');
    });

    it('falls back to the defaults when nothing is stored', async () => {
      setupSupabase({ settings: [] });
      await renderPanel();
      await openTab('Horarios');

      expect(screen.getByLabelText('Hora de Apertura')).toHaveDisplayValue('07:00');
      expect(screen.getByLabelText('Hora de Cierre')).toHaveDisplayValue('22:00');
    });

    it('saves the business hours with the edited values', async () => {
      const onSettingsChange = await renderPanel();
      await openTab('Horarios');

      fireEvent.change(screen.getByLabelText('Hora de Cierre'), { target: { value: '20' } });
      fireEvent.click(screen.getByRole('button', { name: 'Guardar Horarios' }));

      await waitFor(() => {
        expect(settingsTable.upsert).toHaveBeenCalledTimes(1);
      });
      const [rows, options] = settingsTable.upsert.mock.calls[0];
      expect(options).toEqual({ onConflict: 'key' });
      expect(rows).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ key: 'opening_hour', value: '7' }),
          expect.objectContaining({ key: 'closing_hour', value: '20' }),
          expect.objectContaining({ key: 'slot_duration', value: '60' }),
          expect.objectContaining({ key: 'buffer_time', value: '0' }),
        ])
      );
      expect(await screen.findByText('Configuraci\u00f3n guardada correctamente')).toBeInTheDocument();
      expect(onSettingsChange).toHaveBeenCalled();
    });
  });

  describe('General Settings (General Tab)', () => {
    it('shows the stored values', async () => {
      await renderPanel();
      await openTab('General');

      // The club name comes from the environment, not from the stored 'club_name'
      expect(screen.getByLabelText('Nombre del Club')).toHaveValue(CLUB_NAME);
      expect(screen.getByLabelText('M\u00e1ximo D\u00edas de Anticipaci\u00f3n')).toHaveValue(30);
      expect(screen.getByLabelText('Deposito por Defecto (S/)')).toHaveValue(20);
      expect(screen.getByLabelText('Pol\u00edtica de Cancelaci\u00f3n')).toHaveValue('Cancelar 24h antes');
    });

    it('offers a light and a dark theme', async () => {
      await renderPanel();
      await openTab('General');

      expect(screen.getByLabelText('Claro')).toBeChecked();
      expect(screen.getByLabelText('Oscuro')).not.toBeChecked();

      fireEvent.click(screen.getByLabelText('Oscuro'));
      expect(screen.getByLabelText('Oscuro')).toBeChecked();
    });

    it('shows the club name as information only', async () => {
      const user = userEvent.setup();
      await renderPanel();
      await openTab('General');
      const name = screen.getByLabelText('Nombre del Club');
      expect(name).toHaveAttribute('readonly');
      expect(screen.getByText(/Solo informativo/)).toHaveTextContent('VITE_CLUB_NAME');

      await user.type(name, 'Otro');
      expect(name).toHaveValue(CLUB_NAME);
    });

    it('saves the general settings, but not the club name', async () => {
      const user = userEvent.setup();
      await renderPanel();
      await openTab('General');
      fireEvent.click(screen.getByLabelText('Oscuro'));
      await user.click(screen.getByRole('button', { name: 'Guardar Configuraci\u00f3n' }));

      await waitFor(() => {
        expect(settingsTable.upsert).toHaveBeenCalledTimes(1);
      });
      const [rows] = settingsTable.upsert.mock.calls[0];
      expect(rows).toEqual(
        expect.arrayContaining([
          
          expect.objectContaining({ key: 'max_days_advance', value: '30' }),
          expect.objectContaining({ key: 'default_deposit', value: '20' }),
          expect.objectContaining({ key: 'cancellation_policy', value: 'Cancelar 24h antes' }),
          expect.objectContaining({ key: 'theme', value: 'dark' }),
        ])
      );
      expect(rows.map((r: { key: string }) => r.key)).not.toContain('club_name');
    });
  });

  describe('Alert Notifications', () => {
    it('shows a success alert after saving', async () => {
      await renderPanel();
      await openTab('Horarios');

      fireEvent.click(screen.getByRole('button', { name: 'Guardar Horarios' }));

      expect(await screen.findByText('Configuraci\u00f3n guardada correctamente')).toBeInTheDocument();
    });

    it('shows an error alert when saving fails', async () => {
      settingsTable.upsert.mockResolvedValue({ error: new Error('nope') });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      await renderPanel();
      await openTab('Horarios');

      fireEvent.click(screen.getByRole('button', { name: 'Guardar Horarios' }));

      expect(await screen.findByText('Error al guardar la configuraci\u00f3n')).toBeInTheDocument();
      consoleError.mockRestore();
    });
  });
});