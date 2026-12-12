import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { PaymentStatus, ReservationStatus } from '@/types';
import { formatPriceToPEN } from '@/lib/currencyUtils';
import { addDays, format, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { Button, Modal, Card, Alert } from '@/components';
import { Skeleton } from '@/components';
import { confirmPayment, rejectPayment, rejectComprobante, markClientNotified } from '@/api/reservation';
import { getComprobantesByReservation, type PaymentComprobante } from '@/api/comprobantes';
import ComprobanteGallery from '@/components/common/ComprobanteGallery';
import { getCurrentAdminUser } from '@/api/auditLog';
import type { Reservation } from '@/types';
import WhatsAppButton from '@/components/common/WhatsAppButton';
import ClientMessageModal from './ClientMessageModal';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { createPaymentThanksMessage } from '@/lib/whatsappUtils';
import { parseLocalDate } from '@/lib/dateUtils';

interface PaymentManagementProps {
  onRefresh?: () => void;
}

// Clients book up to 60 days ahead, and those reservations are paid before they are played
const defaultDateRange = () => ({
  start: format(subDays(new Date(), 30), 'yyyy-MM-dd'),
  end: format(addDays(new Date(), 60), 'yyyy-MM-dd'),
});

const STATUS_LABELS: Record<PaymentStatus, { label: string; color: string }> = {
  [PaymentStatus.PENDING]: { label: 'Pendiente', color: 'bg-gray-100 text-gray-700' },
  [PaymentStatus.VOUCHER_RECEIVED]: { label: 'Comprobante Recibido', color: 'bg-blue-100 text-blue-700' },
  [PaymentStatus.PAID]: { label: 'Pagado', color: 'bg-green-100 text-green-700' },
  [PaymentStatus.REJECTED]: { label: 'Rechazado', color: 'bg-red-100 text-red-700' },
};

// A cancelled reservation keeps its old payment status; show that it is cancelled instead
const getPaymentBadge = (r: Reservation): { label: string; color: string } =>
  r.status === ReservationStatus.REJECTED
    ? { label: 'Reserva cancelada', color: 'bg-red-100 text-red-700' }
    : STATUS_LABELS[r.payment_status];

const clientKeyOf = (r: Reservation): string => r.user_id ?? `${r.customer_phone}|${r.customer_name}`;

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
  // 'comprobante': only the comprobante is rejected and the client can upload another.
  // 'reservation': the unpaid reservation is cancelled.
  const [rejectMode, setRejectMode] = useState<'comprobante' | 'reservation'>('reservation');
  const [comprobantes, setComprobantes] = useState<Record<string, PaymentComprobante[]>>({});
  const [processingId, setProcessingId] = useState<string | null>(null);
  // Confirmed payments the client has not been thanked for yet. They stay until the administrator
  // presses "Mensaje Enviado", whatever the date range or the page reloads in between.
  const [paidToThank, setPaidToThank] = useState<Reservation[]>([]);
  const [notifying, setNotifying] = useState<string | null>(null);
  // Reservation the administrator started writing to the client from
  const [messageTarget, setMessageTarget] = useState<Reservation | null>(null);
  const tableRef = useRef<HTMLTableElement>(null);
  // Phones show one card per payment: the table is too wide to read without scrolling sideways
  const isMobile = useMediaQuery('(max-width: 767px)');

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<PaymentStatus | 'all'>('all');
  const defaultRange = useMemo(defaultDateRange, []);
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>(defaultRange);
  // The first load shows skeletons; later reloads keep the filters on screen so they stay usable
  const [loadedOnce, setLoadedOnce] = useState(false);

  const filtersActive =
    searchTerm !== '' ||
    statusFilter !== 'all' ||
    dateRange.start !== defaultRange.start ||
    dateRange.end !== defaultRange.end;

  const resetFilters = () => {
    setSearchTerm('');
    setStatusFilter('all');
    setDateRange(defaultRange);
  };

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // An empty date means no limit on that side
      const dateLimits = [
        dateRange.start && `date.gte.${dateRange.start}`,
        dateRange.end && `date.lte.${dateRange.end}`,
      ].filter(Boolean);

      let paymentsQuery = supabase
        .from('reservations')
        .select('*')
        // Payment only starts after the administrator confirmed the reservation
        .neq('status', 'pending_confirmation');
      if (dateLimits.length > 0) {
        // The date range, plus every comprobante still waiting for review whatever its date:
        // they are what the number next to "Pagos" in the menu counts. The table only lists
        // the range; the ones outside it are offered in a notice.
        paymentsQuery = paymentsQuery.or(
          `and(${dateLimits.join(',')}),and(status.eq.confirmed,payment_status.eq.voucher_received)`
        );
      }
      const { data, error: fetchError } = await paymentsQuery.order('created_at', {
        ascending: false,
      });

      if (fetchError) throw new Error(fetchError.message);
      // Blocked hours are stored as reservations but never generate a payment.
      // (A rejected payment also keeps its reason in block_reason, so those stay.)
      const rows = ((data ?? []) as Reservation[]).filter(
        (r) => !r.block_reason || r.status === ReservationStatus.REJECTED
      );
      setReservations(rows);

      // Payments waiting for the thank-you message (a failure here must not hide the payments)
      try {
        const { data: thanks, error: thanksError } = await supabase
          .from('reservations')
          .select('*')
          .eq('payment_status', PaymentStatus.PAID)
          .neq('status', 'rejected')
          .is('payment_notified_at', null)
          .is('block_reason', null)
          .order('updated_at', { ascending: true });
        if (thanksError) throw new Error(thanksError.message);
        setPaidToThank((thanks ?? []) as Reservation[]);
      } catch (thanksFailure) {
        console.error('Error loading payments to thank:', thanksFailure);
        setPaidToThank([]);
      }

      // Comprobantes uploaded by the clients (a failure here must not hide the payments)
      try {
        setComprobantes(await getComprobantesByReservation(rows.map((r) => r.id)));
      } catch (comprobanteError) {
        console.error('Error loading comprobantes:', comprobanteError);
        setComprobantes({});
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar pagos');
    } finally {
      setLoading(false);
      setLoadedOnce(true);
    }
  }, [dateRange]);

  useEffect(() => {
    void fetchPayments();
  }, [fetchPayments]);

  const inDateRange = useCallback(
    (r: Reservation) =>
      (!dateRange.start || r.date >= dateRange.start) && (!dateRange.end || r.date <= dateRange.end),
    [dateRange]
  );

  // Comprobantes waiting for review that the date range leaves out (they count in the menu)
  const reviewOutsideRange = useMemo(
    () =>
      reservations.filter(
        (r) =>
          r.status === ReservationStatus.CONFIRMED &&
          r.payment_status === PaymentStatus.VOUCHER_RECEIVED &&
          !inDateRange(r)
      ),
    [reservations, inDateRange]
  );

  const showReviewOutsideRange = () => {
    const dates = reviewOutsideRange.map((r) => r.date).sort();
    const first = dates[0];
    const last = dates[dates.length - 1];
    setDateRange((prev) => ({
      start: prev.start && prev.start > first ? first : prev.start,
      end: prev.end && prev.end < last ? last : prev.end,
    }));
  };

  const filteredReservations = useMemo(() => {
    return reservations.filter((reservation) => {
      if (!inDateRange(reservation)) return false;

      // Filter by search term (customer name, phone, or ID)
      const matchesSearch =
        !searchTerm ||
        reservation.customer_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        reservation.customer_phone.includes(searchTerm) ||
        reservation.id.toLowerCase().includes(searchTerm.toLowerCase());

      // Filter by payment status
      const matchesStatus =
        statusFilter === 'all' || reservation.payment_status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [reservations, searchTerm, statusFilter, inDateRange]);

  /** Clients with confirmed payments still to thank, one entry per client. */
  const paidClients = useMemo(() => {
    const byClient = new Map<
      string,
      { key: string; customerName: string; customerPhone: string; reservations: Reservation[] }
    >();
    for (const r of paidToThank) {
      const key = clientKeyOf(r);
      const client = byClient.get(key);
      if (client) client.reservations.push(r);
      else
        byClient.set(key, {
          key,
          customerName: r.customer_name,
          customerPhone: r.customer_phone,
          reservations: [r],
        });
    }
    const list = Array.from(byClient.values());
    list.forEach((c) =>
      c.reservations.sort(
        (a, b) => a.date.localeCompare(b.date) || a.start_hour - b.start_hour || a.court_id - b.court_id
      )
    );
    return list;
  }, [paidToThank]);

  /** The administrator sent the thank-you: the client leaves the list. */
  const markThanked = async (key: string) => {
    const ids = paidClients.find((c) => c.key === key)?.reservations.map((r) => r.id) ?? [];
    setNotifying(key);
    const result = await markClientNotified(ids, 'payment');
    await fetchPayments(); // clears the error, so report afterwards
    if (!result.success) setError(result.error || 'No se pudo marcar el mensaje como enviado');
    setNotifying(null);
  };

  // Statistics
  const stats = useMemo(() => {
    const today = format(new Date(), 'yyyy-MM-dd');
    const todayPayments = reservations.filter((r) => r.date === today && r.payment_status === PaymentStatus.PAID);
    // Same rule as the number next to "Pagos" in the menu
    const pendingConfirmations = reservations.filter(
      (r) =>
        r.status === ReservationStatus.CONFIRMED &&
        r.payment_status === PaymentStatus.VOUCHER_RECEIVED
    );

    return {
      totalCollectedToday: todayPayments.reduce((sum, r) => sum + r.price, 0),
      pendingConfirmations: pendingConfirmations.length,
      totalCollected: reservations
        .filter((r) => r.payment_status === PaymentStatus.PAID)
        .reduce((sum, r) => sum + r.price, 0),
    };
  }, [reservations]);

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

  const openRejectModal = (reservationId: string, mode: 'comprobante' | 'reservation') => {
    setRejectingId(reservationId);
    setRejectMode(mode);
    setRejectReason('');
    setRejectModalOpen(true);
  };

  const handleReject = async () => {
    if (!rejectingId || !rejectReason.trim()) return;

    setProcessingId(rejectingId);
    setRejectModalOpen(false);

    try {
      // Use the API function with audit logging
      const result =
        rejectMode === 'comprobante'
          ? await rejectComprobante(rejectingId, rejectReason)
          : await rejectPayment(rejectingId, rejectReason);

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

  const hasComprobante = (r: Reservation) =>
    (comprobantes[r.id]?.length ?? 0) > 0 || !!r.voucher_url;

  const renderComprobante = (reservation: Reservation) =>
    (comprobantes[reservation.id]?.length ?? 0) > 0 ? (
      <ComprobanteGallery comprobantes={comprobantes[reservation.id]} />
    ) : reservation.voucher_url ? (
      <button
        onClick={() => setSelectedVoucher(reservation.voucher_url)}
        className="relative w-12 h-12 rounded-lg overflow-hidden border border-gray-200 hover:ring-2 hover:ring-green-500 transition-all"
      >
        <img src={reservation.voucher_url} alt="Comprobante" className="w-full h-full object-cover" />
      </button>
    ) : (
      <span className="text-sm text-gray-400">-</span>
    );

  // Only reservations the administrator confirmed can be paid or refused
  const renderActions = (reservation: Reservation) => (
    <div className="flex flex-wrap justify-end gap-2">
      {reservation.status === ReservationStatus.CONFIRMED && (
        <>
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
          {reservation.payment_status === PaymentStatus.VOUCHER_RECEIVED && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => openRejectModal(reservation.id, 'comprobante')}
              disabled={processingId === reservation.id}
            >
              Rechazar comprobante
            </Button>
          )}
          {reservation.payment_status === PaymentStatus.PENDING && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => openRejectModal(reservation.id, 'reservation')}
              disabled={processingId === reservation.id}
            >
              Rechazar
            </Button>
          )}
        </>
      )}
    </div>
  );

  const writeButton = (reservation: Reservation) => (
    <button
      type="button"
      onClick={() => setMessageTarget(reservation)}
      aria-label={`Escribir a ${reservation.customer_name} sobre su pago`}
      className="inline-flex items-center rounded-lg border border-green-200 bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700 transition-colors hover:bg-green-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500"
    >
      Escribir al cliente
    </button>
  );

  const exportToCSV = () => {
    const headers = ['ID', 'Cliente', 'Teléfono', 'Cancha', 'Fecha', 'Hora', 'Monto', 'Estado', 'Creado'];
    const rows = filteredReservations.map((r) => [
      r.id,
      r.customer_name,
      r.customer_phone,
      getCourtName(r.court_id),
      r.date,
      `${formatTime(r.start_hour)} - ${formatTime(r.start_hour + 1)}`,
      r.price.toFixed(2),
      getPaymentBadge(r).label,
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
  if (loading && !loadedOnce) {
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
          title="Comprobantes por revisar"
          value={stats.pendingConfirmations.toString()}
          subtitle={`${filteredReservations.filter((r) => r.payment_status === PaymentStatus.PENDING).length} sin comprobante`}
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
          <div className="min-w-0">
            <label htmlFor="search" className="mb-1 block text-xs font-medium text-gray-600">
              Buscar
            </label>
            <input
              id="search"
              type="text"
              placeholder="Cliente, teléfono o ID..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full min-w-0 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="statusFilter" className="mb-1 block text-xs font-medium text-gray-600">
              Estado de pago
            </label>
            <select
              id="statusFilter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as PaymentStatus | 'all')}
              className="w-full min-w-0 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
            >
              <option value="all">Todos los estados</option>
              <option value="pending">Pendiente</option>
              <option value="voucher_received">Comprobante Recibido</option>
              <option value="paid">Pagado</option>
              <option value="rejected">Rechazado</option>
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="dateStart" className="mb-1 block text-xs font-medium text-gray-600">
              Fecha inicio
            </label>
            <input
              id="dateStart"
              type="date"
              value={dateRange.start}
              max={dateRange.end || undefined}
              onChange={(e) => setDateRange((prev) => ({ ...prev, start: e.target.value }))}
              className="w-full min-w-0 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="dateEnd" className="mb-1 block text-xs font-medium text-gray-600">
              Fecha fin
            </label>
            <input
              id="dateEnd"
              type="date"
              value={dateRange.end}
              min={dateRange.start || undefined}
              onChange={(e) => setDateRange((prev) => ({ ...prev, end: e.target.value }))}
              className="w-full min-w-0 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
            />
          </div>
        </div>
        <div className="mt-4 flex justify-end">
          <Button variant="secondary" size="sm" onClick={resetFilters} disabled={!filtersActive}>
            Restablecer filtros
          </Button>
        </div>
      </Card>

      {reviewOutsideRange.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-yellow-200 bg-yellow-50 p-3 text-sm text-yellow-800 sm:flex-row sm:items-center sm:justify-between">
          <span>
            {reviewOutsideRange.length === 1
              ? 'Hay 1 comprobante por revisar fuera de este rango de fechas.'
              : `Hay ${reviewOutsideRange.length} comprobantes por revisar fuera de este rango de fechas.`}
          </span>
          <Button variant="secondary" size="sm" onClick={showReviewOutsideRange}>
            Ampliar el rango
          </Button>
        </div>
      )}
      {error && (
        <Alert type="error" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* One WhatsApp message per client for every payment confirmed here */}
      {paidClients.length > 0 && (
        <Card className="border border-green-200 bg-green-50">
          <h3 className="text-sm font-semibold text-green-800">Pagos confirmados</h3>
          <p className="text-xs text-green-700">
            Un solo mensaje por cliente, aunque haya confirmado varias reservas. Env&iacute;a el mensaje
            por WhatsApp y luego pulsa &laquo;Mensaje Enviado&raquo;.
          </p>
          <ul className="mt-3 divide-y divide-green-100">
            {paidClients.map((client) => (
              <li
                key={client.key}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-2"
              >
                <div>
                  <p className="text-sm font-medium text-gray-900">{client.customerName}</p>
                  <p className="text-xs text-gray-600">
                    {client.reservations.length === 1
                      ? '1 reserva pagada'
                      : `${client.reservations.length} reservas pagadas`}{' '}
                    &middot;{' '}
                    {formatPriceToPEN(client.reservations.reduce((sum, r) => sum + r.price, 0))}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <WhatsAppButton
                    phone={client.customerPhone}
                    recipientName={client.customerName}
                    message={createPaymentThanksMessage(client.customerName)}
                  />
                  <button
                    type="button"
                    onClick={() => void markThanked(client.key)}
                    disabled={notifying === client.key}
                    className="rounded-lg border border-green-300 bg-white px-2.5 py-1 text-xs font-medium text-green-700 hover:bg-green-100 disabled:opacity-50"
                  >
                    Mensaje Enviado
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Payments Table */}
      <Card className="overflow-hidden">
        {isMobile ? (
          <ul aria-label="Pagos" className="divide-y divide-gray-200">
            {filteredReservations.length === 0 ? (
              <li className="px-4 py-8 text-center text-gray-500">
                {loading ? 'Cargando...' : 'No se encontraron pagos con los filtros aplicados'}
              </li>
            ) : (
              filteredReservations.map((reservation) => (
                <li key={reservation.id} className="space-y-3 px-4 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">{reservation.customer_name}</p>
                      <p className="text-sm text-gray-500">{reservation.customer_phone}</p>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-1 text-xs font-medium rounded-full ${getPaymentBadge(reservation).color}`}
                    >
                      {getPaymentBadge(reservation).label}
                    </span>
                  </div>

                  <div className="flex items-start justify-between gap-3 border-t border-gray-100 pt-3">
                    <div>
                      <p className="text-sm text-gray-900">{getCourtName(reservation.court_id)}</p>
                      <p className="text-sm text-gray-500">
                        {format(parseLocalDate(reservation.date), "d 'de' MMMM", { locale: es })}
                      </p>
                      <p className="text-sm text-gray-500">
                        {formatTime(reservation.start_hour)} &ndash; {formatTime(reservation.start_hour + 1)}
                      </p>
                    </div>
                    <span className="text-base font-semibold text-green-700">
                      {formatPriceToPEN(reservation.price)}
                    </span>
                  </div>

                  {hasComprobante(reservation) && <div>{renderComprobante(reservation)}</div>}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {writeButton(reservation)}
                    {renderActions(reservation)}
                  </div>
                </li>
              ))
            )}
          </ul>
        ) : (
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
                  <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                    {loading ? 'Cargando...' : 'No se encontraron pagos con los filtros aplicados'}
                  </td>
                </tr>
              ) : (
                filteredReservations.map((reservation) => (
                  <tr key={reservation.id} className="hover:bg-gray-50">
                    <td className="px-4 py-4">
                      <div className="text-sm font-medium text-gray-900">{reservation.customer_name}</div>
                      <div className="text-sm text-gray-500">{reservation.customer_phone}</div>
                      <div className="mt-1">{writeButton(reservation)}</div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="text-sm text-gray-900">{getCourtName(reservation.court_id)}</div>
                      <div className="text-sm text-gray-500">
                        {format(parseLocalDate(reservation.date), "d 'de' MMMM", { locale: es })} - {formatTime(reservation.start_hour)} &ndash;{' '}
                        {formatTime(reservation.start_hour + 1)}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-sm font-medium text-gray-900">
                        {formatPriceToPEN(reservation.price)}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${getPaymentBadge(reservation).color}`}>
                        {getPaymentBadge(reservation).label}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      {renderComprobante(reservation)}
                    </td>
                    <td className="px-4 py-4 text-right">
                      {renderActions(reservation)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        )}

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

      {/* Write to a client about the payment of some of their reservations */}
      {messageTarget && (
        <ClientMessageModal
          key={messageTarget.id}
          customerName={messageTarget.customer_name}
          customerPhone={messageTarget.customer_phone}
          reservations={reservations.filter((r) => clientKeyOf(r) === clientKeyOf(messageTarget))}
          initialReservationId={messageTarget.id}
          getStatusLabel={(r) => getPaymentBadge(r).label}
          onClose={() => setMessageTarget(null)}
        />
      )}

      {/* Zoom of a legacy comprobante (stored as a public URL) */}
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
        title={rejectMode === 'comprobante' ? 'Rechazar comprobante' : 'Rechazar Pago'}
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
            {rejectMode === 'comprobante'
              ? 'El cliente verá el motivo y podrá subir un nuevo comprobante.'
              : '¿Está seguro de que desea rechazar este pago? Esta acción no se puede deshacer.'}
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