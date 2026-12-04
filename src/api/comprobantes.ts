import { supabase } from '@/lib/supabase';
import { resizeImage, validateImageFile, MB } from '@/lib/imageUtils';

export const COMPROBANTE_MAX_BYTES = 10 * MB; // original; it is compressed before uploading
const COMPROBANTE_MAX_SIDE = 1600;
const SIGNED_URL_SECONDS = 60 * 60;

export interface PaymentComprobante {
  id: string;
  user_id: string;
  file_path: string;
  note: string | null;
  created_at: string;
  /** How many reservations this comprobante pays for */
  reservation_count: number;
}

interface VoucherRow {
  id: string;
  user_id: string;
  file_path: string;
  note: string | null;
  created_at: string;
  payment_voucher_reservations?: Array<{ reservation_id: string }> | null;
}

const REGISTER_ERRORS: Record<string, string> = {
  not_authenticated: 'Inicia sesi\u00f3n para subir tu comprobante.',
  invalid_file_path: 'No se pudo guardar el archivo. Intenta de nuevo.',
  no_reservations: 'Elige al menos una reserva para este comprobante.',
  reservation_not_payable:
    'Alguna de las reservas elegidas ya no admite pagos. Actualiza la p\u00e1gina e intenta de nuevo.',
};

export interface UploadComprobanteParams {
  userId: string;
  file: File;
  /** Reservations this comprobante pays for (one or many) */
  reservationIds: string[];
  note?: string;
}

/**
 * Uploads one comprobante and links it to the reservations it pays for.
 * The registration runs in a database function that checks the reservations
 * belong to the user and were already confirmed by the administrator.
 */
export async function uploadComprobante({
  userId,
  file,
  reservationIds,
  note,
}: UploadComprobanteParams): Promise<{ success: boolean; error?: string }> {
  const invalid = validateImageFile(file, COMPROBANTE_MAX_BYTES);
  if (invalid) return { success: false, error: invalid };
  if (reservationIds.length === 0) return { success: false, error: REGISTER_ERRORS.no_reservations };

  let path: string | null = null;
  try {
    const blob = await resizeImage(file, COMPROBANTE_MAX_SIDE, { quality: 0.85 });
    path = `${userId}/${crypto.randomUUID()}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from('comprobantes')
      .upload(path, blob, { contentType: 'image/jpeg', cacheControl: '3600' });
    if (uploadError) throw uploadError;

    const { error: registerError } = await supabase.rpc('register_payment_voucher', {
      p_file_path: path,
      p_reservation_ids: reservationIds,
      p_note: note?.trim() || null,
    });

    if (registerError) {
      // The file is useless without its record
      await supabase.storage.from('comprobantes').remove([path]);
      return {
        success: false,
        error:
          REGISTER_ERRORS[registerError.message] ??
          'No se pudo registrar el comprobante. Intenta de nuevo.',
      };
    }

    return { success: true };
  } catch (error) {
    console.error('[Comprobante] Upload error:', error);
    return {
      success: false,
      error:
        error instanceof Error && error.message.startsWith('No se pudo')
          ? error.message
          : 'No se pudo subir el comprobante. Revisa tu conexi\u00f3n e intenta de nuevo.',
    };
  }
}

/** Comprobantes of each reservation (a reservation can have several), newest first. */
export async function getComprobantesByReservation(
  reservationIds: string[]
): Promise<Record<string, PaymentComprobante[]>> {
  if (reservationIds.length === 0) return {};

  const { data, error } = await supabase
    .from('payment_voucher_reservations')
    .select(
      'reservation_id, payment_vouchers(id, user_id, file_path, note, created_at, payment_voucher_reservations(reservation_id))'
    )
    .in('reservation_id', reservationIds);

  if (error) throw new Error(error.message);

  const result: Record<string, PaymentComprobante[]> = {};
  for (const row of (data ?? []) as unknown as Array<{
    reservation_id: string;
    payment_vouchers: VoucherRow | VoucherRow[] | null;
  }>) {
    const voucher = Array.isArray(row.payment_vouchers) ? row.payment_vouchers[0] : row.payment_vouchers;
    if (!voucher) continue;
    const { payment_voucher_reservations, ...fields } = voucher;
    (result[row.reservation_id] ??= []).push({
      ...fields,
      reservation_count: payment_voucher_reservations?.length ?? 1,
    });
  }
  for (const list of Object.values(result)) {
    list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  return result;
}

/** Temporary link to view a comprobante (the bucket is private). */
export async function getComprobanteUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from('comprobantes')
    .createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error || !data) return null;
  return data.signedUrl;
}