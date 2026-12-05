import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import usePendingCount, { usePendingPaymentsCount } from '../usePendingCount';

const mocks = vi.hoisted(() => ({
  from: vi.fn(),
  channel: vi.fn(),
  removeChannel: vi.fn(),
  eqCalls: [] as Array<[string, string]>,
  result: { count: 0, error: null as null | { message: string } },
}));

vi.mock('@/lib/supabase', () => ({
  supabase: { from: mocks.from, channel: mocks.channel, removeChannel: mocks.removeChannel },
}));

describe('pending counters of the admin menu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.eqCalls = [];
    mocks.result = { count: 0, error: null };

    // from('reservations').select(..., { head: true }).eq(..).eq(..)  -> awaitable
    mocks.from.mockImplementation(() => {
      const query: Record<string, unknown> = {};
      query.select = vi.fn(() => query);
      query.eq = vi.fn((column: string, value: string) => {
        mocks.eqCalls.push([column, value]);
        return query;
      });
      query.then = (resolve: (value: unknown) => unknown) => resolve(mocks.result);
      return query;
    });

    const channel: Record<string, unknown> = {};
    channel.on = vi.fn(() => channel);
    channel.subscribe = vi.fn(() => channel);
    mocks.channel.mockReturnValue(channel);
  });

  it('counts the requests waiting for confirmation, which the requests screen lists', async () => {
    mocks.result = { count: 4, error: null };
    const { result } = renderHook(() => usePendingCount());

    await waitFor(() => expect(result.current).toBe(4));
    expect(mocks.from).toHaveBeenCalledWith('reservations');
    expect(mocks.eqCalls).toEqual([['status', 'pending_confirmation']]);
  });

  it('counts the confirmed reservations whose comprobante is in review, which the payments screen shows', async () => {
    mocks.result = { count: 2, error: null };
    const { result } = renderHook(() => usePendingPaymentsCount());

    await waitFor(() => expect(result.current).toBe(2));
    expect(mocks.eqCalls).toEqual([
      ['status', 'confirmed'],
      ['payment_status', 'voucher_received'],
    ]);
  });

  it('keeps the previous number when the query fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.result = { count: 0, error: { message: 'denied' } };
    const { result } = renderHook(() => usePendingCount());

    await waitFor(() => expect(mocks.from).toHaveBeenCalled());
    expect(result.current).toBe(0);
  });

  it('opens a separate channel for each use, because the menu and the dashboard share the same counter', () => {
    renderHook(() => usePendingPaymentsCount());
    renderHook(() => usePendingPaymentsCount());
    renderHook(() => usePendingCount());

    const names = mocks.channel.mock.calls.map(([name]) => name as string);
    expect(names).toHaveLength(3);
    // Supabase refuses a second `.on()` on a channel that is already subscribed
    expect(new Set(names).size).toBe(3);
  });

  it('stops listening when it unmounts', () => {
    const { unmount } = renderHook(() => usePendingCount());
    unmount();
    expect(mocks.removeChannel).toHaveBeenCalledTimes(1);
  });
});