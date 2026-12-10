import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { PAYMENT_INFO_KEYS, hasPaymentAccounts, toPaymentInfo, usePaymentInfo } from '../usePaymentInfo';

const mocks = vi.hoisted(() => ({ from: vi.fn(), select: vi.fn(), inFn: vi.fn() }));
vi.mock('@/lib/supabase', () => ({ supabase: { from: mocks.from } }));

const ROWS = [
  { key: 'yape_number', value: ' 987654321 ' },
  { key: 'plin_number', value: null },
  { key: 'yape_qr_url', value: 'https://example.com/qr.png' },
  { key: 'bank_name', value: 'Banco de la Naci\u00f3n' },
  { key: 'bank_account_number', value: '123-4567890' },
  { key: 'bank_cci', value: '002-123-456789' },
  { key: 'whatsapp_number', value: '51999888777' },
  { key: 'something_else', value: 'ignored' },
];

describe('toPaymentInfo', () => {
  it('reads the keys the settings tab writes, trimmed', () => {
    expect(toPaymentInfo(ROWS)).toEqual({
      yapeNumber: '987654321',
      plinNumber: '',
      yapeQrUrl: 'https://example.com/qr.png',
      bankName: 'Banco de la Naci\u00f3n',
      bankAccount: '123-4567890',
      bankCci: '002-123-456789',
      whatsappNumber: '51999888777',
    });
  });

  it('leaves empty what is missing', () => {
    expect(toPaymentInfo([])).toEqual({
      yapeNumber: '',
      plinNumber: '',
      yapeQrUrl: '',
      bankName: '',
      bankAccount: '',
      bankCci: '',
      whatsappNumber: '',
    });
  });

  it('asks for the same keys the migration lets signed-in users read', () => {
    expect([...PAYMENT_INFO_KEYS].sort()).toEqual(
      [
        'bank_account_number',
        'bank_cci',
        'bank_name',
        'plin_number',
        'whatsapp_number',
        'yape_number',
        'yape_qr_url',
      ].sort()
    );
  });
});

describe('hasPaymentAccounts', () => {
  const base = toPaymentInfo([]);
  it.each([
    ['a Yape number', { yapeNumber: '987654321' }],
    ['a Yape QR', { yapeQrUrl: 'https://x/qr.png' }],
    ['a Plin number', { plinNumber: '911222333' }],
    ['a bank account', { bankAccount: '123' }],
    ['a CCI', { bankCci: '002' }],
  ])('is true with %s', (_name, patch) => {
    expect(hasPaymentAccounts({ ...base, ...patch })).toBe(true);
  });

  it('is false with only the bank name or the WhatsApp', () => {
    expect(hasPaymentAccounts({ ...base, bankName: 'Banco', whatsappNumber: '51999888777' })).toBe(false);
  });
});

describe('usePaymentInfo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.inFn.mockResolvedValue({ data: ROWS, error: null });
    mocks.select.mockReturnValue({ in: mocks.inFn });
    mocks.from.mockReturnValue({ select: mocks.select });
  });

  it('does not ask while it is disabled', () => {
    const { result } = renderHook(() => usePaymentInfo(false));
    expect(mocks.from).not.toHaveBeenCalled();
    expect(result.current.info).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it('asks for the payment keys of the settings table and returns them', async () => {
    const { result } = renderHook(() => usePaymentInfo(true));
    await waitFor(() => expect(result.current.info).not.toBeNull());

    expect(mocks.from).toHaveBeenCalledWith('settings');
    expect(mocks.select).toHaveBeenCalledWith('key, value');
    expect(mocks.inFn).toHaveBeenCalledWith('key', [...PAYMENT_INFO_KEYS]);
    expect(result.current.info?.yapeNumber).toBe('987654321');
    expect(result.current.loading).toBe(false);
    expect(result.current.error).toBe(false);
  });

  it('asks only once', async () => {
    const { result, rerender } = renderHook(() => usePaymentInfo(true));
    await waitFor(() => expect(result.current.info).not.toBeNull());
    rerender();
    rerender();
    expect(mocks.from).toHaveBeenCalledTimes(1);
  });

  it('starts asking when it becomes enabled', async () => {
    const { result, rerender } = renderHook(({ on }) => usePaymentInfo(on), { initialProps: { on: false } });
    expect(mocks.from).not.toHaveBeenCalled();
    rerender({ on: true });
    await waitFor(() => expect(result.current.info).not.toBeNull());
    expect(mocks.from).toHaveBeenCalledTimes(1);
  });

  it('reports a failure without throwing', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.inFn.mockResolvedValue({ data: null, error: { message: 'permission denied' } });
    const { result } = renderHook(() => usePaymentInfo(true));
    await waitFor(() => expect(result.current.error).toBe(true));
    expect(result.current.info).toBeNull();
    consoleError.mockRestore();
  });
});