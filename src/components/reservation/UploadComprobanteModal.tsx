import React, { useEffect, useMemo, useState } from 'react';
import Modal from '@/components/common/Modal';
import { uploadComprobante, COMPROBANTE_MAX_BYTES } from '@/api/comprobantes';
import { validateImageFile } from '@/lib/imageUtils';
import { describeSlot, money } from '@/lib/bookingFormat';
import { PaymentStatus } from '@/types';
import type { Reservation } from '@/types';

interface UploadComprobanteModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  /** Reservations that accept a comprobante */
  reservations: Reservation[];
  /** Reservations checked in the first comprobante (all of them when empty) */
  initialSelectedIds?: string[];
  /** Called after at least one comprobante was saved */
  onUploaded: () => void;
}

interface Card {
  key: number;
  file: File | null;
  selected: string[];
  error: string | null;
}

const BTN =
  'inline-flex h-11 items-center justify-center rounded-[13px] border px-4 font-manrope text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const BTN_SECONDARY = `${BTN} border-[#dce4dc] bg-white text-[#526258] hover:border-[#9eb4a2]`;
const BTN_PRIMARY = `${BTN} border-sp-green bg-sp-green text-white hover:bg-[#18543e]`;

const FilePreview: React.FC<{ file: File }> = ({ file }) => {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  return url ? (
    <img src={url} alt="" className="h-14 w-14 flex-none rounded-lg border border-sp-line object-cover" />
  ) : null;
};

const slotLabel = (r: Reservation) => {
  const slot = describeSlot(r.date, r.start_hour, r.court_id);
  return `${slot.court} \u00b7 ${slot.month} ${slot.dayNumber} \u00b7 ${slot.time}`;
};

/**
 * Upload one or more comprobantes. Each comprobante says which reservations it
 * pays for: all of them or only some.
 */
const UploadComprobanteModal: React.FC<UploadComprobanteModalProps> = ({
  isOpen,
  onClose,
  userId,
  reservations,
  initialSelectedIds,
  onUploaded,
}) => {
  const [cards, setCards] = useState<Card[]>([]);
  const [nextKey, setNextKey] = useState(2);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  const allIds = useMemo(() => reservations.map((r) => r.id), [reservations]);
  const byId = useMemo(() => new Map(reservations.map((r) => [r.id, r])), [reservations]);

  // Start with one comprobante every time the modal opens
  useEffect(() => {
    if (!isOpen) return;
    const preselected = (initialSelectedIds ?? []).filter((id) => allIds.includes(id));
    setCards([{ key: 1, file: null, selected: preselected.length > 0 ? preselected : allIds, error: null }]);
    setNextKey(2);
    setBusy(false);
    setSummary(null);
    // Only when it opens: the list can change while uploading
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const updateCard = (key: number, patch: Partial<Card>) =>
    setCards((prev) => prev.map((c) => (c.key === key ? { ...c, ...patch } : c)));

  const handleFile = (key: number, event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const invalid = validateImageFile(file, COMPROBANTE_MAX_BYTES);
    updateCard(key, invalid ? { file: null, error: invalid } : { file, error: null });
  };

  const toggleReservation = (card: Card, id: string) => {
    const selected = card.selected.includes(id)
      ? card.selected.filter((x) => x !== id)
      : [...card.selected, id];
    updateCard(card.key, { selected, error: null });
  };

  const toggleAll = (card: Card) =>
    updateCard(card.key, {
      selected: card.selected.length === allIds.length ? [] : allIds,
      error: null,
    });

  const addCard = () => {
    setCards((prev) => [...prev, { key: nextKey, file: null, selected: [], error: null }]);
    setNextKey((k) => k + 1);
  };

  const removeCard = (key: number) => setCards((prev) => prev.filter((c) => c.key !== key));

  const handleSubmit = async () => {
    // Validate everything before uploading anything
    let invalid = false;
    const checked = cards.map((card) => {
      const error = !card.file
        ? 'Elige la imagen del comprobante.'
        : card.selected.length === 0
        ? 'Elige al menos una reserva para este comprobante.'
        : null;
      if (error) invalid = true;
      return { ...card, error };
    });
    setCards(checked);
    if (invalid) return;

    setBusy(true);
    setSummary(null);

    const failed: Card[] = [];
    let saved = 0;
    for (const card of checked) {
      const result = await uploadComprobante({
        userId,
        file: card.file as File,
        reservationIds: card.selected,
      });
      if (result.success) saved += 1;
      else failed.push({ ...card, error: result.error ?? 'No se pudo subir el comprobante.' });
    }

    setBusy(false);
    if (saved > 0) onUploaded();

    if (failed.length === 0) {
      onClose();
      return;
    }

    // Keep only the ones that failed so they can be retried
    setCards(failed);
    setSummary(
      saved > 0
        ? `Se guardaron ${saved} de ${checked.length} comprobantes. Revisa los que faltan.`
        : null
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={busy ? () => {} : onClose}
      title="Subir comprobante"
      size="lg"
      footer={
        <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:justify-between">
          <button type="button" className={BTN_SECONDARY} onClick={addCard} disabled={busy}>
            + Agregar otro comprobante
          </button>
          <div className="flex gap-2.5">
            <button type="button" className={`${BTN_SECONDARY} flex-1`} onClick={onClose} disabled={busy}>
              Cancelar
            </button>
            <button
              type="button"
              className={`${BTN_PRIMARY} flex-1`}
              onClick={() => void handleSubmit()}
              disabled={busy || cards.length === 0}
            >
              {busy ? 'Enviando...' : cards.length > 1 ? `Enviar ${cards.length} comprobantes` : 'Enviar comprobante'}
            </button>
          </div>
        </div>
      }
    >
      <div className="font-dm text-sp-ink">
        <p className="mb-4 text-xs text-sp-muted">
          Sube la captura de tu pago (Yape, Plin o transferencia). Si pagaste varias reservas
          juntas, un solo comprobante puede cubrirlas todas; si hiciste varios pagos, agrega un
          comprobante por cada uno.
        </p>

        {summary && (
          <p role="status" className="mb-3 rounded-lg bg-[#fdf3dc] px-3 py-2 text-xs text-[#8a6416]">
            {summary}
          </p>
        )}

        <div className="space-y-4">
          {cards.map((card, index) => {
            const number = index + 1;
            const allSelected = card.selected.length === allIds.length && allIds.length > 0;
            const subtotal = card.selected.reduce((sum, id) => sum + (byId.get(id)?.price ?? 0), 0);

            return (
              <section
                key={card.key}
                aria-label={`Comprobante ${number}`}
                className="rounded-[14px] border border-sp-line bg-[#fafbf8] p-3.5"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-manrope text-[13px] font-bold">Comprobante {number}</h3>
                  {cards.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeCard(card.key)}
                      disabled={busy}
                      className="text-xs font-semibold text-[#a8503e] hover:underline disabled:opacity-50"
                    >
                      Quitar
                    </button>
                  )}
                </div>

                <div className="mb-3 flex items-center gap-3">
                  {card.file && <FilePreview file={card.file} />}
                  <label className={`${BTN_SECONDARY} cursor-pointer`}>
                    {card.file ? 'Cambiar imagen' : 'Elegir imagen'}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label={`Imagen del comprobante ${number}`}
                      className="sr-only"
                      disabled={busy}
                      onChange={(e) => handleFile(card.key, e)}
                    />
                  </label>
                  {card.file && (
                    <span className="min-w-0 truncate text-xs text-sp-muted">{card.file.name}</span>
                  )}
                </div>

                <fieldset disabled={busy} className="min-w-0">
                  <legend className="mb-2 text-xs font-bold text-[#526258]">
                    {'\u00bfA qu\u00e9 reservas corresponde?'}
                  </legend>

                  {allIds.length > 1 && (
                    <label className="mb-1.5 flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] font-semibold hover:bg-white">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={() => toggleAll(card)}
                        aria-label={`Todas las reservas (${allIds.length}) en el comprobante ${number}`}
                      />
                      Todas las reservas ({allIds.length})
                    </label>
                  )}

                  <ul className="space-y-0.5">
                    {reservations.map((reservation) => (
                      <li key={reservation.id}>
                        <label className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] hover:bg-white">
                          <input
                            type="checkbox"
                            checked={card.selected.includes(reservation.id)}
                            onChange={() => toggleReservation(card, reservation.id)}
                            aria-label={`${slotLabel(reservation)} en el comprobante ${number}`}
                          />
                          <span className="min-w-0 flex-1">
                            {slotLabel(reservation)}
                            {reservation.payment_status === PaymentStatus.VOUCHER_RECEIVED && (
                              <span className="ml-1.5 text-[10px] text-[#35639c]">
                                (ya tiene un comprobante en revisi&oacute;n)
                              </span>
                            )}
                          </span>
                          <span className="font-manrope text-xs font-bold">{money(reservation.price)}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </fieldset>

                <p className="mt-2 text-right text-[11px] text-sp-muted">
                  {card.selected.length} {card.selected.length === 1 ? 'turno seleccionado' : 'turnos seleccionados'} &middot;{' '}
                  <strong className="font-manrope text-sp-ink">{money(subtotal)}</strong>
                </p>

                {card.error && (
                  <p role="alert" className="mt-2 text-xs text-red-600">
                    {card.error}
                  </p>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </Modal>
  );
};

export default UploadComprobanteModal;