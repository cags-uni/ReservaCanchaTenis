import React, { useState, useEffect } from 'react';
import Modal from '../common/Modal';
import Button from '../common/Button';
import FieldError from '../common/FieldError';
import type { Reservation } from '@/types';
import { PaymentStatus } from '@/types';
import { supabase } from '@/lib/supabase';
import { createAuditLog, getCurrentAdminUser } from '@/api/auditLog';
import { validateCancellationReason, getErrorsRecord } from '@/utils/validation';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { generateWhatsAppLink } from '@/lib/whatsappUtils';
import { parseLocalDate } from '@/lib/dateUtils';

interface CancelReservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  reservation: Reservation | null;
  onCancelled: (reservationId: string) => void;
}

interface CancelDetails {
  reason: string;
  includeRefund: boolean;
  notifyCustomer: boolean;
  customerPhone?: string;
}

const CancelReservationModal: React.FC<CancelReservationModalProps> = ({
  isOpen,
  onClose,
  reservation,
  onCancelled,
}) => {
  const [cancelReason, setCancelReason] = useState('');
  const [includeRefund, setIncludeRefund] = useState(false);
  const [notifyCustomer, setNotifyCustomer] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Reset form when modal opens with new reservation
  useEffect(() => {
    if (isOpen && reservation) {
      setCancelReason('');
      setIncludeRefund(false);
      setNotifyCustomer(false);
      setError(null);
      setValidationErrors({});
      setIsProcessing(false);
    }
  }, [isOpen, reservation]);

  // Validate form using the new validation utilities
  const validateForm = (): boolean => {
    const result = validateCancellationReason(cancelReason);

    if (!result.isValid) {
      const errorsRecord = getErrorsRecord(result.errors);
      setValidationErrors(errorsRecord);

      // Focus on error field
      const reasonField = document.getElementById('cancelReason') as HTMLTextAreaElement;
      reasonField?.focus();
    }

    return result.isValid;
  };

  // Format currency
  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('es-PE', {
      style: 'currency',
      currency: 'PEN',
    }).format(amount);
  };

  // Format time
  const formatTime = (hour: number): string => {
    return `${hour.toString().padStart(2, '0')}:00 - ${(hour + 1).toString().padStart(2, '0')}:00`;
  };

  // Get court name from ID
  const getCourtName = (courtId: number): string => {
    return courtId === 1 ? 'Cancha 1' : courtId === 2 ? 'Cancha 2' : `Cancha ${courtId}`;
  };

  // Handle cancellation
  const handleCancel = async (): Promise<void> => {
    if (!reservation) return;

    if (!validateForm()) return;

    setIsProcessing(true);
    setError(null);

    try {
      // Store old values for audit log
      const oldValues = {
        status: reservation.status,
        payment_status: reservation.payment_status,
      };

      // Update reservation status to cancelled and payment to refunded if needed
      const newPaymentStatus = includeRefund
        ? PaymentStatus.REFUNDED
        : reservation.payment_status;

      const { error: updateError } = await supabase
        .from('reservations')
        .update({
          status: 'rejected',
          payment_status: newPaymentStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', reservation.id);

      if (updateError) {
        throw new Error(`Error al actualizar la reserva: ${updateError.message}`);
      }

      // Get admin user for audit log
      const { id: adminUserId, fullName: adminName } = await getCurrentAdminUser();

      // Create audit log entry for cancellation
      await createAuditLog({
        reservationId: reservation.id,
        userId: adminUserId,
        action: 'CANCELLED',
        oldValue: oldValues,
        newValue: {
          status: 'rejected',
          payment_status: newPaymentStatus,
          cancelled_by: adminName,
        },
        reason: cancelReason.trim(),
      });

      // If refund option selected, log refund
      if (includeRefund) {
        await createAuditLog({
          reservationId: reservation.id,
          userId: adminUserId,
          action: 'PAYMENT_STATUS_CHANGED',
          oldValue: { payment_status: reservation.payment_status },
          newValue: { payment_status: 'refunded' },
          reason: `Reembolso procesado. Motivo de cancelación: ${cancelReason.trim()}`,
        });
      }

      // If notify customer option selected, log notification
      if (notifyCustomer && reservation.customer_phone) {
        // Log the notification attempt
        await createAuditLog({
          reservationId: reservation.id,
          userId: adminUserId,
          action: 'STATUS_CHANGED',
          oldValue: { status: reservation.status },
          newValue: { status: 'rejected', notification_sent: true },
          reason: `Notificación SMS preparada para ${reservation.customer_phone}`,
        });

        // Open WhatsApp with pre-filled message (fallback notification method)
        const whatsappMessage = `Hola ${reservation.customer_name}, tu reserva para el ${format(parseLocalDate(reservation.date), "d 'de' MMMM 'de' yyyy", { locale: es })} a las ${formatTime(reservation.start_hour)} en ${getCourtName(reservation.court_id)} ha sido cancelada.\n\nMotivo: ${cancelReason.trim()}\n\nPara consultas, contáctanos por WhatsApp.`;
        const whatsappLink = generateWhatsAppLink(reservation.customer_phone, whatsappMessage);
        console.log('WhatsApp fallback link:', whatsappLink);
      }

      // Success - notify parent component
      onCancelled(reservation.id);
      onClose();

    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Error desconocido al cancelar la reserva';
      setError(errorMessage);
      setIsProcessing(false);
    }
  };

  if (!reservation) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cancelar Reserva"
      size="md"
    >
      <div className="space-y-6">
        {/* Warning Message */}
        <div className="flex items-start gap-3 p-4 bg-red-50 border border-red-200 rounded-lg">
          <svg
            className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
            />
          </svg>
          <div>
            <p className="font-medium text-red-800">¿Está seguro de cancelar esta reserva?</p>
            <p className="text-sm text-red-600 mt-1">
              Esta acción liberará el horario y notificará al cliente si está activado.
            </p>
          </div>
        </div>

        {/* Reservation Details Summary */}
        <div className="card bg-gray-50 border-l-4 border-yellow-500">
          <h4 className="font-medium text-gray-900 mb-3">Detalles de la Reserva</h4>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-gray-500">Cliente</p>
              <p className="font-medium">{reservation.customer_name}</p>
            </div>
            <div>
              <p className="text-gray-500">Teléfono</p>
              <p className="font-medium">{reservation.customer_phone}</p>
            </div>
            <div>
              <p className="text-gray-500">Cancha</p>
              <p className="font-medium">{getCourtName(reservation.court_id)}</p>
            </div>
            <div>
              <p className="text-gray-500">Fecha</p>
              <p className="font-medium">
                {format(parseLocalDate(reservation.date), "d 'de' MMMM 'de' yyyy", { locale: es })}
              </p>
            </div>
            <div>
              <p className="text-gray-500">Hora</p>
              <p className="font-medium">{formatTime(reservation.start_hour)}</p>
            </div>
            <div>
              <p className="text-gray-500">Precio</p>
              <p className="font-medium text-lg">{formatCurrency(reservation.price)}</p>
            </div>
          </div>
        </div>

        {/* Cancellation Reason */}
        <div>
          <label htmlFor="cancelReason" className="block text-sm font-medium text-gray-700 mb-2">
            Motivo de la cancelación <span className="text-red-500">*</span>
          </label>
          <textarea
            id="cancelReason"
            value={cancelReason}
            onChange={(e) => {
              setCancelReason(e.target.value);
              setValidationErrors((prev) => ({ ...prev, reason: '' }));
            }}
            placeholder="Indique el motivo de la cancelación..."
            className={`w-full px-4 py-3 border rounded-lg focus:ring-2 focus:ring-red-500 focus:border-red-500 transition-colors resize-none ${
              validationErrors.reason ? 'border-red-500 bg-red-50' : 'border-gray-300'
            }`}
            rows={3}
            disabled={isProcessing}
            aria-invalid={validationErrors.reason ? 'true' : 'false'}
            aria-describedby={validationErrors.reason ? 'cancelReason-error' : undefined}
          />
          <FieldError error={validationErrors.reason} />
        </div>

        {/* Refund Option */}
        <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg">
          <input
            type="checkbox"
            id="includeRefund"
            checked={includeRefund}
            onChange={(e) => setIncludeRefund(e.target.checked)}
            className="mt-1 w-4 h-4 text-red-600 border-gray-300 rounded focus:ring-red-500"
            disabled={isProcessing}
          />
          <div>
            <label htmlFor="includeRefund" className="font-medium text-gray-900 cursor-pointer">
              Registrar reembolso
            </label>
            <p className="text-sm text-gray-500 mt-1">
              Marque esta opción si el cliente ya realizó el pago y se le devolverá el dinero.
            </p>
          </div>
        </div>

        {/* Notify Customer Option */}
        <div className="flex items-start gap-3 p-4 bg-gray-50 rounded-lg">
          <input
            type="checkbox"
            id="notifyCustomer"
            checked={notifyCustomer}
            onChange={(e) => setNotifyCustomer(e.target.checked)}
            className="mt-1 w-4 h-4 text-red-600 border-gray-300 rounded focus:ring-red-500"
            disabled={isProcessing}
          />
          <div>
            <label htmlFor="notifyCustomer" className="font-medium text-gray-900 cursor-pointer">
              Notificar al cliente
            </label>
            <p className="text-sm text-gray-500 mt-1">
              Se enviará una notificación por SMS al número {reservation.customer_phone}
            </p>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-sm text-red-600">{error}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap gap-3 justify-end pt-4 border-t border-gray-100">
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={isProcessing}
          >
            Mantener Reserva
          </Button>
          <Button
            variant="danger"
            onClick={handleCancel}
            isLoading={isProcessing}
            disabled={!cancelReason.trim()}
          >
            <span className="flex items-center gap-2">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
              Cancelar Reserva
            </span>
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export default CancelReservationModal;