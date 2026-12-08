import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { ReservationStatus } from '@/types';
import { formatPriceToPEN } from '@/lib/currencyUtils';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { Button, Modal, Card, Alert } from '@/components';
import { Skeleton } from '@/components';
import { confirmReservation, rejectReservation, markClientNotified } from '@/api/reservation';
import type { Reservation } from '@/types';
import WhatsAppButton from '@/components/common/WhatsAppButton';
import { createConfirmedReservationsMessage } from '@/lib/whatsappUtils';
import { formatDateToDD_MM_AAAA, parseLocalDate } from '@/lib/dateUtils';

interface PendingRequestsProps {
  onRefresh?: () => void;
}

/** All the pending requests made by the same client. */
interface ClientRequests {
  key: string;
  customerName: string;
  customerPhone: string;
  /** Still waiting for the administrator */
  reservations: Reservation[];
  /** Confirmed from this screen: they are what the WhatsApp message tells the client */
  confirmed: Reservation[];
  total: number;
  requestedAt: string;
}

const getCourtName = (courtId: number): string => `Cancha ${courtId}`;

const formatTime = (hour: number): string => `${hour.toString().padStart(2, '0')}:00`;

const byDateAsc = (a: Reservation, b: Reservation) =>
  a.date.localeCompare(b.date) || a.start_hour - b.start_hour || a.court_id - b.court_id;

// Skeleton for loading state
const RequestCardSkeleton: React.FC = () => (
  <Card className="overflow-hidden">
    <div className="p-4">
      <div className="flex justify-between items-start mb-3">
        <div>
          <Skeleton width={120} height={16} className="mb-1" />
          <Skeleton width={80} height={12} />
        </div>
        <Skeleton variant="rectangular" width={100} height={24} className="rounded-full" />
      </div>
      {[1, 2].map((i) => (
        <Skeleton key={i} width="100%" height={40} className="mb-2" />
      ))}
    </div>
  </Card>
);

/**
 * Reservation requests made by clients that wait for the administrator.
 * Confirming a request does not mean it is paid: afterwards the client uploads
 * their comprobante(s), which are reviewed in "Pagos".
 */
const PendingRequests: React.FC<PendingRequestsProps> = ({ onRefresh }) => {
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDate, setFilterDate] = useState<string>('');
  const [rejectIds, setRejectIds] = useState<string[]>([]);
  const [rejectReason, setRejectReason] = useState('');
  const [processingIds, setProcessingIds] = useState<string[]>([]);

  const fetchPendingRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('reservations')
        .select('*')
        // The requests waiting for the administrator, and the confirmed ones the client has not been
        // told about yet: they stay until the administrator presses "Mensaje Enviado".
        .or('status.eq.pending_confirmation,and(status.eq.confirmed,confirmation_notified_at.is.null)')
        .is('block_reason', null)
        .order('created_at', { ascending: true });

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

  // Still waiting for the administrator
  const pending = useMemo(
    () => reservations.filter((r) => r.status === ReservationStatus.PENDING_CONFIRMATION),
    [reservations]
  );

  const groups = useMemo<ClientRequests[]>(() => {
    const term = searchTerm.trim().toLowerCase();
    const matchesFilters = (r: Reservation) => {
      const matchesSearch =
        !term ||
        r.customer_name.toLowerCase().includes(term) ||
        r.customer_phone.includes(searchTerm.trim());
      const matchesDate = !filterDate || r.date === filterDate;
      return matchesSearch && matchesDate;
    };
    const matches = pending.filter(matchesFilters);

    const byClient = new Map<string, ClientRequests>();
    const groupFor = (r: Reservation): ClientRequests => {
      const key = r.user_id ?? `${r.customer_phone}|${r.customer_name}`;
      let group = byClient.get(key);
      if (!group) {
        group = {
          key,
          customerName: r.customer_name,
          customerPhone: r.customer_phone,
          reservations: [],
          confirmed: [],
          total: 0,
          requestedAt: r.created_at,
        };
        byClient.set(key, group);
      }
      if (r.created_at < group.requestedAt) group.requestedAt = r.created_at;
      return group;
    };

    for (const r of matches) {
      const group = groupFor(r);
      group.reservations.push(r);
      group.total += r.price;
    }
    for (const r of reservations.filter(
      (x) => x.status === ReservationStatus.CONFIRMED && matchesFilters(x)
    )) {
      groupFor(r).confirmed.push(r);
    }

    const list = Array.from(byClient.values());
    list.forEach((g) => {
      g.reservations.sort(byDateAsc);
      g.confirmed.sort(byDateAsc);
    });
    // Oldest request first
    return list.sort((a, b) => a.requestedAt.localeCompare(b.requestedAt));
  }, [pending, reservations, searchTerm, filterDate]);

  const isProcessing = (id: string) => processingIds.includes(id);

  /** Runs `action` for every id, then reloads and reports the ones that failed. */
  const processAll = async (
    ids: string[],
    action: (id: string) => Promise<{ success: boolean; error?: string }>,
    failureText: string
  ) => {
    setProcessingIds((prev) => [...prev, ...ids]);
    setError(null);

    const failures: string[] = [];
    for (const id of ids) {
      try {
        const result = await action(id);
        if (!result.success) failures.push(result.error || failureText);
      } catch (err) {
        failures.push(err instanceof Error ? err.message : failureText);
      }
    }

    await fetchPendingRequests(); // clears the error, so report afterwards
    if (failures.length > 0) {
      const unique = Array.from(new Set(failures));
      setError(
        ids.length > 1
          ? `${failures.length} de ${ids.length} solicitudes fallaron: ${unique.join(' ')}`
          : unique[0]
      );
    }
    onRefresh?.();
    setProcessingIds((prev) => prev.filter((id) => !ids.includes(id)));
  };

  const handleConfirm = (ids: string[]) =>
    processAll(ids, (id) => confirmReservation(id), 'Error al confirmar la solicitud');

  /** The administrator sent the WhatsApp message: the client's confirmed requests leave the list. */
  const markSent = async (group: ClientRequests) => {
    const ids = group.confirmed.map((r) => r.id);
    setProcessingIds((prev) => [...prev, ...ids]);
    setError(null);
    const result = await markClientNotified(ids, 'confirmation');
    await fetchPendingRequests(); // clears the error, so report afterwards
    if (!result.success) setError(result.error || 'No se pudo marcar el mensaje como enviado');
    setProcessingIds((prev) => prev.filter((id) => !ids.includes(id)));
  };

  const openRejectModal = (ids: string[]) => {
    setRejectIds(ids);
    setRejectReason('');
  };

  const closeRejectModal = () => setRejectIds([]);

  const handleReject = async () => {
    const reason = rejectReason.trim();
    if (rejectIds.length === 0 || !reason) return;

    const ids = rejectIds;
    closeRejectModal();
    await processAll(ids, (id) => rejectReservation(id, reason), 'Error al rechazar la solicitud');
  };

  // Loading state
  if (loading && reservations.length === 0) {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-semibold text-gray-900">Reservas por Confirmar</h2>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <RequestCardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  const rejectingMany = rejectIds.length > 1;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-1">
        <div>
          <h2 className="text-xl font-semibold text-gray-900">Reservas por Confirmar</h2>
          <p className="text-sm text-gray-500">
            Reservas pedidas por los clientes que esperan tu confirmaci&oacute;n. El pago se sube
            despu&eacute;s de confirmar.
          </p>
        </div>
        <span className="text-sm font-medium text-gray-600">
          {pending.length} {pending.length === 1 ? 'solicitud' : 'solicitudes'}
        </span>
      </div>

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
      <p className="text-xs text-gray-500">
        {filterDate
          ? `Mostrando solo las solicitudes del ${formatDateToDD_MM_AAAA(filterDate)}.`
          : 'Se muestran las solicitudes de todas las fechas. Elige una fecha para filtrar.'}
      </p>

      {error && (
        <Alert type="error" dismissible onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}

      {groups.length === 0 ? (
        <Card className="text-center py-8">
          <p className="text-gray-500">
            {loading
              ? 'Cargando...'
              : reservations.length === 0
              ? 'No hay solicitudes pendientes de confirmación'
              : 'No se encontraron solicitudes con los filtros aplicados'}
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {groups.map((group) => {
            const ids = group.reservations.map((r) => r.id);
            const busy = ids.some(isProcessing);
            const hasPending = group.reservations.length > 0;

            return (
              <Card key={group.key} className="overflow-hidden">
                <div className="p-4">
                  <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start gap-3 mb-3">
                    <div>
                      <h3 className="font-semibold text-gray-900">{group.customerName}</h3>
                      <p className="text-sm text-gray-600">{group.customerPhone}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        Solicitado el{' '}
                        {format(new Date(group.requestedAt), "d 'de' MMMM, HH:mm", { locale: es })}
                      </p>
                      {group.confirmed.length > 0 && (
                        <WhatsAppButton
                          className="mt-2"
                          phone={group.customerPhone}
                          recipientName={group.customerName}
                          message={createConfirmedReservationsMessage(
                            group.customerName,
                            group.confirmed.map((r) => ({
                              courtName: getCourtName(r.court_id),
                              date: formatDateToDD_MM_AAAA(r.date),
                              hour: r.start_hour,
                            }))
                          )}
                        />
                      )}
                    </div>
                    <div className="sm:text-right">
                      {hasPending ? (
                        <>
                          <span className="inline-block px-3 py-1 text-sm font-medium text-yellow-700 bg-yellow-100 rounded-full">
                            Esperando confirmación
                          </span>
                          <p className="mt-2 text-sm text-gray-600">
                            {group.reservations.length}{' '}
                            {group.reservations.length === 1 ? 'turno' : 'turnos'} &middot;{' '}
                            <span className="font-semibold text-green-700">
                              {formatPriceToPEN(group.total)}
                            </span>
                          </p>
                        </>
                      ) : (
                        <span className="inline-block px-3 py-1 text-sm font-medium text-green-700 bg-green-100 rounded-full">
                          Confirmada
                        </span>
                      )}
                    </div>
                  </div>

                  {group.confirmed.length > 0 && (
                    <div className="mb-3 rounded-lg border border-green-100 bg-green-50 px-3 py-2">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium text-green-800">
                          {group.confirmed.length === 1
                            ? 'Reserva confirmada'
                            : `${group.confirmed.length} reservas confirmadas`}
                        </p>
                        <button
                          type="button"
                          onClick={() => void markSent(group)}
                          disabled={group.confirmed.some((r) => isProcessing(r.id))}
                          className="rounded-lg border border-green-300 bg-white px-2.5 py-1 text-xs font-medium text-green-700 hover:bg-green-100 disabled:opacity-50"
                        >
                          Mensaje Enviado
                        </button>
                      </div>
                      <p className="text-xs text-green-700">
                        Env&iacute;a el mensaje por WhatsApp y luego pulsa &laquo;Mensaje Enviado&raquo;.
                      </p>
                      <ul className="mt-1 space-y-0.5 text-sm text-green-900">
                        {group.confirmed.map((r) => (
                          <li key={r.id}>
                            {getCourtName(r.court_id)} &middot; {formatDateToDD_MM_AAAA(r.date)} &middot;{' '}
                            {formatTime(r.start_hour)} &ndash; {formatTime(r.start_hour + 1)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {hasPending && (
                  <ul className="divide-y divide-gray-100 border border-gray-100 rounded-lg">
                    {group.reservations.map((reservation) => (
                      <li
                        key={reservation.id}
                        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-3 py-3"
                      >
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-1 flex-1">
                          <div>
                            <p className="text-xs text-gray-500 uppercase">Cancha</p>
                            <p className="font-medium">{getCourtName(reservation.court_id)}</p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 uppercase">Fecha</p>
                            <p className="font-medium">
                              {format(parseLocalDate(reservation.date), "d 'de' MMMM yyyy", {
                                locale: es,
                              })}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 uppercase">Hora</p>
                            <p className="font-medium">
                              {formatTime(reservation.start_hour)} &ndash;{' '}
                              {formatTime(reservation.start_hour + 1)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs text-gray-500 uppercase">Precio</p>
                            <p className="font-medium text-green-700">
                              {formatPriceToPEN(reservation.price)}
                            </p>
                          </div>
                          {reservation.customer_name !== group.customerName && (
                            <p className="col-span-2 sm:col-span-4 text-xs text-gray-500">
                              Tenista: {reservation.customer_name}
                            </p>
                          )}
                        </div>

                        <div className="flex gap-2 sm:justify-end">
                          <Button
                            variant="outline"
                            size="sm"
                            aria-label={`Rechazar ${getCourtName(reservation.court_id)} ${reservation.date} ${formatTime(reservation.start_hour)}`}
                            onClick={() => openRejectModal([reservation.id])}
                            disabled={isProcessing(reservation.id)}
                          >
                            Rechazar
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            aria-label={`Confirmar ${getCourtName(reservation.court_id)} ${reservation.date} ${formatTime(reservation.start_hour)}`}
                            onClick={() => void handleConfirm([reservation.id])}
                            isLoading={isProcessing(reservation.id)}
                          >
                            Confirmar
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  )}

                  {group.reservations.length > 1 && (
                    <div className="flex justify-end gap-3 pt-3 mt-3 border-t border-gray-100">
                      <Button variant="outline" onClick={() => openRejectModal(ids)} disabled={busy}>
                        Rechazar todas
                      </Button>
                      <Button variant="primary" onClick={() => void handleConfirm(ids)} isLoading={busy}>
                        Confirmar todas ({group.reservations.length})
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Reject Confirmation Modal */}
      <Modal
        isOpen={rejectIds.length > 0}
        onClose={closeRejectModal}
        title={rejectingMany ? 'Rechazar solicitudes' : 'Rechazar solicitud'}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={closeRejectModal}>
              Cancelar
            </Button>
            <Button variant="danger" onClick={handleReject} disabled={!rejectReason.trim()}>
              Rechazar
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-gray-600">
            {rejectingMany
              ? `Vas a rechazar ${rejectIds.length} solicitudes. Los horarios quedarán libres y el cliente verá el motivo.`
              : 'Vas a rechazar esta solicitud. El horario quedará libre y el cliente verá el motivo.'}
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
            />
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default PendingRequests;