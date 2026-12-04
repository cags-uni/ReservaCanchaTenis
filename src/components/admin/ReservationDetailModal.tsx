import React, { useState, useEffect } from 'react';
import Modal, { ModalSize } from '../common/Modal';
import Button from '../common/Button';
import type { Reservation, ReservationStatus, PaymentStatus, AuditLogEntry } from '@/types';
import { ReservationStatus as ReservationStatusEnum } from '@/types';
import { supabase } from '@/lib/supabase';
import CancelReservationModal from './CancelReservationModal';
import PhoneField from '../common/PhoneField';
import WhatsAppButton from '../common/WhatsAppButton';
import {
  createReservationConfirmationMessage,
  createReservationContactMessage,
} from '@/lib/whatsappUtils';
import { formatDateToDD_MM_AAAA, parseLocalDate } from '@/lib/dateUtils';
import {
  DEFAULT_COUNTRY_ISO,
  buildInternationalPhone,
  splitInternationalPhone,
  validateLocalNumber,
} from '@/lib/phone';

/** Stored phone -> editable { iso, number }. Unknown formats are kept as typed. */
const toPhoneValue = (stored: string) =>
  splitInternationalPhone(stored) ?? {
    iso: DEFAULT_COUNTRY_ISO,
    number: stored.replace(/\D/g, ''),
  };

// Status display configuration
const statusConfig: Record<ReservationStatus, { label: string; className: string }> = {
  pending_confirmation: { label: 'Pendiente', className: 'badge-pending' },
  confirmed: { label: 'Confirmada', className: 'badge-confirmed' },
  rejected: { label: 'Rechazada', className: 'badge-blocked' },
  paid: { label: 'Pagada', className: 'badge-paid' },
};

// Payment status display configuration
const paymentStatusConfig: Record<PaymentStatus, { label: string; className: string }> = {
  pending: { label: 'Pendiente', className: 'badge-pending' },
  voucher_received: { label: 'Comprobante Recibido', className: 'badge-confirmed' },
  paid: { label: 'Pagada', className: 'badge-paid' },
  rejected: { label: 'Rechazada', className: 'badge-blocked' },
  refunded: { label: 'Reembolsada', className: 'badge-blocked' },
};

interface ReservationDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  reservation: Reservation | null;
  /** @deprecated Use onStatusChange instead */
  onApprove?: () => void;
  /** @deprecated Use onStatusChange instead */
  onReject?: () => void;
  onStatusChange?: (reservationId: string, status: ReservationStatus, reason?: string) => void;
  onCustomerInfoChange?: (reservationId: string, customerName: string, customerPhone: string) => void;
  onRefresh?: () => void;
}

const ReservationDetailModal: React.FC<ReservationDetailModalProps> = ({
  isOpen,
  onClose,
  reservation,
  onApprove,
  onReject,
  onStatusChange,
  onCustomerInfoChange,
  onRefresh,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState(toPhoneValue(''));
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [activeTab, setActiveTab] = useState<'details' | 'activity'>('details');
  const [voucherZoom, setVoucherZoom] = useState(false);

  // Initialize edit fields when reservation changes
  useEffect(() => {
    if (reservation) {
      setEditName(reservation.customer_name);
      setEditPhone(toPhoneValue(reservation.customer_phone));
      setPhoneError(null);
      setShowCancelConfirm(false);
      setShowCancelModal(false);
      loadAuditLogs(reservation.id);
    }
  }, [reservation]);

  // Load audit logs for the reservation
  const loadAuditLogs = async (reservationId: string) => {
    setLoadingLogs(true);
    try {
      const { data, error } = await supabase
        .from('reservation_audit_log')
        .select('*')
        .eq('reservation_id', reservationId)
        .order('created_at', { ascending: false });

      if (!error && data) {
        setAuditLogs(data as AuditLogEntry[]);
      }
    } catch (err) {
      console.error('Error loading audit logs:', err);
    } finally {
      setLoadingLogs(false);
    }
  };

  // Handle confirm reservation
  const handleConfirm = () => {
    if (reservation) {
      if (onApprove) {
        onApprove();
      }
      if (onStatusChange) {
        onStatusChange(reservation.id, ReservationStatusEnum.CONFIRMED);
      }
    }
  };

  // Handle reservation cancellation completed
  const handleCancellationComplete = (reservationId: string) => {
    // Refresh audit logs
    loadAuditLogs(reservationId);
    // Refresh parent component data
    if (onRefresh) {
      onRefresh();
    }
    // Trigger any external callback
    if (onReject) {
      onReject();
    }
    if (onStatusChange) {
      onStatusChange(reservationId, ReservationStatusEnum.REJECTED);
    }
  };

  // Handle save customer info
  const handleSaveCustomerInfo = () => {
    if (!reservation || !onCustomerInfoChange || !editName.trim()) return;

    const error = validateLocalNumber(editPhone.iso, editPhone.number);
    if (error) {
      setPhoneError(error);
      return;
    }

    onCustomerInfoChange(
      reservation.id,
      editName.trim(),
      buildInternationalPhone(editPhone.iso, editPhone.number)
    );
    setPhoneError(null);
    setIsEditing(false);
  };

  // Handle download voucher
  const handleDownloadVoucher = () => {
    if (reservation?.voucher_url) {
      const link = document.createElement('a');
      link.href = reservation.voucher_url;
      link.download = `comprobante-${reservation.id}.jpg`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  // Format time display
  const formatTime = (hour: number) => {
    return `${hour.toString().padStart(2, '0')}:00 - ${(hour + 1).toString().padStart(2, '0')}:00`;
  };

  // Format currency
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('es-PE', {
      style: 'currency',
      currency: 'PEN',
    }).format(amount);
  };

  // Get status config
  const getStatusConfig = (status: ReservationStatus) => statusConfig[status];
  const getPaymentStatusConfig = (status: PaymentStatus) => paymentStatusConfig[status];

  if (!reservation) return null;

  const statusCfg = getStatusConfig(reservation.status);
  const paymentStatusCfg = getPaymentStatusConfig(reservation.payment_status);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Detalles de Reserva"
      size="lg"
    >
      {/* Tab Navigation */}
      <div className="flex border-b border-gray-200 mb-4">
        <button
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'details'
              ? 'border-green-600 text-green-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
          onClick={() => setActiveTab('details')}
        >
          Información
        </button>
        <button
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === 'activity'
              ? 'border-green-600 text-green-600'
              : 'border-transparent text-gray-500 hover:text-gray-700'
          }`}
          onClick={() => setActiveTab('activity')}
        >
          Actividad ({auditLogs.length})
        </button>
      </div>

      {activeTab === 'details' ? (
        <div className="space-y-6">
          {/* Status and Payment Status */}
          <div className="flex flex-wrap gap-3">
            <span className={`badge ${statusCfg.className}`}>
              {statusCfg.label}
            </span>
            <span className={`badge ${paymentStatusCfg.className}`}>
              {paymentStatusCfg.label}
            </span>
          </div>

          {/* Customer Info Section */}
          <div className="card bg-gray-50">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-md font-semibold text-gray-900">Datos del Cliente</h4>
              {!isEditing ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsEditing(true)}
                >
                  Editar
                </Button>
              ) : (
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setIsEditing(false);
                      setEditName(reservation.customer_name);
                      setEditPhone(toPhoneValue(reservation.customer_phone));
                      setPhoneError(null);
                    }}
                  >
                    Cancelar
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSaveCustomerInfo}
                  >
                    Guardar
                  </Button>
                </div>
              )}
            </div>

            {isEditing ? (
              <div className="space-y-3">
                <div>
                  <label className="label">Nombre</label>
                  <input
                    type="text"
                    className="input"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Nombre del cliente"
                  />
                </div>
                <div>
                  <label htmlFor="editPhone" className="label">N&uacute;mero de WhatsApp</label>
                  <PhoneField
                    id="editPhone"
                    variant="admin"
                    value={editPhone}
                    onChange={(value) => {
                      setEditPhone(value);
                      setPhoneError(null);
                    }}
                    error={phoneError}
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-gray-500">Nombre</p>
                  <p className="font-medium">{reservation.customer_name}</p>
                </div>
                <div>
                  <p className="text-gray-500">Teléfono</p>
                  <p className="font-medium">{reservation.customer_phone}</p>
                  <WhatsAppButton
                    className="mt-2"
                    phone={reservation.customer_phone}
                    recipientName={reservation.customer_name}
                    message={
                      reservation.status === ReservationStatusEnum.CONFIRMED ||
                      reservation.status === ReservationStatusEnum.PAID
                        ? createReservationConfirmationMessage(
                            reservation.customer_name,
                            `Cancha ${reservation.court_id}`,
                            formatDateToDD_MM_AAAA(reservation.date),
                            reservation.start_hour,
                            reservation.price
                          )
                        : createReservationContactMessage(
                            reservation.customer_name,
                            `Cancha ${reservation.court_id}`,
                            formatDateToDD_MM_AAAA(reservation.date),
                            reservation.start_hour
                          )
                    }
                  />
                </div>
              </div>
            )}
          </div>

          {/* Reservation Info Section */}
          <div className="card bg-gray-50">
            <h4 className="text-md font-semibold text-gray-900 mb-3">Detalles de la Reserva</h4>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-gray-500">Fecha</p>
                <p className="font-medium">
                  {parseLocalDate(reservation.date).toLocaleDateString('es-PE', {
                    weekday: 'long',
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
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
              <div>
                <p className="text-gray-500">ID Reserva</p>
                <p className="font-medium text-xs text-gray-600 truncate">{reservation.id}</p>
              </div>
            </div>
          </div>

          {/* Voucher Section */}
          {reservation.voucher_url && (
            <div className="card bg-gray-50">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-md font-semibold text-gray-900">Comprobante de Pago</h4>
                <div className="flex gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setVoucherZoom(true)}
                  >
                    Ver
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleDownloadVoucher}
                  >
                    Descargar
                  </Button>
                </div>
              </div>
              <div className="bg-gray-200 rounded-lg p-4 text-center">
                <p className="text-sm text-gray-600">
                  Comprobante cargado ✓
                </p>
              </div>
            </div>
          )}

          {/* Timestamps */}
          <div className="text-xs text-gray-500 pt-2 border-t">
            <p>Creado: {new Date(reservation.created_at).toLocaleString('es-PE')}</p>
            <p>Última actualización: {new Date(reservation.updated_at).toLocaleString('es-PE')}</p>
          </div>
        </div>
      ) : (
        /* Activity Log Tab */
        <div className="space-y-4">
          {loadingLogs ? (
            <div className="text-center py-8 text-gray-500">
              Cargando historial...
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="card text-center text-gray-500 py-8">
              No hay registros de actividad para esta reserva
            </div>
          ) : (
            <div className="space-y-3">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="card bg-gray-50 border-l-4 border-green-500"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-medium text-sm">
                        {log.action.replace(/_/g, ' ')}
                      </p>
                      {log.reason && (
                        <p className="text-xs text-gray-600 mt-1">
                          Motivo: {log.reason}
                        </p>
                      )}
                      {log.new_value && (
                        <div className="text-xs text-gray-500 mt-2">
                          {Object.entries(log.new_value).map(([key, value]) => (
                            <p key={key}>
                              {key}: {String(value)}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-gray-500 text-right">
                      <p>{new Date(log.created_at).toLocaleDateString('es-PE')}</p>
                      <p>{new Date(log.created_at).toLocaleTimeString('es-PE')}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Footer Actions */}
      <div className="flex flex-wrap gap-2 justify-end pt-4 border-t border-gray-100 mt-4">
        {reservation.status === 'pending_confirmation' && (
          <>
            <Button variant="danger" onClick={() => setShowCancelModal(true)}>
              Cancelar
            </Button>
            <Button variant="primary" onClick={handleConfirm}>
              Confirmar
            </Button>
          </>
        )}
        {reservation.status === 'rejected' && (
          <Button variant="primary" onClick={handleConfirm}>
            Re-abrir Reserva
          </Button>
        )}
      </div>

      {/* Cancel Reservation Modal */}
      <CancelReservationModal
        isOpen={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        reservation={reservation}
        onCancelled={handleCancellationComplete}
      />

      {/* Voucher Zoom Modal */}
      {voucherZoom && reservation.voucher_url && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setVoucherZoom(false)}
        >
          <div className="relative max-w-4xl max-h-[90vh]">
            <button
              className="absolute -top-10 right-0 text-white hover:text-gray-300"
              onClick={() => setVoucherZoom(false)}
            >
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <img
              src={reservation.voucher_url}
              alt="Comprobante de pago"
              className="max-w-full max-h-[85vh] object-contain rounded-lg"
              onClick={(e) => e.stopPropagation()}
            />
          </div>
        </div>
      )}
    </Modal>
  );
};

export default ReservationDetailModal;