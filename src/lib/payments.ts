import type { Reservation } from '@/types';
import { ReservationStatus, PaymentStatus } from '@/types';

/**
 * A reservation accepts comprobantes only after the administrator confirmed it
 * and until the payment is approved. A second comprobante can still be added
 * while the first one is under review (e.g. the payment was split in two).
 */
export const canUploadComprobante = (r: Reservation): boolean =>
  r.status === ReservationStatus.CONFIRMED &&
  (r.payment_status === PaymentStatus.PENDING ||
    r.payment_status === PaymentStatus.VOUCHER_RECEIVED ||
    r.payment_status === PaymentStatus.REJECTED);

/** Confirmed and nothing valid has been sent yet (never sent, or the last one was rejected). */
export const needsComprobante = (r: Reservation): boolean =>
  canUploadComprobante(r) && r.payment_status !== PaymentStatus.VOUCHER_RECEIVED;