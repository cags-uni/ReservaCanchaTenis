import React, { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useUserReservations } from '@/hooks';
import { supabase } from '@/lib/supabase';
import { EmptyState, Spinner, Alert, Modal, Skeleton, Card } from '@/components';
import {
  formatDateToDD_MM_AAAA,
  formatTimeSlotRange,
  getDayName,
} from '@/lib/dateUtils';
import { formatPriceToPEN } from '@/lib/currencyUtils';
import type { Reservation } from '@/types';
import { ReservationStatus, PaymentStatus } from '@/types';

// Filter type for reservations
type ReservationFilter = 'all' | 'upcoming' | 'past' | 'cancelled';

// Reservation card component
interface ReservationCardProps {
  reservation: Reservation;
  onViewDetails: (reservation: Reservation) => void;
  onCancel: (reservation: Reservation) => void;
}

const ReservationCard: React.FC<ReservationCardProps> = ({
  reservation,
  onViewDetails,
  onCancel,
}) => {
  const today = new Date();
  const now = new Date().getHours();
  const reservationDate = new Date(reservation.date + 'T00:00:00');

  const isPast =
    reservationDate < today ||
    (reservationDate.getTime() === today.getTime() &&
      reservation.start_hour <= now);

  const canCancel =
    !isPast && reservation.status !== ReservationStatus.REJECTED;

  const courtName = reservation.court_id === 1 ? 'Cancha 1' : 'Cancha 2';
  const dayName = getDayName(reservationDate);
  const formattedDate = `${dayName.charAt(0).toUpperCase() + dayName.slice(1)} ${formatDateToDD_MM_AAAA(reservation.date)}`;

  // Status badge configuration
  const getStatusConfig = () => {
    switch (reservation.status) {
      case ReservationStatus.CONFIRMED:
      case ReservationStatus.PAID:
        return { label: 'Confirmado', bg: 'bg-green-100', text: 'text-green-800', icon: '✓' };
      case ReservationStatus.PENDING_CONFIRMATION:
        return { label: 'Pendiente de pago', bg: 'bg-yellow-100', text: 'text-yellow-800', icon: '⏳' };
      case ReservationStatus.REJECTED:
        return { label: 'Cancelado', bg: 'bg-red-100', text: 'text-red-800', icon: '✕' };
      default:
        return { label: reservation.status, bg: 'bg-gray-100', text: 'text-gray-800', icon: '?' };
    }
  };

  const statusConfig = getStatusConfig();

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 hover:shadow-md transition-shadow">
      {/* Header with court and status */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="w-5 h-5 text-green-600"
            >
              <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z" />
              <path d="M12.5 7H11v6l5.25 3.15.75-1.23-4.5-2.67z" />
            </svg>
          </div>
          <div>
            <h3 className="font-semibold text-gray-900">{courtName}</h3>
            <p className="text-sm text-gray-500">Cancha de tenis</p>
          </div>
        </div>
        <span className={`px-2 py-1 rounded-full text-xs font-medium flex items-center gap-1 ${statusConfig.bg} ${statusConfig.text}`}>
          <span>{statusConfig.icon}</span>
          {statusConfig.label}
        </span>
      </div>

      {/* Date and time */}
      <div className="flex items-center gap-2 mb-3 text-gray-600">
        <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
        <span className="text-sm">{formattedDate} - {formatTimeSlotRange(reservation.start_hour)}</span>
      </div>

      {/* Price */}
      <div className="flex items-center justify-between mb-4">
        <span className="text-lg font-bold text-gray-900">{formatPriceToPEN(reservation.price)}</span>
        <span className={`text-xs px-2 py-1 rounded-full ${
          reservation.payment_status === PaymentStatus.PAID
            ? 'bg-green-50 text-green-700'
            : reservation.payment_status === PaymentStatus.VOUCHER_RECEIVED
            ? 'bg-blue-50 text-blue-700'
            : 'bg-gray-100 text-gray-600'
        }`}>
          {reservation.payment_status === PaymentStatus.PAID
            ? 'Pagado'
            : reservation.payment_status === PaymentStatus.VOUCHER_RECEIVED
            ? 'Voucher enviado'
            : 'Pendiente de pago'}
        </span>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={() => onViewDetails(reservation)}
          className="flex-1 py-2 px-4 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
        >
          Ver detalle
        </button>
        {canCancel && (
          <button
            onClick={() => onCancel(reservation)}
            className="flex-1 py-2 px-4 text-sm font-medium text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
          >
            Cancelar
          </button>
        )}
      </div>
    </div>
  );
};

// Reservation detail modal component
interface ReservationDetailModalProps {
  reservation: Reservation | null;
  isOpen: boolean;
  onClose: () => void;
}

const ReservationDetailModal: React.FC<ReservationDetailModalProps> = ({
  reservation,
  isOpen,
  onClose,
}) => {
  if (!reservation) return null;

  const courtName = reservation.court_id === 1 ? 'Cancha 1' : 'Cancha 2';
  const dateObj = new Date(reservation.date + 'T00:00:00');
  const dayName = getDayName(dateObj);
  const formattedDate = `${dayName.charAt(0).toUpperCase() + dayName.slice(1)} ${formatDateToDD_MM_AAAA(reservation.date)}`;

  const getStatusLabel = () => {
    switch (reservation.status) {
      case ReservationStatus.CONFIRMED: return 'Confirmado';
      case ReservationStatus.PENDING_CONFIRMATION: return 'Pendiente de pago';
      case ReservationStatus.REJECTED: return 'Cancelado';
      case ReservationStatus.PAID: return 'Pagado';
      default: return reservation.status;
    }
  };

  const getPaymentStatusLabel = () => {
    switch (reservation.payment_status) {
      case PaymentStatus.PAID: return 'Pagado';
      case PaymentStatus.VOUCHER_RECEIVED: return 'Voucher recibido';
      case PaymentStatus.REJECTED: return 'Pago rechazado';
      case PaymentStatus.REFUNDED: return 'Reembolsado';
      default: return 'Pendiente de pago';
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Detalle de Reserva"
      size="md"
    >
      <div className="space-y-4">
        {/* Court */}
        <div className="flex items-center gap-3 pb-3 border-b border-gray-100">
          <div className="w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="currentColor"
              className="w-6 h-6 text-green-600"
            >
              <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8z" />
              <path d="M12.5 7H11v6l5.25 3.15.75-1.23-4.5-2.67z" />
            </svg>
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900">{courtName}</h3>
            <p className="text-sm text-gray-500">Cancha de tenis</p>
          </div>
        </div>

        {/* Date and time */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-500 w-24">Fecha:</span>
            <span className="text-gray-900">{formattedDate}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-500 w-24">Hora:</span>
            <span className="text-gray-900">{formatTimeSlotRange(reservation.start_hour)}</span>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-gray-500 w-24">Precio:</span>
            <span className="font-semibold text-green-600">{formatPriceToPEN(reservation.price)}</span>
          </div>
        </div>

        {/* Status */}
        <div className="bg-gray-50 rounded-lg p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Estado:</span>
            <span className="text-sm font-medium text-gray-900">{getStatusLabel()}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-gray-500">Pago:</span>
            <span className="text-sm font-medium text-gray-900">{getPaymentStatusLabel()}</span>
          </div>
        </div>

        {/* Customer info */}
        <div className="border-t border-gray-100 pt-3">
          <h4 className="text-sm font-medium text-gray-700 mb-2">Datos del cliente</h4>
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-500 w-20">Nombre:</span>
              <span className="text-gray-900">{reservation.customer_name}</span>
            </div>
            <div className="flex items-center gap-2 text-sm">
              <span className="text-gray-500 w-20">Teléfono:</span>
              <span className="text-gray-900">{reservation.customer_phone}</span>
            </div>
          </div>
        </div>

        {/* Voucher image if available */}
        {reservation.voucher_url && (
          <div className="border-t border-gray-100 pt-3">
            <h4 className="text-sm font-medium text-gray-700 mb-2">Voucher de pago</h4>
            <a
              href={reservation.voucher_url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 text-sm text-green-600 hover:text-green-700"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
              Ver voucher
            </a>
          </div>
        )}

        {/* Created date */}
        <div className="text-xs text-gray-400 pt-2 border-t border-gray-100">
          Reserva creada el {formatDateToDD_MM_AAAA(reservation.created_at)}
        </div>
      </div>
    </Modal>
  );
};

// Cancel confirmation modal component
interface CancelConfirmationModalProps {
  reservation: Reservation | null;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isCancelling: boolean;
}

const CancelConfirmationModal: React.FC<CancelConfirmationModalProps> = ({
  reservation,
  isOpen,
  onClose,
  onConfirm,
  isCancelling,
}) => {
  if (!reservation) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Cancelar Reserva"
      size="sm"
      footer={
        <div className="flex gap-3">
          <button
            onClick={onClose}
            disabled={isCancelling}
            className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            No, mantener
          </button>
          <button
            onClick={onConfirm}
            disabled={isCancelling}
            className="px-4 py-2 text-sm font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 flex items-center gap-2"
          >
            {isCancelling ? (
              <>
                <Spinner size="sm" className="text-white" />
                Cancelando...
              </>
            ) : (
              'Sí, cancelar'
            )}
          </button>
        </div>
      }
    >
      <div className="text-center">
        <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-red-100 flex items-center justify-center">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            className="w-6 h-6 text-red-600"
          >
            <path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25zM12.75 6a.75.75 0 00-1.5 0v6c0 .414.336.75.75.75h4.5a.75.75 0 000-1.5h-3.75V6z" clipRule="evenodd" />
          </svg>
        </div>
        <p className="text-gray-700 mb-2">
          ¿Estás seguro de que deseas cancelar esta reserva?
        </p>
        <p className="text-sm text-gray-500">
          {new Date(reservation.date + 'T00:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' })} - {formatTimeSlotRange(reservation.start_hour)}
        </p>
      </div>
    </Modal>
  );
};

// Skeleton for reservation card
const ReservationCardSkeleton: React.FC = () => (
  <Card className="p-4">
    <div className="flex items-start justify-between mb-3">
      <div className="flex items-center gap-3">
        <Skeleton variant="circular" width={40} height={40} />
        <div>
          <Skeleton width={80} height={16} className="mb-1" />
          <Skeleton width={60} height={12} />
        </div>
      </div>
      <Skeleton variant="rectangular" width={80} height={24} className="rounded-full" />
    </div>
    <div className="flex items-center gap-2 mb-3">
      <Skeleton width={20} height={16} />
      <Skeleton width={140} height={14} />
    </div>
    <div className="flex items-center justify-between mb-4">
      <Skeleton width={60} height={20} />
      <Skeleton variant="rectangular" width={80} height={20} className="rounded-full" />
    </div>
    <div className="flex gap-2">
      <Skeleton variant="rectangular" width="50%" height={36} className="rounded-lg" />
      <Skeleton variant="rectangular" width="50%" height={36} className="rounded-lg" />
    </div>
  </Card>
);

// Main MyReservationsPage component
const MyReservationsPage: React.FC = () => {
  const {
    reservations,
    upcomingReservations,
    pastReservations,
    loading,
    error,
    refresh,
    upcomingCount,
    pastCount,
  } = useUserReservations({ enableRealtime: true });

  const [filter, setFilter] = useState<ReservationFilter>('upcoming');
  const [selectedReservation, setSelectedReservation] = useState<Reservation | null>(null);
  const [cancelReservation, setCancelReservation] = useState<Reservation | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelSuccess, setCancelSuccess] = useState(false);

  // Cancel reservation
  const handleCancelReservation = useCallback(async () => {
    if (!cancelReservation) return;

    setIsCancelling(true);
    try {
      const { error: updateError } = await supabase
        .from('reservations')
        .update({
          status: 'cancelled' as ReservationStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', cancelReservation.id);

      if (updateError) {
        throw new Error(updateError.message);
      }

      setCancelSuccess(true);
      setCancelReservation(null);
      await refresh();
    } catch (err) {
      console.error('Error canceling reservation:', err);
    } finally {
      setIsCancelling(false);
    }
  }, [cancelReservation, refresh]);

  // Get filtered reservations based on current filter
  const filteredReservations = React.useMemo(() => {
    switch (filter) {
      case 'upcoming':
        return upcomingReservations;
      case 'past':
        return pastReservations;
      case 'cancelled':
        return reservations.filter(
          (r) => r.status === ReservationStatus.REJECTED
        );
      case 'all':
      default:
        return reservations;
    }
  }, [reservations, upcomingReservations, pastReservations, filter]);

  // Get counts for filter tabs
  const counts = React.useMemo(() => {
    return {
      all: reservations.length,
      upcoming: upcomingCount,
      past: pastCount,
      cancelled: reservations.filter(
        (r) => r.status === ReservationStatus.REJECTED
      ).length,
    };
  }, [reservations, upcomingCount, pastCount]);

  // Filter tab configuration
  const filterTabs: { key: ReservationFilter; label: string }[] = [
    { key: 'upcoming', label: 'Próximas' },
    { key: 'past', label: 'Pasadas' },
    { key: 'cancelled', label: 'Canceladas' },
  ];

  // Empty state messages based on filter
  const getEmptyStateConfig = () => {
    switch (filter) {
      case 'upcoming':
        return {
          icon: '📅',
          title: 'Sin reservas próximas',
          description: 'Aún no tienes reservas programadas. ¡Reserva tu cancha ahora!',
          actionLabel: 'Reservar Cancha',
        };
      case 'past':
        return {
          icon: '📋',
          title: 'Sin reservas pasadas',
          description: 'No tienes historial de reservas completadas.',
          actionLabel: undefined,
        };
      case 'cancelled':
        return {
          icon: '🚫',
          title: 'Sin reservas canceladas',
          description: 'No tienes reservas canceladas.',
          actionLabel: undefined,
        };
      case 'all':
      default:
        return {
          icon: '📋',
          title: 'Sin reservas',
          description: 'Aún no tienes ninguna reserva. ¡Reserva tu cancha ahora!',
          actionLabel: 'Reservar Cancha',
        };
    }
  };

  // Loading skeleton
  if (loading) {
    return (
      <div className="container-responsive py-4">
        <div className="flex items-center justify-between mb-4">
          <Skeleton width={150} height={32} />
          <Skeleton variant="rectangular" width={120} height={36} className="rounded-lg" />
        </div>
        <div className="flex gap-2 mb-4">
          {filterTabs.map((tab) => (
            <Skeleton
              key={tab.key}
              variant="rectangular"
              width={80}
              height={36}
              className="rounded-lg"
            />
          ))}
        </div>
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <ReservationCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="container-responsive py-4">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold text-gray-900">Mis Reservas</h1>
        <Link
          to="/calendar"
          className="flex items-center gap-1 px-3 py-2 text-sm font-medium text-white bg-green-600 rounded-lg hover:bg-green-700 transition-colors"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
          </svg>
          Nueva Reserva
        </Link>
      </div>

      {/* Error alert */}
      {error && (
        <Alert
          type="error"
          title="Error"
          className="mb-4"
        >
          {error}
        </Alert>
      )}

      {/* Success alert for cancellation */}
      {cancelSuccess && (
        <Alert
          type="success"
          title="Reserva cancelada"
          onDismiss={() => setCancelSuccess(false)}
          dismissible
          className="mb-4"
        >
          Tu reserva ha sido cancelada exitosamente.
        </Alert>
      )}

      {/* Filter tabs */}
      <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
        {filterTabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`
              flex-1 py-2 px-4 rounded-lg font-medium text-sm whitespace-nowrap transition-colors
              ${filter === tab.key
                ? 'bg-green-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }
            `}
          >
            {tab.label} ({counts[tab.key]})
          </button>
        ))}
      </div>

      {/* Content */}
      {filteredReservations.length === 0 ? (
        <EmptyState
          icon={getEmptyStateConfig().icon}
          title={getEmptyStateConfig().title}
          description={getEmptyStateConfig().description}
          actionLabel={getEmptyStateConfig().actionLabel}
          onAction={
            getEmptyStateConfig().actionLabel
              ? () => {}
              : undefined
          }
        />
      ) : (
        <>
          {/* Pull to refresh hint */}
          <p className="text-center text-xs text-gray-400 mb-4">
            Desliza hacia abajo para actualizar
          </p>

          {/* Reservations list */}
          <div className="space-y-3">
            {filteredReservations.map((reservation) => (
              <ReservationCard
                key={reservation.id}
                reservation={reservation}
                onViewDetails={setSelectedReservation}
                onCancel={setCancelReservation}
              />
            ))}
          </div>
        </>
      )}

      {/* Reservation detail modal */}
      <ReservationDetailModal
        reservation={selectedReservation}
        isOpen={!!selectedReservation}
        onClose={() => setSelectedReservation(null)}
      />

      {/* Cancel confirmation modal */}
      <CancelConfirmationModal
        reservation={cancelReservation}
        isOpen={!!cancelReservation}
        onClose={() => setCancelReservation(null)}
        onConfirm={handleCancelReservation}
        isCancelling={isCancelling}
      />
    </div>
  );
};

export default MyReservationsPage;