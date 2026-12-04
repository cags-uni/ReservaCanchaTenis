import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';
import BlockSlotModal, { expandBlockDates } from './BlockSlotModal';
import type { Court } from '@/types';

const mocks = vi.hoisted(() => ({
  blockSlot: vi.fn(),
  existing: [] as Array<{ court_id: number; date: string; start_hour: number; customer_name: string }>,
}));

vi.mock('@/api/reservation', () => ({ blockSlot: mocks.blockSlot }));
vi.mock('@/lib/supabase', () => {
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'gte', 'lte', 'in']) query[method] = () => query;
  query.neq = () => Promise.resolve({ data: mocks.existing, error: null });
  return { supabase: { from: () => query, auth: { getSession: vi.fn() } } };
});

const courts: Court[] = [
  { id: 1, name: 'Cancha 1', is_active: true, created_at: '' },
  { id: 2, name: 'Cancha 2', is_active: true, created_at: '' },
];

describe('expandBlockDates', () => {
  it('returns only the start date for a single block', () => {
    expect(expandBlockDates('single', '2026-06-20', '2026-06-25')).toEqual(['2026-06-20']);
  });

  it('returns every day in the range for daily and until blocks', () => {
    const days = ['2026-06-29', '2026-06-30', '2026-07-01'];
    expect(expandBlockDates('daily', '2026-06-29', '2026-07-01')).toEqual(days);
    expect(expandBlockDates('until', '2026-06-29', '2026-07-01')).toEqual(days);
  });

  it('returns the same weekday each week for weekly blocks', () => {
    expect(expandBlockDates('weekly', '2026-06-20', '2026-07-12')).toEqual([
      '2026-06-20',
      '2026-06-27',
      '2026-07-04',
      '2026-07-11',
    ]);
  });
});

describe('BlockSlotModal', () => {
  const onClose = vi.fn();
  const onSuccess = vi.fn();

  const renderModal = (props: Partial<React.ComponentProps<typeof BlockSlotModal>> = {}) =>
    render(
      <BlockSlotModal
        isOpen
        onClose={onClose}
        onSuccess={onSuccess}
        courts={courts}
        defaultDate="2026-06-20"
        defaultCourtId={1}
        defaultHour={9}
        {...props}
      />
    );

  const fillReason = () =>
    fireEvent.change(screen.getByLabelText(/Motivo del bloqueo/), {
      target: { value: 'Mantenimiento' },
    });

  const submit = (name = 'Bloquear horario') =>
    fireEvent.click(screen.getByRole('button', { name }));

  beforeEach(() => {
    mocks.blockSlot.mockReset();
    mocks.blockSlot.mockResolvedValue({ success: true });
    mocks.existing = [];
    onClose.mockReset();
    onSuccess.mockReset();
  });
  afterEach(cleanup);

  it('blocks every hour of the selected range', async () => {
    renderModal();
    fireEvent.change(screen.getByLabelText('Hora de fin'), { target: { value: '12' } });
    fillReason();
    submit();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.blockSlot.mock.calls.map(([d]) => [d.courtId, d.date, d.startHour, d.endHour])).toEqual([
      [1, '2026-06-20', 9, 10],
      [1, '2026-06-20', 10, 11],
      [1, '2026-06-20', 11, 12],
    ]);
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('allows blocking until 22:00', () => {
    renderModal({ defaultHour: 21 });
    const options = Array.from(
      (screen.getByLabelText('Hora de fin') as HTMLSelectElement).options
    ).map((o) => o.value);
    expect(options).toContain('22');
  });

  it('blocks every court when "Todas las canchas" is selected', async () => {
    renderModal({ defaultCourtId: undefined });
    fillReason();
    submit();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.blockSlot.mock.calls.map(([d]) => d.courtId)).toEqual([1, 2]);
  });

  it('requires a reason', async () => {
    renderModal();
    submit();
    expect(await screen.findByText('El motivo del bloqueo es obligatorio')).toBeInTheDocument();
    expect(mocks.blockSlot).not.toHaveBeenCalled();
  });

  it('requires an end date for repeated blocks', async () => {
    renderModal();
    fireEvent.click(screen.getByLabelText(/Diario/));
    fillReason();
    submit();
    expect(
      await screen.findByText('La fecha final es obligatoria para bloqueos repetidos')
    ).toBeInTheDocument();
    expect(mocks.blockSlot).not.toHaveBeenCalled();
  });

  it('blocks every day of a daily range', async () => {
    renderModal();
    fireEvent.click(screen.getByLabelText(/Diario/));
    fireEvent.change(screen.getByLabelText(/Fecha final/), { target: { value: '2026-06-22' } });
    fillReason();
    submit();

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.blockSlot.mock.calls.map(([d]) => d.date)).toEqual([
      '2026-06-20',
      '2026-06-21',
      '2026-06-22',
    ]);
  });

  it('asks for confirmation and skips slots that are already taken', async () => {
    mocks.existing = [
      { court_id: 1, date: '2026-06-20', start_hour: 9, customer_name: 'Juan P\u00e9rez' },
    ];
    renderModal();
    fireEvent.change(screen.getByLabelText('Hora de fin'), { target: { value: '11' } });
    fillReason();
    submit();

    expect(await screen.findByText(/Juan P\u00e9rez/)).toBeInTheDocument();
    expect(mocks.blockSlot).not.toHaveBeenCalled();

    submit('Bloquear los dem\u00e1s');
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(mocks.blockSlot).toHaveBeenCalledTimes(1);
    expect(mocks.blockSlot.mock.calls[0][0]).toMatchObject({ startHour: 10, endHour: 11 });
  });

  it('shows the error and stays open when blocking fails', async () => {
    mocks.blockSlot.mockResolvedValue({ success: false, error: 'Sin permisos' });
    renderModal();
    fillReason();
    submit();

    expect(await screen.findByText(/Sin permisos/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });
});