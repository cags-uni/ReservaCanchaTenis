import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';

/**
 * Keys of the `settings` table that tell a client where to pay. The first six are readable by
 * signed-in users (migration 12); whatsapp_number is public.
 */
export const PAYMENT_INFO_KEYS = [
  'yape_number',
  'plin_number',
  'yape_qr_url',
  'bank_name',
  'bank_account_number',
  'bank_cci',
  'whatsapp_number',
] as const;

export interface PaymentInfo {
  yapeNumber: string;
  plinNumber: string;
  yapeQrUrl: string;
  bankName: string;
  bankAccount: string;
  bankCci: string;
  /** WhatsApp of the club, to ask about the payment */
  whatsappNumber: string;
}

export function toPaymentInfo(rows: { key: string; value: string | null }[]): PaymentInfo {
  const get = (key: string) => rows.find((r) => r.key === key)?.value?.trim() ?? '';
  return {
    yapeNumber: get('yape_number'),
    plinNumber: get('plin_number'),
    yapeQrUrl: get('yape_qr_url'),
    bankName: get('bank_name'),
    bankAccount: get('bank_account_number'),
    bankCci: get('bank_cci'),
    whatsappNumber: get('whatsapp_number'),
  };
}

/** True when the club filled in at least one way to pay. */
export function hasPaymentAccounts(info: PaymentInfo): boolean {
  return Boolean(
    info.yapeNumber || info.yapeQrUrl || info.plinNumber || info.bankAccount || info.bankCci
  );
}

/**
 * The accounts of the club, for the client to pay. It only asks when `enabled` is true (there is
 * something to pay), and once.
 */
export function usePaymentInfo(enabled: boolean) {
  const [info, setInfo] = useState<PaymentInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!enabled || info) return;
    let cancelled = false;
    setLoading(true);
    setError(false);
    void (async () => {
      try {
        const { data, error: fetchError } = await supabase
          .from('settings')
          .select('key, value')
          .in('key', [...PAYMENT_INFO_KEYS]);
        if (fetchError) throw fetchError;
        if (!cancelled) setInfo(toPaymentInfo((data ?? []) as { key: string; value: string | null }[]));
      } catch (err) {
        console.error('Error loading payment info:', err);
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, info]);

  return { info, loading, error };
}