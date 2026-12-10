import React, { useState } from 'react';
import { formatPriceToPEN } from '@/lib/currencyUtils';
import {
  formatPhoneForDisplay,
  generateWhatsAppLink,
  isValidWhatsAppNumber,
} from '@/lib/whatsappUtils';
import { hasPaymentAccounts, type PaymentInfo } from '@/hooks/usePaymentInfo';

interface PaymentInstructionsProps {
  /** Total of the reservations still to pay */
  amount: number;
  /** How many reservations that total covers */
  count: number;
  /** Accounts of the club; null until they are loaded */
  info: PaymentInfo | null;
  loading?: boolean;
  /** The accounts could not be loaded */
  failed?: boolean;
}

const HELP_MESSAGE = 'Hola, tengo una consulta sobre el pago de mi reserva.';

/** Copies a number to the clipboard and says so for a moment. */
const CopyButton: React.FC<{ value: string; label: string }> = ({ value, label }) => {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // No clipboard (old browser or no permission): the number is on screen to copy by hand
    }
  };

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label={`Copiar ${label}`}
      className="rounded-lg border border-[#dce4dc] bg-white px-2 py-1 text-[11px] font-semibold text-[#526258] hover:border-[#9eb4a2]"
    >
      {copied ? 'Copiado' : 'Copiar'}
    </button>
  );
};

const Line: React.FC<{ label: string; value: string; copyLabel: string; display?: string }> = ({
  label,
  value,
  copyLabel,
  display,
}) => (
  <div className="flex items-center justify-between gap-3">
    <div className="min-w-0">
      <span className="block text-[10px] uppercase tracking-[0.8px] text-[#7c8980]">{label}</span>
      <strong className="block break-all font-manrope text-sm text-sp-ink">{display ?? value}</strong>
    </div>
    <CopyButton value={value} label={copyLabel} />
  </div>
);

/**
 * Tells a client how to pay what they owe: the amount, and the accounts of the club (Yape with
 * its QR, Plin, bank transfer). Shown in "Mis reservas" while there are confirmed reservations
 * without a comprobante.
 */
const PaymentInstructions: React.FC<PaymentInstructionsProps> = ({
  amount,
  count,
  info,
  loading = false,
  failed = false,
}) => {
  const canWrite = info ? isValidWhatsAppNumber(info.whatsappNumber) : false;

  return (
    <section
      aria-label={'C\u00f3mo pagar'}
      className="mb-4 rounded-[17px] border border-[#cfe5d3] bg-white p-4 sm:p-5"
    >
      <h3 className="font-manrope text-sm font-bold text-sp-ink">C&oacute;mo pagar</h3>
      <p className="mt-1 text-xs text-sp-muted">
        Monto a pagar:{' '}
        <strong className="font-manrope text-sm text-sp-ink">{formatPriceToPEN(amount)}</strong>
        {count > 1 ? ` (${count} reservas)` : ''}. Paga con cualquiera de estos medios y luego sube tu
        comprobante.
      </p>

      {loading && !info && (
        <p role="status" className="mt-3 text-xs text-sp-muted">
          Cargando las cuentas de pago...
        </p>
      )}

      {failed && !info && (
        <p role="alert" className="mt-3 text-xs text-[#a8503e]">
          No pudimos cargar las cuentas de pago. Actualiza la p&aacute;gina o escr&iacute;bele al club.
        </p>
      )}

      {info && hasPaymentAccounts(info) && (
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {(info.yapeNumber || info.yapeQrUrl) && (
            <div className="space-y-2 rounded-xl bg-[#f6f9f5] p-3">
              <strong className="block font-manrope text-xs text-[#526258]">Yape</strong>
              {info.yapeNumber && (
                <Line
                  label={'N\u00famero'}
                  value={info.yapeNumber}
                  display={formatPhoneForDisplay(info.yapeNumber)}
                  copyLabel={'n\u00famero de Yape'}
                />
              )}
              {info.yapeQrUrl && (
                <img
                  src={info.yapeQrUrl}
                  alt={'C\u00f3digo QR de Yape'}
                  className="mx-auto h-40 w-40 rounded-lg border border-[#dce4dc] bg-white object-contain"
                />
              )}
            </div>
          )}

          {info.plinNumber && (
            <div className="space-y-2 rounded-xl bg-[#f6f9f5] p-3">
              <strong className="block font-manrope text-xs text-[#526258]">Plin</strong>
              <Line
                label={'N\u00famero'}
                value={info.plinNumber}
                display={formatPhoneForDisplay(info.plinNumber)}
                copyLabel={'n\u00famero de Plin'}
              />
            </div>
          )}

          {(info.bankAccount || info.bankCci) && (
            <div className="space-y-2 rounded-xl bg-[#f6f9f5] p-3">
              <strong className="block font-manrope text-xs text-[#526258]">
                Transferencia bancaria{info.bankName ? ` \u00b7 ${info.bankName}` : ''}
              </strong>
              {info.bankAccount && (
                <Line label="Cuenta" value={info.bankAccount} copyLabel={'n\u00famero de cuenta'} />
              )}
              {info.bankCci && <Line label="CCI" value={info.bankCci} copyLabel="CCI" />}
            </div>
          )}
        </div>
      )}

      {info && !hasPaymentAccounts(info) && (
        <p className="mt-3 text-xs text-sp-muted">
          El club a&uacute;n no public&oacute; sus cuentas de pago. Escr&iacute;bele para coordinar el pago.
        </p>
      )}

      {info && canWrite && (
        <a
          href={generateWhatsAppLink(info.whatsappNumber, HELP_MESSAGE)}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center rounded-lg border border-green-200 bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 hover:bg-green-100"
        >
          Consultar al club por WhatsApp
        </a>
      )}
    </section>
  );
};

export default PaymentInstructions;