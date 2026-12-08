import React, { useMemo, useState } from 'react';
import { Button, Modal } from '@/components';
import WhatsAppButton from '@/components/common/WhatsAppButton';
import { formatPriceToPEN } from '@/lib/currencyUtils';
import { formatDateToDD_MM_AAAA } from '@/lib/dateUtils';
import {
  FOLLOW_UP_TEMPLATES,
  createPaymentFollowUpMessage,
  isValidWhatsAppNumber,
  type FollowUpTemplateId,
} from '@/lib/whatsappUtils';
import { PaymentStatus, ReservationStatus, type Reservation } from '@/types';

interface ClientMessageModalProps {
  customerName: string;
  customerPhone: string;
  /** Every reservation of the client the administrator can mention */
  reservations: Reservation[];
  /** Reservation the administrator started from: it is already ticked */
  initialReservationId: string;
  /** Payment state of a reservation, as the table shows it */
  getStatusLabel: (reservation: Reservation) => string;
  onClose: () => void;
}

const byDateAsc = (a: Reservation, b: Reservation) =>
  a.date.localeCompare(b.date) || a.start_hour - b.start_hour || a.court_id - b.court_id;

const formatTime = (hour: number) => `${hour.toString().padStart(2, '0')}:00`;

/** The template that fits the payment state of the reservation. */
const suggestTemplate = (reservation: Reservation | undefined): FollowUpTemplateId => {
  if (!reservation) return 'custom';
  if (
    reservation.status === ReservationStatus.REJECTED ||
    reservation.payment_status === PaymentStatus.REJECTED
  ) {
    return 'rejected';
  }
  return reservation.payment_status === PaymentStatus.PENDING ? 'unpaid' : 'custom';
};

const templateText = (id: FollowUpTemplateId) =>
  FOLLOW_UP_TEMPLATES.find((t) => t.id === id)?.text ?? '';

/**
 * Lets the administrator write to a client about their payments: a ready-made text or their
 * own, and the reservations the message is about. Opens WhatsApp with the message filled in.
 * Mount it only while it is open, so it starts fresh each time.
 */
const ClientMessageModal: React.FC<ClientMessageModalProps> = ({
  customerName,
  customerPhone,
  reservations,
  initialReservationId,
  getStatusLabel,
  onClose,
}) => {
  const sorted = useMemo(() => [...reservations].sort(byDateAsc), [reservations]);
  const initial = reservations.find((r) => r.id === initialReservationId);

  const [templateId, setTemplateId] = useState<FollowUpTemplateId>(suggestTemplate(initial));
  const [body, setBody] = useState(templateText(suggestTemplate(initial)));
  const [selectedIds, setSelectedIds] = useState<string[]>([initialReservationId]);

  const chooseTemplate = (id: FollowUpTemplateId) => {
    setTemplateId(id);
    setBody(templateText(id));
  };

  const toggle = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const message = useMemo(
    () =>
      createPaymentFollowUpMessage(
        customerName,
        body,
        sorted
          .filter((r) => selectedIds.includes(r.id))
          .map((r) => ({
            courtName: `Cancha ${r.court_id}`,
            date: formatDateToDD_MM_AAAA(r.date),
            hour: r.start_hour,
            price: r.price,
          }))
      ),
    [customerName, body, sorted, selectedIds]
  );

  const canSend = isValidWhatsAppNumber(customerPhone);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`Mensaje para ${customerName}`}
      size="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cerrar
          </Button>
          {canSend && (
            <WhatsAppButton
              phone={customerPhone}
              recipientName={customerName}
              message={message}
              label="Abrir WhatsApp"
            />
          )}
        </>
      }
    >
      <div className="space-y-4">
        <div>
          <label htmlFor="followUpTemplate" className="block text-sm font-medium text-gray-700 mb-1">
            Tipo de mensaje
          </label>
          <select
            id="followUpTemplate"
            value={templateId}
            onChange={(e) => chooseTemplate(e.target.value as FollowUpTemplateId)}
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
          >
            {FOLLOW_UP_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="followUpBody" className="block text-sm font-medium text-gray-700 mb-1">
            Texto del mensaje
          </label>
          <textarea
            id="followUpBody"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={4}
            placeholder="Escribe tu mensaje..."
            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent resize-none"
          />
          <p className="mt-1 text-xs text-gray-500">
            Puedes editar el texto. El saludo y las reservas marcadas se agregan solos.
          </p>
        </div>

        <fieldset>
          <legend className="block text-sm font-medium text-gray-700 mb-1">
            Reservas incluidas en el mensaje
          </legend>
          <ul className="divide-y divide-gray-100 border border-gray-200 rounded-lg max-h-48 overflow-y-auto">
            {sorted.map((r) => (
              <li key={r.id}>
                <label className="flex items-start gap-3 px-3 py-2 cursor-pointer hover:bg-gray-50">
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(r.id)}
                    onChange={() => toggle(r.id)}
                    className="mt-1"
                  />
                  <span className="text-sm text-gray-800">
                    Cancha {r.court_id} &middot; {formatDateToDD_MM_AAAA(r.date)} &middot;{' '}
                    {formatTime(r.start_hour)} &ndash; {formatTime(r.start_hour + 1)} &middot;{' '}
                    {formatPriceToPEN(r.price)}
                    <span className="block text-xs text-gray-500">{getStatusLabel(r)}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>

        <div>
          <p className="block text-sm font-medium text-gray-700 mb-1">Vista previa</p>
          <pre
            data-testid="follow-up-preview"
            className="whitespace-pre-wrap break-words rounded-lg bg-gray-50 border border-gray-200 p-3 text-sm text-gray-800 font-sans"
          >
            {message}
          </pre>
          {!canSend && (
            <p className="mt-2 text-sm text-red-600">
              El tel&eacute;fono de este cliente no sirve para WhatsApp.
            </p>
          )}
        </div>
      </div>
    </Modal>
  );
};

export default ClientMessageModal;
