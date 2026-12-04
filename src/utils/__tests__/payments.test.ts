import { describe, it, expect } from 'vitest';
import { canUploadComprobante, needsComprobante } from '@/lib/payments';
import { PaymentStatus, ReservationStatus, type Reservation } from '@/types';

const make = (status: ReservationStatus, payment_status: PaymentStatus): Reservation =>
  ({ id: 'r', status, payment_status }) as Reservation;

describe('canUploadComprobante', () => {
  it('is false until the administrator confirms the reservation', () => {
    expect(canUploadComprobante(make(ReservationStatus.PENDING_CONFIRMATION, PaymentStatus.PENDING))).toBe(false);
  });

  it('is true for a confirmed reservation that is unpaid, in review or rejected', () => {
    for (const payment of [PaymentStatus.PENDING, PaymentStatus.VOUCHER_RECEIVED, PaymentStatus.REJECTED]) {
      expect(canUploadComprobante(make(ReservationStatus.CONFIRMED, payment))).toBe(true);
    }
  });

  it('is false once paid, refunded or cancelled', () => {
    expect(canUploadComprobante(make(ReservationStatus.CONFIRMED, PaymentStatus.PAID))).toBe(false);
    expect(canUploadComprobante(make(ReservationStatus.CONFIRMED, PaymentStatus.REFUNDED))).toBe(false);
    expect(canUploadComprobante(make(ReservationStatus.PAID, PaymentStatus.PAID))).toBe(false);
    expect(canUploadComprobante(make(ReservationStatus.REJECTED, PaymentStatus.PENDING))).toBe(false);
  });
});

describe('needsComprobante', () => {
  it('is true when nothing valid was sent yet', () => {
    expect(needsComprobante(make(ReservationStatus.CONFIRMED, PaymentStatus.PENDING))).toBe(true);
    expect(needsComprobante(make(ReservationStatus.CONFIRMED, PaymentStatus.REJECTED))).toBe(true);
  });

  it('is false while a comprobante is under review', () => {
    expect(needsComprobante(make(ReservationStatus.CONFIRMED, PaymentStatus.VOUCHER_RECEIVED))).toBe(false);
  });

  it('is false before the confirmation', () => {
    expect(needsComprobante(make(ReservationStatus.PENDING_CONFIRMATION, PaymentStatus.PENDING))).toBe(false);
  });
});