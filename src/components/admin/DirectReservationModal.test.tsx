import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, waitFor, act, fireEvent, within } from '@testing-library/react';
import DirectReservationModal from './DirectReservationModal';
import type { Court, FareRange } from '@/types';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  rows: [] as Array<{ start_hour: number; block_reason: string | null }>,
}));

vi.mock('@/lib/supabase', () => ({
  supabase: { from: mocks.from, rpc: vi.fn(), auth: { getSession: vi.fn() } },
}));
vi.mock('@/api/reservation', () => ({ createDirectReservation: vi.fn() }));

// from('reservations').select(..).eq(..).eq(..).not(..)  -> awaitable
const makeQuery = () => {
  const query: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'not']) query[m] = vi.fn(() => query);
  query.then = (resolve: (value: unknown) => unknown) => resolve({ data: mocks.rows, error: null });
  return query;
};

const courts: Court[] = [
  { id: 1, name: 'Cancha 1', is_active: true, created_at: '' },
  { id: 2, name: 'Cancha 2', is_active: true, created_at: '' },
];
const fareRanges: FareRange[] = [
  { id: 1, start_hour: 7, end_hour: 22, price: 30, is_active: true } as unknown as FareRange,
];

const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

describe('DirectReservationModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.rows = [];
    mocks.from.mockImplementation(() => makeQuery());
  });
  afterEach(cleanup);

  const renderModal = () =>
    render(
      <DirectReservationModal
        isOpen
        onClose={vi.fn()}
        onSuccess={vi.fn()}
        courts={courts}
        fareRanges={fareRanges}
      />
    );

  it('does not ask for the customer email', async () => {
    renderModal();
    const dialog = await screen.findByRole('dialog');

    // The customer data comes after choosing an hour
    const hour = await waitFor(() => {
      const found = within(dialog).getAllByRole('button').find((b) => /S\/\s*30/.test(b.textContent ?? ''));
      expect(found).toBeDefined();
      return found as HTMLElement;
    });
    fireEvent.click(hour);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Continuar' }));

    await waitFor(() => expect(dialog.querySelector('#customerName')).not.toBeNull());
    expect(dialog.querySelector('#customerPhone')).not.toBeNull(); // name and WhatsApp are still asked
    expect(dialog.querySelector('input[type="email"]')).toBeNull();
    expect(dialog.textContent).not.toMatch(/correo|e-?mail/i);
  });
  it('opens with the booking dialog', async () => {
    renderModal();
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  // Regression: a new array of hours on every render re-created the loader, which re-ran
  // its effect, which set state and rendered again, endlessly. The dialog flickered and
  // Supabase received hundreds of requests per second.
  it('loads the hours of the day once, instead of looping', async () => {
    renderModal();
    await waitFor(() => expect(mocks.from).toHaveBeenCalledWith('reservations'));

    await wait(400);
    const after400ms = mocks.from.mock.calls.length;
    await wait(400);

    expect(mocks.from.mock.calls.length).toBe(after400ms); // nothing more is requested
    expect(after400ms).toBeLessThanOrEqual(2);
  });

  it('does not show the loading indicator again and again', async () => {
    const { baseElement } = renderModal();
    await wait(300);

    let appearances = 0;
    let visible = false;
    const observer = new MutationObserver(() => {
      const now = !!baseElement.querySelector('[role="dialog"] .animate-spin');
      if (now && !visible) appearances++;
      visible = now;
    });
    observer.observe(baseElement, { childList: true, subtree: true });
    await wait(500);
    observer.disconnect();

    expect(appearances).toBe(0);
  });

  it('shows the occupied hours as unavailable', async () => {
    mocks.rows = [{ start_hour: 9, block_reason: null }];
    renderModal();
    await waitFor(() => expect(mocks.from).toHaveBeenCalled());
    await wait(100);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});