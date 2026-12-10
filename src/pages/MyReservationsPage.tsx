import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useUserReservations } from '@/hooks';
import { cancelReservation as cancelReservationApi } from '@/api/reservation';
import { getComprobantesByReservation, type PaymentComprobante } from '@/api/comprobantes';
import useAuth from '@/context/AuthContext';
import ComprobanteGallery from '@/components/common/ComprobanteGallery';
import UploadComprobanteModal from '@/components/reservation/UploadComprobanteModal';
import PaymentInstructions from '@/components/reservation/PaymentInstructions';
import { usePaymentInfo } from '@/hooks/usePaymentInfo';
import { canUploadComprobante, needsComprobante } from '@/lib/payments';
import { Alert, Modal, Skeleton } from '@/components';
import { isSlotInPast } from '@/lib/dateUtils';
import { describeSlot, money, turnos } from '@/lib/bookingFormat';
import type { Reservation } from '@/types';
import { ReservationStatus, PaymentStatus } from '@/types';

// ============================================
// Types and helpers
// ============================================

type ReservationFilter = 'upcoming' | 'past' | 'cancelled';

const FILTER_TABS: { key: ReservationFilter; label: string }[] = [
  { key: 'upcoming', label: 'Pr\u00f3ximas' },
  { key: 'past', label: 'Pasadas' },
  { key: 'cancelled', label: 'Canceladas' },
];

const byDateAsc = (a: Reservation, b: Reservation) =>
  a.date.localeCompare(b.date) || a.start_hour - b.start_hour || a.court_id - b.court_id;

const byDateDesc = (a: Reservation, b: Reservation) => byDateAsc(b, a);

const isCancelled = (r: Reservation) => r.status === ReservationStatus.REJECTED;

/** A reservation can be cancelled while it has not started and is not cancelled yet. */
const canCancel = (r: Reservation) => !isCancelled(r) && !isSlotInPast(r.date, r.start_hour);

interface StatusBadge {
  label: string;
  className: string;
}

/** One badge per reservation, combining the booking status and the payment status. */
const getStatusBadge = (r: Reservation): StatusBadge => {
  if (isCancelled(r)) return { label: 'Cancelada', className: 'bg-[#fbefeb] text-[#a8503e]' };

  if (r.payment_status === PaymentStatus.PAID || r.status === ReservationStatus.PAID) {
    return { label: 'Pagada', className: 'bg-[#e4f3e6] text-[#2f6b45]' };
  }
  // Payment starts only after the administrator confirmed the reservation
  if (r.status === ReservationStatus.CONFIRMED) {
    if (r.payment_status === PaymentStatus.VOUCHER_RECEIVED) {
      return { label: 'Comprobante enviado', className: 'bg-[#e6f0fb] text-[#35639c]' };
    }
    if (r.payment_status === PaymentStatus.REJECTED) {
      return { label: 'Comprobante rechazado', className: 'bg-[#fbefeb] text-[#a8503e]' };
    }
    return { label: 'Confirmada \u00b7 por pagar', className: 'bg-[#e4f3e6] text-[#2f6b45]' };
  }
  return { label: 'Pendiente de confirmaci\u00f3n', className: 'bg-[#fdf3dc] text-[#8a6416]' };
};

const getPaymentLabel = (r: Reservation) => {
  switch (r.payment_status) {
    case PaymentStatus.PAID: return 'Pagado';
    case PaymentStatus.VOUCHER_RECEIVED: return 'Comprobante recibido';
    case PaymentStatus.REJECTED: return 'Comprobante rechazado';
    default: return 'Pendiente de pago';
  }
};

const getStatusLabel = (r: Reservation) => {
  switch (r.status) {
    case ReservationStatus.CONFIRMED: return 'Confirmada';
    case ReservationStatus.PAID: return 'Pagada';
    case ReservationStatus.REJECTED: return 'Cancelada';
    default: return 'Pendiente de confirmaci\u00f3n';
  }
};

const EMPTY_STATES: Record<ReservationFilter, { title: string; text: string }> = {
  upcoming: {
    title: 'No tienes reservas pr\u00f3ximas',
    text: 'Elige un d\u00eda y reserva tu pr\u00f3xima cancha.',
  },
  past: {
    title: 'Todav\u00eda no tienes reservas pasadas',
    text: 'Aqu\u00ed aparecer\u00e1n tus partidos ya jugados.',
  },
  cancelled: {
    title: 'No tienes reservas canceladas',
    text: 'Las reservas que canceles aparecer\u00e1n aqu\u00ed.',
  },
};

const BACK_LINK =
  'mb-[22px] inline-flex items-center gap-2 text-[13px] font-semibold text-[#68766e] hover:text-sp-green sm:mb-[25px]';
const BTN_BASE =
  'inline-flex h-12 items-center justify-center rounded-[13px] border px-3.5 font-manrope text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:h-[50px] sm:px-[22px] sm:text-[13px]';
const BTN_SECONDARY = `${BTN_BASE} border-[#dce4dc] bg-white text-[#526258] hover:border-[#9eb4a2]`;
const BTN_PRIMARY = `${BTN_BASE} border-sp-green bg-sp-green text-white shadow-[0_5px_14px_#1f674d20] hover:bg-[#18543e]`;

const DateIcon: React.FC<{ day: string; dayNumber: number; large?: boolean }> = ({
  day,
  dayNumber,
  large = false,
}) => (
  <div
    className={`flex flex-none flex-col items-center justify-center leading-[1.1] bg-[#eef6ed] text-sp-green ${
      large
        ? 'h-14 w-[52px] rounded-[14px]'
        : 'h-11 w-10 rounded-[11px] sm:h-12 sm:w-[45px] sm:rounded-[13px]'
    }`}
    aria-hidden="true"
  >
    <small className="text-[9px] font-bold tracking-[0.8px]">{day}</small>
    <strong className="font-manrope text-lg font-bold">{dayNumber}</strong>
  </div>
);

// ============================================
// Reservation row
// ============================================

interface ReservationRowProps {
  reservation: Reservation;
  onViewDetails: (reservation: Reservation) => void;
  onCancel: (reservation: Reservation) => void;
}

const ReservationRow: React.FC<ReservationRowProps> = ({ reservation, onViewDetails, onCancel }) => {
  const slot = describeSlot(reservation.date, reservation.start_hour, reservation.court_id);
  const badge = getStatusBadge(reservation);
  const cancelled = isCancelled(reservation);
  const label = `${slot.court}, ${slot.month} ${slot.dayNumber}, ${slot.time}`;

  return (
    <article className="grid grid-cols-[1fr_85px_30px] items-center gap-2 border-b border-sp-line px-3 py-4 last:border-b-0 sm:grid-cols-[1fr_126px_34px] sm:gap-3.5 sm:px-[22px] sm:py-[19px]">
      <button
        type="button"
        onClick={() => onViewDetails(reservation)}
        aria-label={`Ver detalle de ${label}`}
        className="flex min-w-0 items-center gap-2.5 rounded-[13px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sp-green sm:gap-3.5"
      >
        <DateIcon day={slot.day} dayNumber={slot.dayNumber} />
        <div className="min-w-0">
          <h2 className="mb-[5px] font-manrope text-xs font-bold text-sp-ink sm:text-sm">
            {slot.court}
          </h2>
          <p className="text-[10px] leading-normal text-sp-muted sm:text-xs">
            {slot.month} {slot.dayNumber}
            <span className="mx-[5px] text-[#b7c0b9]">{'\u00b7'}</span>
            {slot.time}
          </p>
          <span
            className={`mt-1.5 inline-block rounded-full px-2 py-[3px] text-[9px] font-bold sm:text-[10px] ${badge.className}`}
          >
            {badge.label}
          </span>
        </div>
      </button>

      <div
        className={`whitespace-nowrap text-right font-manrope text-xs font-bold sm:text-sm ${
          cancelled ? 'text-[#a6b0a8] line-through' : ''
        }`}
      >
        {money(reservation.price)}
        <small className="mt-1 block font-dm text-[9px] font-medium text-[#8a968e] no-underline sm:text-[10px]">
          1 hora
        </small>
      </div>

      {canCancel(reservation) ? (
        <button
          type="button"
          onClick={() => onCancel(reservation)}
          aria-label={`Cancelar reserva ${label}`}
          title="Cancelar reserva"
          className="grid h-[29px] w-[29px] place-items-center rounded-[9px] text-[19px] text-[#a6b0a8] hover:bg-[#fbefeb] hover:text-[#bb6652] sm:h-8 sm:w-8"
        >
          {'\u00d7'}
        </button>
      ) : (
        <span aria-hidden="true" />
      )}
    </article>
  );
};

// ============================================
// Detail modal
// ============================================

const DetailLine: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-start justify-between gap-4 border-b border-sp-line py-2.5 text-[13px] last:border-b-0">
    <span className="text-[#647168]">{label}</span>
    <span className="text-right font-semibold text-sp-ink">{children}</span>
  </div>
);

interface DetailModalProps {
  reservation: Reservation | null;
  onClose: () => void;
  onUploadComprobante: (reservation: Reservation) => void;
}

const ReservationDetailModal: React.FC<DetailModalProps> = ({
  reservation,
  onClose,
  onUploadComprobante,
}) => {
  const [comprobantes, setComprobantes] = useState<PaymentComprobante[]>([]);
  const reservationId = reservation?.id;

  // Comprobantes already sent for this reservation
  useEffect(() => {
    setComprobantes([]);
    if (!reservationId) return;
    let active = true;
    getComprobantesByReservation([reservationId])
      .then((byReservation) => active && setComprobantes(byReservation[reservationId] ?? []))
      .catch((error) => console.error('Error loading comprobantes:', error));
    return () => {
      active = false;
    };
  }, [reservationId]);

  if (!reservation) return null;

  const slot = describeSlot(reservation.date, reservation.start_hour, reservation.court_id);
  const badge = getStatusBadge(reservation);

  return (
    <Modal isOpen onClose={onClose} title="Detalle de la reserva" size="md">
      <div className="font-dm text-sp-ink">
        <div className="mb-3 flex items-center gap-3.5 border-b border-sp-line pb-4">
          <DateIcon day={slot.day} dayNumber={slot.dayNumber} large />
          <div className="min-w-0">
            <h3 className="mb-1 font-manrope text-base font-bold">{slot.court}</h3>
            <p className="text-xs text-sp-muted">
              {slot.month} {slot.dayNumber}
              <span className="mx-[5px] text-[#b7c0b9]">{'\u00b7'}</span>
              {slot.time}
            </p>
            <span className={`mt-1.5 inline-block rounded-full px-2 py-[3px] text-[10px] font-bold ${badge.className}`}>
              {badge.label}
            </span>
          </div>
        </div>

        <DetailLine label="Estado">{getStatusLabel(reservation)}</DetailLine>
        <DetailLine label="Pago">{getPaymentLabel(reservation)}</DetailLine>
        <DetailLine label="Precio">
          <span className="font-manrope">{money(reservation.price)}</span>
        </DetailLine>
        <DetailLine label="Nombre del tenista">{reservation.customer_name}</DetailLine>
        <DetailLine label={'N\u00famero de WhatsApp'}>{reservation.customer_phone}</DetailLine>
        {reservation.status === ReservationStatus.REJECTED && reservation.rejection_reason && (
          <DetailLine label="Motivo">{reservation.rejection_reason}</DetailLine>
        )}
        {reservation.status === ReservationStatus.CONFIRMED &&
          reservation.payment_status === PaymentStatus.REJECTED &&
          reservation.rejection_reason && (
            <DetailLine label="Motivo del rechazo">{reservation.rejection_reason}</DetailLine>
          )}

        {comprobantes.length > 0 && (
          <div className="mt-3">
            <p className="mb-2 text-[13px] text-[#647168]">Comprobantes enviados</p>
            <ComprobanteGallery comprobantes={comprobantes} thumbClassName="h-16 w-16" />
          </div>
        )}

        {comprobantes.length === 0 && reservation.voucher_url && (
          <a
            href={reservation.voucher_url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-flex items-center gap-2 text-[13px] font-semibold text-sp-green hover:underline"
          >
            Ver comprobante {'\u2192'}
          </a>
        )}

        {reservation.status === ReservationStatus.PENDING_CONFIRMATION && (
          <p className="mt-3 rounded-lg bg-[#fdf3dc] px-3 py-2 text-xs text-[#8a6416]">
            El administrador revisar&aacute; tu solicitud. Cuando la confirme podr&aacute;s subir tu
            comprobante de pago.
          </p>
        )}

        {canUploadComprobante(reservation) && (
          <button
            type="button"
            onClick={() => onUploadComprobante(reservation)}
            className={`${BTN_PRIMARY} mt-4 w-full`}
          >
            Subir comprobante
          </button>
        )}

        <p className="mt-4 text-[10px] text-[#929d95]">
          Reserva creada el {new Date(reservation.created_at).toLocaleDateString('es-PE')}
        </p>
      </div>
    </Modal>
  );
};

// ============================================
// Cancel confirmation modal
// ============================================

interface CancelModalProps {
  reservation: Reservation | null;
  onClose: () => void;
  onConfirm: () => void;
  isCancelling: boolean;
}

const CancelConfirmationModal: React.FC<CancelModalProps> = ({
  reservation,
  onClose,
  onConfirm,
  isCancelling,
}) => {
  if (!reservation) return null;

  const slot = describeSlot(reservation.date, reservation.start_hour, reservation.court_id);

  return (
    <Modal
      isOpen
      onClose={isCancelling ? () => {} : onClose}
      title="Cancelar reserva"
      size="sm"
      footer={
        <div className="flex w-full gap-3">
          <button type="button" onClick={onClose} disabled={isCancelling} className={`${BTN_SECONDARY} flex-1`}>
            No, mantener
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isCancelling}
            className={`${BTN_BASE} flex-1 border-[#bb6652] bg-[#bb6652] text-white hover:bg-[#a8503e]`}
          >
            {isCancelling ? 'Cancelando...' : 'S\u00ed, cancelar'}
          </button>
        </div>
      }
    >
      <div className="text-center font-dm">
        <div className="mx-auto mb-4 flex justify-center">
          <DateIcon day={slot.day} dayNumber={slot.dayNumber} large />
        </div>
        <p className="mb-2 text-sm text-sp-ink">
          {'\u00bfSeguro que quieres cancelar esta reserva?'}
        </p>
        <p className="text-xs text-sp-muted">
          {slot.court}
          <span className="mx-[5px] text-[#b7c0b9]">{'\u00b7'}</span>
          {slot.month} {slot.dayNumber}
          <span className="mx-[5px] text-[#b7c0b9]">{'\u00b7'}</span>
          {slot.time}
        </p>
        <p className="mt-3 text-[11px] text-[#8a968e]">El horario quedará libre para otras personas.</p>
      </div>
    </Modal>
  );
};

// ============================================
// Loading skeleton
// ============================================

const PageSkeleton: React.FC = () => (
  <div role="status" aria-label="Cargando tus reservas">
    <Skeleton width={90} height={12} className="mb-3" />
    <Skeleton width={220} height={34} className="mb-2" />
    <Skeleton width={280} height={14} className="mb-6" />
    <div className="mb-4 flex gap-2">
      {FILTER_TABS.map((tab) => (
        <Skeleton key={tab.key} variant="rectangular" width={96} height={38} className="rounded-full" />
      ))}
    </div>
    <div className="overflow-hidden rounded-[17px] border border-[#edf0eb] bg-white sm:rounded-[20px]">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3.5 border-b border-sp-line px-4 py-[19px] last:border-b-0">
          <Skeleton variant="rectangular" width={45} height={48} className="rounded-[13px]" />
          <div className="flex-1">
            <Skeleton width={90} height={14} className="mb-2" />
            <Skeleton width={150} height={12} />
          </div>
          <Skeleton width={60} height={16} />
        </div>
      ))}
    </div>
  </div>
);

// ============================================
// Page
// ============================================

const MyReservationsPage: React.FC = () => {
  const { reservations, loading, error, refresh } = useUserReservations({ enableRealtime: true });
  const { user } = useAuth();

  const [filter, setFilter] = useState<ReservationFilter>('upcoming');
  const [selectedReservation, setSelectedReservation] = useState<Reservation | null>(null);
  const [reservationToCancel, setReservationToCancel] = useState<Reservation | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelSuccess, setCancelSuccess] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadInitialIds, setUploadInitialIds] = useState<string[]>([]);
  const [uploadSuccess, setUploadSuccess] = useState(false);

  const openUpload = (initialIds: string[]) => {
    setSelectedReservation(null);
    setUploadSuccess(false);
    setUploadInitialIds(initialIds);
    setUploadOpen(true);
  };

  // Cancel (runs through the API: clients cannot UPDATE reservations directly)
  const handleCancelReservation = useCallback(async () => {
    if (!reservationToCancel) return;

    setIsCancelling(true);
    setCancelError(null);
    setCancelSuccess(false);
    try {
      const result = await cancelReservationApi(reservationToCancel.id);

      if (!result.success) {
        setCancelError(result.message || 'No se pudo cancelar la reserva. Intenta de nuevo.');
        return;
      }

      setCancelSuccess(true);
      await refresh();
    } catch (err) {
      console.error('Error canceling reservation:', err);
      setCancelError('No se pudo cancelar la reserva. Intenta de nuevo.');
    } finally {
      setIsCancelling(false);
      setReservationToCancel(null);
    }
  }, [reservationToCancel, refresh]);

  // Buckets. Cancelled reservations only live in their own tab.
  const buckets = useMemo(() => {
    const active = reservations.filter((r) => !isCancelled(r));
    return {
      upcoming: active.filter((r) => !isSlotInPast(r.date, r.start_hour)).sort(byDateAsc),
      past: active.filter((r) => isSlotInPast(r.date, r.start_hour)).sort(byDateDesc),
      cancelled: reservations.filter(isCancelled).sort(byDateDesc),
    };
  }, [reservations]);

  // Confirmed by the administrator and still unpaid: the client can send comprobantes
  const payable = useMemo(
    () =>
      reservations
        .filter((r) => !isCancelled(r) && canUploadComprobante(r))
        .sort(byDateAsc),
    [reservations]
  );
  const unpaid = useMemo(
    () => reservations.filter((r) => !isCancelled(r) && needsComprobante(r)),
    [reservations]
  );
  const unpaidCount = unpaid.length;
  const unpaidTotal = useMemo(() => unpaid.reduce((sum, r) => sum + r.price, 0), [unpaid]);
  // Where to pay: asked only while something is left to pay
  const {
    info: paymentInfo,
    loading: paymentLoading,
    error: paymentFailed,
  } = usePaymentInfo(Boolean(user) && unpaidCount > 0);

  const visible = buckets[filter];
  const total = useMemo(() => visible.reduce((sum, r) => sum + r.price, 0), [visible]);
  const empty = EMPTY_STATES[filter];

  return (
    <div className="font-dm text-sp-ink">
      <div className="mx-auto max-w-[1120px] px-3.5 pb-[34px] pt-6 sm:px-[34px] sm:pb-[54px] sm:pt-8">
        <section className="mx-auto max-w-[810px]">
          <Link to="/" className={BACK_LINK}>
            {'\u2190'} <span>Volver a la agenda</span>
          </Link>

          {loading ? (
            <PageSkeleton />
          ) : (
            <>
              <div className="mb-2.5 text-[10px] font-bold uppercase tracking-[1.7px] text-sp-green">
                Tus turnos
              </div>
              <div className="mb-[18px] flex items-start justify-between gap-2 sm:mb-[23px] sm:items-end">
                <div>
                  <h1 className="mb-1.5 font-manrope text-[27px] font-extrabold tracking-[-1.2px] text-sp-ink sm:text-[31px]">
                    Mis reservas
                  </h1>
                  <p className="max-w-[260px] text-xs leading-normal text-sp-muted sm:max-w-none sm:text-sm">
                    Revisa tus horarios, consulta su estado o canc&eacute;lalos.
                  </p>
                </div>
                <span className="mt-[3px] whitespace-nowrap rounded-full bg-[#eaf2e9] px-[9px] py-[7px] text-[10px] font-bold text-[#426a50] sm:px-3 sm:py-2 sm:text-[11px]">
                  {turnos(visible.length)}
                </span>
              </div>

              {error && (
                <Alert type="error" title="No pudimos cargar tus reservas" className="mb-4">
                  {error}
                </Alert>
              )}

              {cancelError && (
                <Alert
                  type="error"
                  title="No se pudo cancelar"
                  onDismiss={() => setCancelError(null)}
                  dismissible
                  className="mb-4"
                >
                  {cancelError}
                </Alert>
              )}

              {cancelSuccess && (
                <Alert
                  type="success"
                  title="Reserva cancelada"
                  onDismiss={() => setCancelSuccess(false)}
                  dismissible
                  className="mb-4"
                >
                  Tu reserva fue cancelada y el horario qued&oacute; libre.
                </Alert>
              )}

              {uploadSuccess && (
                <Alert
                  type="success"
                  title="Comprobante enviado"
                  onDismiss={() => setUploadSuccess(false)}
                  dismissible
                  className="mb-4"
                >
                  El administrador revisar&aacute; tu pago y te confirmar&aacute; por aqu&iacute;.
                </Alert>
              )}

              {user && unpaidCount > 0 && (
                <div className="mb-4 flex flex-col gap-3 rounded-[17px] border border-[#cfe5d3] bg-[#f1f8f1] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <strong className="block font-manrope text-sm font-bold text-sp-ink">
                      {unpaidCount === 1
                        ? 'Tienes 1 reserva confirmada por pagar'
                        : `Tienes ${unpaidCount} reservas confirmadas por pagar`}
                    </strong>
                    <span className="text-xs text-sp-muted">
                      Sube tu comprobante: puedes enviar uno o varios e indicar a qu&eacute; reservas
                      corresponde cada uno.
                    </span>
                  </div>
                  <button type="button" className={`${BTN_PRIMARY} sm:min-w-[190px]`} onClick={() => openUpload([])}>
                    Subir comprobante
                  </button>
                </div>
              )}
              {user && unpaidCount > 0 && (
                <PaymentInstructions
                  amount={unpaidTotal}
                  count={unpaidCount}
                  info={paymentInfo}
                  loading={paymentLoading}
                  failed={paymentFailed}
                />
              )}

              <div role="tablist" aria-label="Filtrar reservas" className="mb-4 flex gap-2 overflow-x-auto pb-1">
                {FILTER_TABS.map((tab) => {
                  const selected = filter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      id={`tab-${tab.key}`}
                      aria-selected={selected}
                      aria-controls="reservations-panel"
                      onClick={() => setFilter(tab.key)}
                      className={`whitespace-nowrap rounded-full border px-4 py-2 font-manrope text-xs font-bold transition-colors ${
                        selected
                          ? 'border-sp-green bg-sp-green text-white'
                          : 'border-[#dce4dc] bg-white text-[#526258] hover:border-[#9eb4a2]'
                      }`}
                    >
                      {tab.label} ({buckets[tab.key].length})
                    </button>
                  );
                })}
              </div>

              <section
                id="reservations-panel"
                role="tabpanel"
                aria-labelledby={`tab-${filter}`}
                className="overflow-hidden rounded-[17px] border border-[#edf0eb] bg-white shadow-[0_8px_24px_#22362408] sm:rounded-[20px]"
              >
                <div className="grid grid-cols-[1fr_85px_30px] gap-2 border-b border-sp-line bg-[#fafbf8] px-[13px] py-3 text-[9px] font-bold uppercase tracking-[1.1px] text-[#8a968e] sm:grid-cols-[1fr_126px_34px] sm:gap-3.5 sm:px-[22px] sm:py-3.5 sm:text-[10px]">
                  <span>Cancha y horario</span>
                  <span className="text-right">Precio</span>
                  <span />
                </div>

                {visible.length === 0 ? (
                  <div className="px-5 py-[42px] text-center text-sp-muted">
                    <strong className="mb-1.5 block font-manrope text-[15px] font-bold text-sp-ink">
                      {empty.title}
                    </strong>
                    {empty.text}
                    {filter === 'upcoming' && (
                      <div className="mt-5">
                        <Link to="/" className={`${BTN_PRIMARY} px-6`}>
                          Reservar una cancha {'\u2192'}
                        </Link>
                      </div>
                    )}
                  </div>
                ) : (
                  visible.map((reservation) => (
                    <ReservationRow
                      key={reservation.id}
                      reservation={reservation}
                      onViewDetails={setSelectedReservation}
                      onCancel={setReservationToCancel}
                    />
                  ))
                )}

                <div className="flex items-center justify-between border-t border-sp-line bg-[#fbfcfa] px-3.5 py-[17px] sm:px-[22px] sm:py-5">
                  <div className="text-xs text-[#647168] sm:text-[13px]">
                    {filter === 'cancelled' ? 'Total cancelado' : 'Total de las reservas'}
                    <small className="mt-1 block text-[10px] text-[#929d95]">{turnos(visible.length)}</small>
                  </div>
                  <div className="text-right">
                    <small className="mb-[3px] block text-[10px] uppercase tracking-[1px] text-[#7c8980]">
                      Total
                    </small>
                    <strong className="font-manrope text-[22px] font-extrabold tracking-[-0.5px] sm:text-2xl">
                      {money(total)}
                    </strong>
                  </div>
                </div>
              </section>

              <div className="mt-5 flex justify-between gap-[9px] sm:gap-3">
                <button type="button" onClick={() => void refresh()} className={`${BTN_SECONDARY} min-w-[115px]`}>
                  Actualizar
                </button>
                <Link to="/" className={`${BTN_PRIMARY} flex-1 sm:min-w-[210px] sm:flex-none`}>
                  Nueva reserva &nbsp;{'\u2192'}
                </Link>
              </div>

              <p className="mt-[26px] flex items-center justify-center gap-[7px] text-[9px] text-[#8a968e] sm:mt-4 sm:text-[10px]">
                <span aria-hidden="true">{'\u2667'}</span> &nbsp;
                {'Tus reservas se actualizan solas cuando cambian.'}
              </p>
            </>
          )}
        </section>
      </div>

      <ReservationDetailModal
        reservation={selectedReservation}
        onClose={() => setSelectedReservation(null)}
        onUploadComprobante={(reservation) => openUpload([reservation.id])}
      />

      {user && (
        <UploadComprobanteModal
          isOpen={uploadOpen}
          onClose={() => setUploadOpen(false)}
          userId={user.id}
          reservations={payable}
          initialSelectedIds={uploadInitialIds}
          onUploaded={() => {
            setUploadSuccess(true);
            void refresh();
          }}
        />
      )}

      <CancelConfirmationModal
        reservation={reservationToCancel}
        onClose={() => setReservationToCancel(null)}
        onConfirm={handleCancelReservation}
        isCancelling={isCancelling}
      />
    </div>
  );
};

export default MyReservationsPage;