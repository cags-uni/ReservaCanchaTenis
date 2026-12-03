import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { PaymentStatus } from '@/types';
import { formatPriceToPEN } from '@/lib/currencyUtils';
import { format, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { Button, Modal, Card, Alert } from '@/components';
import { Skeleton } from '@/components';
import { confirmPayment, rejectPayment } from '@/api/reservation';
import { getCurrentAdminUser } from '@/api/auditLog';
import type { Reservation } from '@/types';

interface PaymentManagementProps {
  onRefresh?: () => void;
}

interface PaymentMethod {
  id: string;
  label: string;
  icon: string;
}

const PAYMENT_METHODS: PaymentMethod[] = [
  { id: 'yape', label: 'Yape', icon: '📱' },
  { id: 'plin', label: 'Plin', icon: '📲' },
  { id: 'bank_transfer', label: 'Transferencia Bancaria', icon: '🏦' },
  { id: 'cash', label: 'Efectivo', icon: '💵' },
  { id: 'unknown', label: 'No especificado', icon: '❓' },
];

const STATUS_LABELS: Record<PaymentStatus, { label: string; color: string }> = {
  [PaymentStatus.PENDING]: { label: 'Pendiente', color: 'bg-gray-100 text-gray-700' },
  [PaymentStatus.VOUCHER_RECEIVED]: { label: 'Voucher Recibido', color: 'bg-blue-100 text-blue-700' },
  [PaymentStatus.PAID]: { label: 'Pagado', color: 'bg-green-100 text-green-700' },
  [PaymentStatus.REJECTED]: { label: 'Rechazado', color: 'bg-red-100 text-red-700' },
  [PaymentStatus.REFUNDED]: { label: 'Reintegrado', color: 'bg-orange-100 text-orange-700' },
};

// Loading skeleton for table rows
const TableRowSkeleton: React.FC = () => (
  <tr className="hover:bg-gray-50">
    <td className="px-4 py-4">
      <div className="flex items-center gap-3">
        <Skeleton variant="circular" width={40} height={40} />
        <div>
          <Skeleton width={100} height={16} className="mb-1" />
          <Skeleton width={80} height={12} />
        </div>
      </div>
    </td>
    <td className="px-4 py-4">
      <Skeleton width={60} height={14} />
      <Skeleton width={100} height={12} className="mt-1" />
    </td>
    <td className="px-4 py-4">
      <Skeleton width={60} height={20} />
    </td>
    <td className="px-4 py-4">
      <Skeleton variant="rectangular" width={80} height={24} className="rounded-full" />
    </td>
    <td className="px-4 py-4">
      <Skeleton width={80} height={14} />
    </td>
    <td className="px-4 py-4">
      <Skeleton variant="rectangular" width={48} height={48} className="rounded-lg" />
    </td>
    <td className="px-4 py-4 text-right">
      <div className="flex justify-end gap-2">
        <Skeleton variant="rectangular" width={80} height={32} className="rounded-lg" />
        <Skeleton variant="rectangular" width={60} height={32} className="rounded-lg" />
      </div>
    </td>
  </tr>
);

const PaymentManagement: React.FC<PaymentManagementProps> = ({ onRefresh }) => {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedVoucher, setSelectedVoucher] = useState<string | null>(null);
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'all'>('all');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('all');
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>({
    start: format(subDays(new Date(), 30), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd'),
  });

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('reservations')
        .select('*')
        .gte('date', dateRange.start)
        .lte('date', dateRange.end)
        .order('created_at', { ascending: false });

      if (fetchError) throw new Error(fetchError.message);
      setReservations((data ?? []) as Reservation[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar pagos');
    } finally {
      setLoading(false);
    }
  }, [dateRange]);

  useEffect(() => {
    void fetchPayments();
  }, [fetchPayments]);

  const filteredReservations = useMemo(() => {
    return reservations.filter((reservation) => {
      // Filter by search term (customer name, phone, or ID)
      const matchesSearch =
        !searchTerm ||
        reservation.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        reservation.customer_phone.includes(searchTerm) ||
        reservation.id.toLowerCase().includes(searchTerm.toLowerCase());

      // Filter by payment status
      const matchesStatus =
        statusFilter === 'all' || reservation.payment_status === statusFilter;

      // Filter by payment method (inferred from voucher or notes)
      const matchesMethod =
        paymentMethodFilter === 'all' ||
        inferPaymentMethod(reservation) === paymentMethodFilter;

      return matchesSearch && matchesStatus && matchesMethod;
    });
  }, [reservations, searchTerm, statusFilter, paymentMethodFilter]);

  // Statistics
  const stats = useMemo(() => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const todayPayments = reservations.filter((r) => r.date === today && r.payment_status === PaymentStatus.PAID);
    const pendingConfirmations = reservations.filter(
      (r) => r.payment_status === PaymentStatus.VOUCHER_RECEIVED
    );

    return {
      totalCollectedToday: todayPayments.reduce((sum, r) => sum + r.price, 0),
      pendingConfirmations: pendingConfirmations.length,
      totalCollected: reservations
        .filter((r) => r.payment_status === PaymentStatus.PAID)
        .reduce((sum, r) => sum + r.price, 0),
    };
  }, [reservations]);

  const inferPaymentMethod = (_reservation: Reservation): string => {
    // In a real implementation, you might have a payment_method field
    // For now, we infer from voucher URL patterns or return 'unknown'
    return 'unknown';
  };

  const handleConfirmPayment = async (reservation: Reservation) => {
    setProcessingId(reservation.id);
    try {
      // Use the API function with audit logging
      const result = await confirmPayment(reservation.id);

      if (!result.success) {
        throw new Error(result.error || 'Error al confirmar el pago');
      }

      await fetchPayments();
      onRefresh?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al confirmar el pago');
    } finally {
      setProcessingId(null);
    }
  };

  const handleMarkAsReceived = async (reservation: Reservation) => {
    setProcessingId(reservation.id);
    try {
      const { id: adminUserId } = await getCurrentAdminUser();

      const { error: updateError } = await supabase
        .from('reservations')
        .update({
          payment_status: PaymentStatus.VOUCHER_RECEIVED,
          updated_at: new Date().toISOString(),
        })
        .eq('id', reservation.id);

      if (updateError) throw new Error(updateError.message);

      // Log the action
      await supabase.from('reservation_audit_log').insert([
        {
          reservation_id: reservation.id,
          user_id: adminUserId,
          action: 'PAYMENT_STATUS_CHANGED',
          old_value: { payment_status: reservation.payment_status },
          new_value: { payment_status: PaymentStatus.VOUCHER_RECEIVED },
          reason: 'Pago marcado como recibido manualmente',
        },
      ]);

      await fetchPayments();
      onRefresh?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al marcar como recibido');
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
        throw new Error(result.error || 'Error al rechazar el pago');
      }

      await fetchPayments();
      onRefresh?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al rechazar el pago');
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

  const exportToCSV = () => {
    const headers = ['ID', 'Cliente', 'Teléfono', 'Cancha', 'Fecha', 'Hora', 'Monto', 'Estado', 'Método', 'Creado'];
    const rows = filteredReservations.map((r) => [
      r.id,
      r.customer_name,
      r.customer_phone,
      getCourtName(r.court_id),
      r.date,
      formatTime(r.start_hour),
      r.price.toFixed(2),
      STATUS_LABELS[r.payment_status].label,
      PAYMENT_METHODS.find((m) => m.id === inferPaymentMethod(r))?.label || 'No especificado',
      format(new Date(r.created_at), 'yyyy-MM-dd HH:mm:ss'),
    ]);

    const csvContent = [headers, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `pagos_${format(new Date(), 'yyyy-MM-dd_HHmmss')}.csv`;
    link.click();
  };

  const StatCard: React.FC<{
    title: string;
    value: string;
    subtitle?: string;
    color: 'green' | 'blue' | 'yellow' | 'red';
  }> = ({ title, value, subtitle, color }) => {
    const colorClasses = {
      green: 'bg-green-50 border-green-200 text-green-700',
      blue: 'bg-blue-50 border-blue-200 text-blue-700',
      yellow: 'bg-yellow-50 border-yellow-200 text-yellow-700',
      red: 'bg-red-50 border-red-200 text-red-700',
    };

    return (
      <Card className={`border ${colorClasses[color]}`}>
        <p className="text-sm font-medium opacity-75">{title}</p>
        <p className="text-2xl font-bold mt-1">{value}</p>
        {subtitle && <p className="text-xs mt-1 opacity-75">{subtitle}</p>}
      </Card>
    );
  };

  // Loading skeleton for stats
  const StatsSkeleton: React.FC = () => (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <Card key={i} className="border">
          <div className="flex items-center justify-between">
            <div>
              <Skeleton width={100} height={14} />
              <Skeleton width={80} height={28} className="mt-2" />
            </div>
            <Skeleton variant="circular" width={40} height={40} />
          </div>
        </Card>
      ))}
    </div>
  );

  // Loading state
  if (loading && reservations.length === 0) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <Skeleton width={180} height={28} />
          <Skeleton variant="rectangular" width={100} height={36} className="rounded-lg" />
        </div>
        <StatsSkeleton />
        <Card>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} width="100%" height={80} />
            ))}
          </div>
        </Card>
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cliente</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cancha / Fecha / Hora</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Monto</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Estado</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Método</th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Comprobante</th>
                  <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {[1, 2, 3].map((i) => (
                  <TableRowSkeleton key={i} />
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-xl font-semibold text-gray-900">Gestión de Pagos</h2>
        <Button variant="primary" onClick={exportToCSV}>
          Exportar CSV
        </Button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Recaudado Hoy"
          value={formatPriceToPEN(stats.totalCollectedToday)}
          color="green"
        />
        <StatCard
          title="Pendientes de Confirmar"
          value={stats.pendingConfirmations.toString()}
          subtitle={`${filteredReservations.filter((r) => r.payment_status === PaymentStatus.PENDING).length} sin voucher`}
          color="yellow"
        />
        <StatCard
          title="Total Recaudado"
          value={formatPriceToPEN(stats.totalCollected)}
          subtitle={`${filteredReservations.filter((r) => r.payment_status === PaymentStatus.PAID).length} pagos`}
          color="blue"
        />
        <Card className="border border-gray-200">
          <p className="text-sm font-medium text-gray-500">Resumen</p>
          <div className="mt-2 space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Total registros</span>
              <span className="font-medium">{filteredReservations.length}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-600">Monto total</span>
              <span className="font-medium">{formatPriceToPEN(filteredReservations.reduce((sum, r) => sum + r.price, 0))}</span>
            </div>
          </div>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label htmlFor="search" className="sr-only">
              Buscar
            </label>
            <input
              id="search"
              type="text"
              placeholder="Buscar cliente, teléfono o ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
            />
          </div>
          <div>
            <label htmlFor="statusFilter" className="sr-only">
              Estado de pago
            </label>
            <select
              id="statusFilter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as PaymentStatus | 'all')}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
            >
              <option value="all">Todos los estados</option>
              <option value="pending">Pendiente</option>
              <option value="voucher_received">Voucher Recibido</option>
              <option value="paid">Pagado</option>
              <option value="rejected">Rechazado</option>
            </select>
          </div>
          <div>
            <label htmlFor="methodFilter" className="sr-only">
              Método de pago
            </label>
            <select
              id="methodFilter"
              value={paymentMethodFilter}
              onChange={(e) => setPaymentMethodFilter(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
            >
              <option value="all">Todos los métodos</option>
              {PAYMENT_METHODS.map((method) => (
                <option key={method.id} value={method.id}>
                  {method.icon} {method.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <div className="flex-1">
              <label htmlFor="dateStart" className="sr-only">
                Fecha inicio
              </label>
              <input
                id="dateStart"
                type="date"
                value={dateRange.start}
                onChange={(e) => setDateRange((prev) => ({ ...prev, start: e.target.value }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>
            <div className="flex-1">
              <label htmlFor="dateEnd" className="sr-only">
                Fecha fin
              </label>
              <input
                id="dateEnd"
                type="date"
                value={dateRange.end}
                onChange={(e) => setDateRange((prev) => ({ ...prev, end: e.target.value }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              />
            </div>
          </div>
        </div>
      </Card>

      {error && (
        <Alert type="error" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Payments Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table ref={tableRef} className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Cliente
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Cancha / Fecha / Hora
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Monto
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Estado
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Método
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Comprobante
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredReservations.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                    {loading ? 'Cargando...' : 'No se encontraron pagos con los filtros aplicados'}
                  </td>
                </tr>
              ) : (
                filteredReservations.map((reservation) => (
                  <tr key={reservation.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4">
                      <div className="text-sm font-medium text-gray-900">{reservation.customer_name}</div>
                      <div className="text-sm text-gray-500">{reservation.customer_phone}</div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm text-gray-900">{getCourtName(reservation.court_id)}</div>
                      <div className="text-sm text-gray-500">
                        {format(new Date(reservation.date), "d 'de' MMMM", { locale: es })} - {formatTime(reservation.start_hour)}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-sm font-medium text-gray-900">
                        {formatPriceToPEN(reservation.price)}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${STATUS_LABELS[reservation.payment_status].color}`}>
                        {STATUS_LABELS[reservation.payment_status].label}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-sm text-gray-500">
                        {PAYMENT_METHODS.find((m) => m.id === inferPaymentMethod(reservation))?.label || 'No especificado'}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {reservation.voucher_url ? (
                        <button
                          onClick={() => setSelectedVoucher(reservation.voucher_url)}
                          className="relative w-12 h-12 rounded-lg overflow-hidden border border-gray-200 hover:ring-2 hover:ring-green-500 transition-all"
                        >
                          <img
                            src={reservation.voucher_url}
                            alt="Comprobante"
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : (
                        <span className="text-sm text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-right">
                      <div className="flex justify-end gap-2">
                        {reservation.payment_status === PaymentStatus.PENDING && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleMarkAsReceived(reservation)}
                            isLoading={processingId === reservation.id}
                          >
                            Marcar Recibido
                          </Button>
                        )}
                        {reservation.payment_status === PaymentStatus.VOUCHER_RECEIVED && (
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleConfirmPayment(reservation)}
                            isLoading={processingId === reservation.id}
                          >
                            Confirmar
                          </Button>
                        )}
                        {reservation.payment_status !== PaymentStatus.REJECTED &&
                          reservation.payment_status !== PaymentStatus.PAID && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => openRejectModal(reservation.id)}
                              disabled={processingId === reservation.id}
                            >
                              Rechazar
                            </Button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Summary footer */}
        <div className="px-4 py-3 bg-gray-50 border-t border-gray-200 flex justify-between items-center">
          <span className="text-sm text-gray-500">
            {filteredReservations.length} resultado{filteredReservations.length !== 1 ? 's' : ''}
          </span>
          <span className="text-sm font-medium text-gray-700">
            Total: {formatPriceToPEN(filteredReservations.reduce((sum, r) => sum + r.price, 0))}
          </span>
        </div>
      </Card>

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
        title="Rechazar Pago"
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejectModalOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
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
            ¿Está seguro de que desea rechazar este pago? Esta acción no se puede deshacer.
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

export default PaymentManagement;