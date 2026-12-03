import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { PaymentStatus } from '@/types';
import { formatPriceToPEN } from '@/lib/currencyUtils';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Button, Modal, Card, Alert } from '@/components';
import { Skeleton, SkeletonList } from '@/components';
import { createAuditLog, getCurrentAdminUser } from '@/api/auditLog';
import { confirmPayment, rejectPayment } from '@/api/reservation';
import type { Reservation } from '@/types';

interface PendingRequestsProps {
  onRefresh?: () => void;
}

interface RejectReason {
  reservationId: string;
  reason: string;
}

// Skeleton for loading state
const RequestCardSkeleton: React.FC = () => (
  <Card className="overflow-hidden">
    <div className="p-4">
      <div className="flex justify-between items-start mb-3">
        <div className="flex items-center gap-3">
          <Skeleton variant="circular" width={40} height={40} />
          <div>
            <Skeleton width={120} height={16} className="mb-1" />
            <Skeleton width={80} height={12} />
          </div>
        </div>
        <Skeleton variant="rectangular" width={100} height={24} className="rounded-full" />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i}>
            <Skeleton width={60} height={10} className="mb-1" />
            <Skeleton width={80} height={14} />
          </div>
        ))}
      </div>
      <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
        <Skeleton variant="rectangular" width={80} height={36} className="rounded-lg" />
        <Skeleton variant="rectangular" width={100} height={36} className="rounded-lg" />
      </div>
    </div>
  </Card>
);

const PendingRequests: React.FC<PendingRequestsProps> = ({ onRefresh }) => {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDate, setFilterDate] = useState<string>('');
  const [selectedVoucher, setSelectedVoucher] = useState<string | null>(null);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const fetchPendingRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('reservations')
        .select('*')
        .eq('payment_status', PaymentStatus.VOUCHER_RECEIVED)
        .order('created_at', { ascending: false });

      if (fetchError) throw new Error(fetchError.message);
      setReservations((data ?? []) as Reservation[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar solicitudes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchPendingRequests();
  }, [fetchPendingRequests]);

  const filteredReservations = useMemo(() => {
    return reservations.filter((reservation) => {
      // Filter by search term (customer name or phone)
      const matchesSearch =
        !searchTerm ||
        reservation.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        reservation.customer_phone.includes(searchTerm);

      // Filter by date
      const matchesDate = !filterDate || reservation.date === filterDate;

      return matchesSearch && matchesDate;
    });
  }, [reservations, searchTerm, filterDate]);

  const handleApprove = async (reservation: Reservation) => {
    setProcessingId(reservation.id);
    try {
      // Use the API function with audit logging
      const result = await confirmPayment(reservation.id);

      if (!result.success) {
        throw new Error(result.error || 'Error al aprobar la solicitud');
      }

      await fetchPendingRequests();
      onRefresh?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al aprobar la solicitud');
    } finally {
      setProcessingId(null);
    }
  };

  const openRejectModal = (reservationId: string) => {
    setRejectingId(reservationId);
    setRejectReason('');
    setRejectModalOpen(true);
  };

  const handleReject = async () => {
    if (!rejectingId || !rejectReason.trim()) return;

    setProcessingId(rejectingId);
    setRejectModalOpen(false);

    try {
      // Use the API function with audit logging
      const result = await rejectPayment(rejectingId, rejectReason);

      if (!result.success) {
        throw new Error(result.error || 'Error al rechazar la solicitud');
      }

      await fetchPendingRequests();
      onRefresh?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al rechazar la solicitud');
    } finally {
      setProcessingId(null);
      setRejectingId(null);
    }
  };

  const getCourtName = (courtId: number): string => {
    return courtId === 1 ? 'Cancha 1' : 'Cancha 2';
  };

  const formatTime = (hour: number): string => {
    return `${hour.toString().padStart(2, '0')}:00`;
  };

  // Loading state
  if (loading && reservations.length === 0) {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-gray-900">Solicitudes Pendientes</h2>

        {/* Filters skeleton */}
        <div className="flex flex-col sm:flex-row gap-4">
          <Skeleton width="100%" height={40} className="rounded-lg" />
          <Skeleton width="100%" height={40} className="rounded-lg" />
        </div>

        {/* Cards skeleton */}
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <RequestCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-semibold text-gray-900">Solicitudes Pendientes</h2>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <label htmlFor="search" className="sr-only">
            Buscar por cliente
          </label>
          <input
            id="search"
            type="text"
            placeholder="Buscar por nombre o teléfono..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
          />
        </div>
        <div>
          <label htmlFor="dateFilter" className="sr-only">
            Filtrar por fecha
          </label>
          <input
            id="dateFilter"
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
          />
        </div>
      </div>

      {error && (
        <Alert type="error" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {filteredReservations.length === 0 ? (
        <Card className="text-center py-8">
          <p className="text-gray-500">
            {loading
              ? 'Cargando...'
              : reservations.length === 0
              ? 'No hay solicitudes pendientes de pago'
              : 'No se encontraron solicitudes con los filtros aplicados'}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredReservations.map((reservation) => (
            <Card key={reservation.id} className="overflow-hidden">
              <div className="p-4">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900">
                      {reservation.customer_name}
                    </h3>
                    <p className="text-sm text-gray-600">{reservation.customer_phone}</p>
                  </div>
                  <span className="px-3 py-1 text-sm font-medium text-yellow-700 bg-yellow-100 rounded-full">
                    Esperando confirmación
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Cancha</p>
                    <p className="font-medium">{getCourtName(reservation.court_id)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Fecha</p>
                    <p className="font-medium">
                      {format(new Date(reservation.date), "d 'de' MMMM 'de' yyyy", { locale: es })}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Hora</p>
                    <p className="font-medium">{formatTime(reservation.start_hour)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 uppercase">Precio</p>
                    <p className="font-medium text-green-700">
                      {formatPriceToPEN(reservation.price)}
                    </p>
                  </div>
                </div>

                {reservation.voucher_url && (
                  <div className="mb-3">
                    <p className="text-xs text-gray-500 uppercase mb-1">Comprobante</p>
                    <button
                      onClick={() => setSelectedVoucher(reservation.voucher_url)}
                      className="relative w-24 h-16 rounded-lg overflow-hidden border border-gray-200 hover:ring-2 hover:ring-green-500 transition-all"
                    >
                      <img
                        src={reservation.voucher_url}
                        alt="Comprobante de pago"
                        className="w-full h-full object-cover"
                      />
                    </button>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-3 border-t border-gray-100">
                  <Button
                    variant="outline"
                    onClick={() => openRejectModal(reservation.id)}
                    disabled={processingId === reservation.id}
                  >
                    Rechazar
                  </Button>
                  <Button
                    variant="primary"
                    onClick={() => handleApprove(reservation)}
                    isLoading={processingId === reservation.id}
                  >
                    Aprobar Pago
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Voucher Zoom Modal */}
      <Modal
        isOpen={!!selectedVoucher}
        onClose={() => setSelectedVoucher(null)}
        title="Comprobante de Pago"
        size="lg"
      >
        {selectedVoucher && (
          <div className="flex justify-center">
            <img
              src={selectedVoucher}
              alt="Comprobante de pago"
              className="max-w-full max-h-[70vh] rounded-lg"
            />
          </div>
        )}
        <div className="flex justify-center mt-4">
          <Button variant="outline" onClick={() => setSelectedVoucher(null)}>
            Cerrar
          </Button>
        </div>
      </Modal>

      {/* Reject Confirmation Modal */}
      <Modal
        isOpen={rejectModalOpen}
        onClose={() => setRejectModalOpen(false)}
        title="Rechazar Solicitud"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejectModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              onClick={handleReject}
              disabled={!rejectReason.trim() || processingId === rejectingId}
            >
              Rechazar
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-gray-600">
            ¿Está seguro de que desea rechazar esta solicitud? Esta acción no se puede deshacer.
          </p>
          <div>
            <label htmlFor="rejectReason" className="block text-sm font-medium text-gray-700 mb-1">
              Motivo del rechazo *
            </label>
            <textarea
              id="rejectReason"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ingrese el motivo del rechazo..."
              rows={3}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
              disabled={processingId === rejectingId}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default PendingRequests;