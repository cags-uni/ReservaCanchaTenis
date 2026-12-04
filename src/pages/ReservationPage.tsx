import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Alert } from '@/components';
import { createReservation } from '@/api/reservation';
import { useAuth, useBookingSelection, bookingKey, sortBookings } from '@/hooks';
import type { BookingItem } from '@/hooks';
import useToast from '@/hooks/useToast';
import { describeSlot, money, turnos } from '@/lib/bookingFormat';
import PhoneField from '@/components/common/PhoneField';
import {
  DEFAULT_COUNTRY_ISO,
  buildInternationalPhone,
  getCountry,
  splitInternationalPhone,
  validateLocalNumber,
} from '@/lib/phone';

// ============================================
// Helpers
// ============================================

const describe = (item: BookingItem) => describeSlot(item.date, item.hour, item.courtId);

interface FailedBooking {
  item: BookingItem;
  message: string;
}

interface FormErrors {
  name?: string;
  phone?: string;
}

const INPUT_BASE =
  'h-11 w-full rounded-[11px] border bg-white px-3 text-[13px] font-medium text-sp-ink outline-none placeholder:text-[#a6b0a8] focus:border-[#73a386] focus:shadow-[0_0_0_3px_#1f674d12] disabled:opacity-60 sm:h-[45px]';

// ============================================
// Page
// ============================================

const ReservationPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const selection = useBookingSelection();

  // Player details. `null` means "untouched", so the profile values are used
  // (they may still be loading when the page opens).
  const [nameInput, setNameInput] = useState<string | null>(null);
  const [countryInput, setCountryInput] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [failures, setFailures] = useState<FailedBooking[]>([]);

  const items = useMemo(() => sortBookings(selection.items), [selection.items]);

  const savedPhone = useMemo(
    () => (user?.phone ? splitInternationalPhone(user.phone) : null),
    [user?.phone]
  );
  const playerName = nameInput ?? user?.full_name ?? '';
  const countryIso = countryInput ?? savedPhone?.iso ?? DEFAULT_COUNTRY_ISO;
  const phoneNumber = phoneInput ?? savedPhone?.number ?? '';
  const country = getCountry(countryIso);

  const goBack = () => navigate('/');

  const clearError = (field: keyof FormErrors) => {
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const handleConfirm = async () => {
    if (items.length === 0 || submitting) return;

    if (!user) {
      showToast({
        type: 'error',
        title: 'Inicia sesi\u00f3n',
        message: 'Necesitas iniciar sesi\u00f3n para confirmar tu reserva.',
      });
      return;
    }

    const nextErrors: FormErrors = {};
    if (playerName.trim().length < 2) {
      nextErrors.name = 'Ingresa el nombre del tenista.';
    }
    const phoneError = validateLocalNumber(countryIso, phoneNumber);
    if (phoneError) nextErrors.phone = phoneError;

    if (nextErrors.name || nextErrors.phone) {
      setErrors(nextErrors);
      showToast({ type: 'warning', title: 'Completa tu nombre y n\u00famero de WhatsApp' });
      document.getElementById(nextErrors.name ? 'player-name' : 'player-phone')?.focus();
      return;
    }

    const phone = buildInternationalPhone(countryIso, phoneNumber);
    setErrors({});
    setFailures([]);
    setSubmitting(true);

    const failed: FailedBooking[] = [];
    const bookedKeys: string[] = [];

    // One at a time: each request re-checks availability for its own slot.
    for (const item of items) {
      try {
        const result = await createReservation({
          courtId: item.courtId,
          date: item.date,
          startHour: item.hour,
          customerName: playerName.trim(),
          customerPhone: phone,
          paymentMethod: 'yape',
          price: item.price,
          userId: user.id,
        });
        if (result.success) {
          bookedKeys.push(bookingKey(item));
        } else {
          failed.push({
            item,
            message: result.message || result.error || 'No se pudo reservar este horario.',
          });
        }
      } catch (err) {
        failed.push({
          item,
          message: err instanceof Error ? err.message : 'No se pudo reservar este horario.',
        });
      }
    }

    if (bookedKeys.length > 0) {
      // Fallback lookup key for "Mis reservas" when there is no session
      try {
        localStorage.setItem('customerPhone', phone);
      } catch {
        /* storage unavailable */
      }
      selection.removeMany(bookedKeys);
    }

    setSubmitting(false);

    if (failed.length === 0) {
      showToast({
        type: 'success',
        title: '\u00a1Solicitud enviada!',
        message: `${turnos(bookedKeys.length)} solicitado${bookedKeys.length === 1 ? '' : 's'}. Cuando el administrador lo confirme, sube tu comprobante de pago desde Mis reservas.`,
      });
      navigate('/my-reservations');
      return;
    }

    setFailures(failed);
    showToast({
      type: bookedKeys.length > 0 ? 'warning' : 'error',
      title:
        bookedKeys.length > 0
          ? `Se reservaron ${bookedKeys.length} de ${bookedKeys.length + failed.length} turnos`
          : 'No se pudo completar la reserva',
      message: 'Revisa los horarios que no se pudieron reservar.',
    });
  };

  return (
    <div className="font-dm text-sp-ink">
      <div className="mx-auto max-w-[1120px] px-3.5 pb-[34px] pt-6 sm:px-[34px] sm:pb-[54px] sm:pt-8">
        <section className="mx-auto max-w-[810px]">
          <button
            type="button"
            onClick={goBack}
            className="mb-[22px] inline-flex items-center gap-2 text-[13px] font-semibold text-[#68766e] hover:text-sp-green sm:mb-[25px]"
          >
            {'\u2190'} <span>Volver a elegir horarios</span>
          </button>

          <div className="mb-2.5 text-[10px] font-bold uppercase tracking-[1.7px] text-sp-green">
            {'\u00daltimo paso'}
          </div>
          <div className="mb-[18px] flex items-start justify-between gap-2 sm:mb-[23px] sm:items-end">
            <div>
              <h1 className="mb-1.5 font-manrope text-[27px] font-extrabold tracking-[-1.2px] text-sp-ink sm:text-[31px]">
                Resumen de reserva
              </h1>
              <p className="max-w-[260px] text-xs leading-normal text-sp-muted sm:max-w-none sm:text-sm">
                Revisa tus horarios antes de confirmar.
              </p>
            </div>
            <span className="mt-[3px] whitespace-nowrap rounded-full bg-[#eaf2e9] px-[9px] py-[7px] text-[10px] font-bold text-[#426a50] sm:px-3 sm:py-2 sm:text-[11px]">
              {turnos(items.length)}
            </span>
          </div>

          {failures.length > 0 && (
            <div className="mb-4">
              <Alert type="error" title="No se pudieron reservar estos horarios">
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {failures.map(({ item, message }) => {
                    const d = describe(item);
                    return (
                      <li key={bookingKey(item)}>
                        {d.court}, {d.month} {d.dayNumber} {'\u00b7'} {d.time}: {message}
                      </li>
                    );
                  })}
                </ul>
              </Alert>
            </div>
          )}

          <section
            aria-label="Horarios seleccionados"
            className="overflow-hidden rounded-[17px] border border-[#edf0eb] bg-white shadow-[0_8px_24px_#22362408] sm:rounded-[20px]"
          >
            <div className="grid grid-cols-[1fr_85px_30px] gap-2 border-b border-sp-line bg-[#fafbf8] px-[13px] py-3 text-[9px] font-bold uppercase tracking-[1.1px] text-[#8a968e] sm:grid-cols-[1fr_126px_34px] sm:gap-3.5 sm:px-[22px] sm:py-3.5 sm:text-[10px]">
              <span>Cancha y horario</span>
              <span className="text-right">Precio</span>
              <span />
            </div>

            {items.length === 0 ? (
              <div className="px-5 py-[42px] text-center text-sp-muted">
                <strong className="mb-1.5 block font-manrope text-[15px] font-bold text-sp-ink">
                  No tienes horarios seleccionados
                </strong>
                Vuelve a la agenda para elegir tus turnos.
              </div>
            ) : (
              items.map((item) => {
                const d = describe(item);
                const key = bookingKey(item);
                return (
                  <article
                    key={key}
                    className="grid grid-cols-[1fr_85px_30px] items-center gap-2 border-b border-sp-line px-3 py-4 last:border-b-0 sm:grid-cols-[1fr_126px_34px] sm:gap-3.5 sm:px-[22px] sm:py-[19px]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
                      <div className="flex h-11 w-10 flex-none flex-col items-center justify-center rounded-[11px] bg-[#eef6ed] leading-[1.1] text-sp-green sm:h-12 sm:w-[45px] sm:rounded-[13px]">
                        <small className="text-[9px] font-bold tracking-[0.8px]">{d.day}</small>
                        <strong className="font-manrope text-lg font-bold">{d.dayNumber}</strong>
                      </div>
                      <div className="min-w-0">
                        <h2 className="mb-[5px] font-manrope text-xs font-bold text-sp-ink sm:text-sm">
                          {d.court}
                        </h2>
                        <p className="text-[10px] leading-normal text-sp-muted sm:text-xs">
                          {d.month} {d.dayNumber}
                          <span className="mx-[5px] text-[#b7c0b9]">{'\u00b7'}</span>
                          {d.time}
                        </p>
                      </div>
                    </div>
                    <div className="whitespace-nowrap text-right font-manrope text-xs font-bold sm:text-sm">
                      {money(item.price)}
                      <small className="mt-1 block font-dm text-[9px] font-medium text-[#8a968e] sm:text-[10px]">
                        1 hora
                      </small>
                    </div>
                    <button
                      type="button"
                      aria-label={`Quitar ${d.court}, ${d.month} ${d.dayNumber}, ${d.time}`}
                      title="Quitar reserva"
                      disabled={submitting}
                      onClick={() => selection.remove(key)}
                      className="grid h-[29px] w-[29px] place-items-center rounded-[9px] text-[19px] text-[#a6b0a8] hover:bg-[#fbefeb] hover:text-[#bb6652] disabled:opacity-40 sm:h-8 sm:w-8"
                    >
                      {'\u00d7'}
                    </button>
                  </article>
                );
              })
            )}

            <div className="flex items-center justify-between border-t border-sp-line bg-[#fbfcfa] px-3.5 py-[17px] sm:px-[22px] sm:py-5">
              <div className="text-xs text-[#647168] sm:text-[13px]">
                Total de la reserva
                <small className="mt-1 block text-[10px] text-[#929d95]">
                  {items.length} {items.length === 1 ? 'turno seleccionado' : 'turnos seleccionados'}
                </small>
              </div>
              <div className="text-right">
                <small className="mb-[3px] block text-[10px] uppercase tracking-[1px] text-[#7c8980]">
                  Total a pagar
                </small>
                <strong className="font-manrope text-[22px] font-extrabold tracking-[-0.5px] sm:text-2xl">
                  {money(selection.total)}
                </strong>
              </div>
            </div>
          </section>

          {items.length > 0 && (
            <section
              aria-labelledby="player-heading"
              className="mt-[13px] rounded-[17px] border border-[#edf0eb] bg-white px-3.5 py-[18px] shadow-[0_8px_24px_#22362408] sm:mt-[17px] sm:rounded-[20px] sm:px-[22px] sm:pb-[22px] sm:pt-[21px]"
            >
              <h2 id="player-heading" className="mb-[5px] font-manrope text-[15px] font-bold text-sp-ink">
                Datos del tenista
              </h2>
              <p className="mb-[17px] text-[11px] leading-normal text-sp-muted sm:text-xs">
                Usaremos estos datos para identificar tu reserva y enviarte la confirmaci&oacute;n.
              </p>

              <div className="grid gap-3 sm:grid-cols-2 sm:gap-[13px]">
                <div>
                  <label
                    htmlFor="player-name"
                    className="mb-[7px] block text-[11px] font-bold text-[#536258]"
                  >
                    Nombre del tenista
                  </label>
                  <input
                    id="player-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Ej. Mar&iacute;a Castillo"
                    maxLength={100}
                    required
                    value={playerName}
                    disabled={submitting}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? 'player-name-error' : undefined}
                    onChange={(e) => {
                      setNameInput(e.target.value);
                      clearError('name');
                    }}
                    className={`${INPUT_BASE} ${errors.name ? 'border-red-400' : 'border-[#dfe6df]'}`}
                  />
                  {errors.name && (
                    <p id="player-name-error" role="alert" className="mt-1.5 text-xs text-red-600">
                      {errors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="player-phone"
                    className="mb-[7px] block text-[11px] font-bold text-[#536258]"
                  >
                    {'N\u00famero de WhatsApp'}
                  </label>
                  <PhoneField
                    id="player-phone"
                    value={{ iso: countryIso, number: phoneNumber }}
                    onChange={({ iso, number }) => {
                      setCountryInput(iso);
                      setPhoneInput(number);
                      clearError('phone');
                    }}
                    error={errors.phone}
                    help={'Incluye un n\u00famero donde podamos contactarte.'}
                    disabled={submitting}
                  />
                </div>
              </div>
            </section>
          )}

          <div className="sticky bottom-0 -mx-3.5 -mb-[34px] mt-[15px] flex justify-between gap-[9px] bg-gradient-to-b from-[#f5f7f2e8] to-sp-bg to-25% px-3.5 pb-4 pt-[13px] sm:static sm:mx-0 sm:mb-0 sm:mt-5 sm:gap-3 sm:bg-none sm:p-0">
            <button
              type="button"
              onClick={goBack}
              disabled={submitting}
              className="h-12 min-w-[115px] rounded-[13px] border border-[#dce4dc] bg-white px-3.5 font-manrope text-xs font-bold text-[#526258] hover:border-[#9eb4a2] disabled:opacity-50 sm:h-[50px] sm:px-[22px] sm:text-[13px]"
            >
              {'\u2190'} &nbsp; Regresar
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={items.length === 0 || submitting}
              className="h-12 flex-1 rounded-[13px] border border-sp-green bg-sp-green px-3.5 font-manrope text-xs font-bold text-white shadow-[0_5px_14px_#1f674d20] hover:bg-[#18543e] disabled:cursor-not-allowed disabled:opacity-50 sm:h-[50px] sm:min-w-[210px] sm:flex-none sm:px-[22px] sm:text-[13px]"
            >
              {submitting ? 'Reservando...' : <>Confirmar reserva &nbsp;{'\u2192'}</>}
            </button>
          </div>

          <p className="mt-[26px] flex items-center justify-center gap-[7px] text-[9px] text-[#8a968e] sm:mt-4 sm:text-[10px]">
            <span aria-hidden="true">{'\u2667'}</span> &nbsp;
            {'Tus horarios quedar\u00e1n reservados al confirmar.'}
          </p>
        </section>
      </div>
    </div>
  );
};

export default ReservationPage;