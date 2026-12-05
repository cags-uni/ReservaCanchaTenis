import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Alert } from '@/components';
import MonthCalendar from '@/components/calendar/MonthCalendar';
import {
  getTimeSlots,
  getTodayInLima,
  getMonthName,
  isSlotInPast,
} from '@/lib/dateUtils';
import {
  useOccupiedSlots,
  occupiedSlotKey,
  useFareRanges,
  useBookingSelection,
  bookingKey,
} from '@/hooks';

// ============================================
// Constants and date helpers
// ============================================

const COURT_IDS = [1, 2];
const OPENING_HOUR = 7;
const CLOSING_HOUR = 22;
const MAX_DAYS_AHEAD = 60;
const DAY_LABELS = ['DOM', 'LUN', 'MAR', 'MI\u00c9', 'JUE', 'VIE', 'S\u00c1B'];

const pad = (n: number) => String(n).padStart(2, '0');
const formatRange = (hour: number) => `${pad(hour)}:00 \u2013 ${pad(hour + 1)}:00`;

const toISODate = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const parseISODate = (value: string) => {
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const addDays = (value: string, days: number) => {
  const d = parseISODate(value);
  d.setDate(d.getDate() + days);
  return toISODate(d);
};

/** Whole days from rom to 	o (both YYYY-MM-DD). Rounds to absorb daylight-saving shifts. */
const daysBetween = (from: string, to: string) =>
  Math.round((parseISODate(to).getTime() - parseISODate(from).getTime()) / 86_400_000);

type CourtFilter = 'all' | number;

// ============================================
// Slot styling
// ============================================

const SLOT_BASE =
  'flex h-10 items-center justify-center whitespace-nowrap rounded-[10px] border text-[11px] font-semibold transition-colors sm:h-[43px] sm:text-xs';
const SLOT_AVAILABLE =
  'border-[#dce6dd] bg-white text-sp-green hover:border-[#9fbca7] hover:bg-[#eff7ed]';
const SLOT_TAKEN =
  'cursor-default border-[#f0f1ee] bg-[#f4f5f2] text-[#aeb6ae] line-through';
const SLOT_PAST = 'cursor-default border-[#f2f3f0] bg-[#fafbf9] text-[#bec4be]';
const SLOT_CHOSEN = 'border-sp-lime bg-sp-lime text-[#2d4322]';

// ============================================
// Page
// ============================================

const CalendarPage: React.FC = () => {
  const navigate = useNavigate();
  const today = useMemo(() => getTodayInLima(), []);

  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [weekOffset, setSelectedWeekOffset] = useState(0);
  // Which courts are listed below the dates. All of them by default.
  const [courtFilter, setCourtFilter] = useState<CourtFilter>('all');
  // Full-month calendar, opened from the month name
  const [monthOpen, setMonthOpen] = useState(false);
  const datePickerRef = useRef<HTMLElement>(null);
  const monthButtonRef = useRef<HTMLButtonElement>(null);
  const selection = useBookingSelection();
  const selectedDates = useMemo(
    () => new Set(selection.items.map((i) => i.date)),
    [selection.items]
  );

  const rangeEnd = useMemo(() => addDays(today, MAX_DAYS_AHEAD), [today]);
  const {
    occupied,
    loading: loadingReservations,
    error: reservationsError,
  } = useOccupiedSlots(today, rangeEnd);
  const { loading: loadingFares, getPriceForHour } = useFareRanges();
  const loading = loadingReservations || loadingFares;

  // Drop picks that are no longer valid (taken by someone else, or already past)
  useEffect(() => {
    if (loadingReservations || reservationsError) return;
    const stale = selection.items
      .filter((i) => occupied.has(bookingKey(i)) || isSlotInPast(i.date, i.hour))
      .map(bookingKey);
    selection.removeMany(stale);
  }, [occupied, loadingReservations, reservationsError, selection.items, selection.removeMany]);

  const hours = useMemo(() => getTimeSlots(OPENING_HOUR, CLOSING_HOUR), []);

  // Seven days of the visible week, counted from today
  const weekDays = useMemo(
    () =>
      Array.from({ length: 7 }, (_, i) => {
        const offset = weekOffset * 7 + i;
        const date = addDays(today, offset);
        const d = parseISODate(date);
        return {
          date,
          label: DAY_LABELS[d.getDay()],
          day: d.getDate(),
          isToday: offset === 0,
          disabled: offset > MAX_DAYS_AHEAD,
        };
      }),
    [today, weekOffset]
  );

  const monthLabel = useMemo(() => {
    const first = parseISODate(weekDays[0].date);
    const last = parseISODate(weekDays[6].date);
    const months =
      first.getMonth() === last.getMonth()
        ? getMonthName(first)
        : `${getMonthName(first)} \u2013 ${getMonthName(last)}`;
    return `${months} ${last.getFullYear()}`;
  }, [weekDays]);

  const canGoPrev = weekOffset > 0;
  const canGoNext = (weekOffset + 1) * 7 <= MAX_DAYS_AHEAD;

  // Slots of each court for the selected date
  const courts = useMemo(
    () =>
      COURT_IDS.map((courtId) => {
        const slots = hours.map((hour) => {
          const found = occupied.get(occupiedSlotKey(courtId, selectedDate, hour));
          return {
            hour,
            taken: Boolean(found),
            blocked: Boolean(found?.isBlocked),
            past: isSlotInPast(selectedDate, hour),
          };
        });
        const free = slots.filter((s) => !s.taken && !s.past).length;
        return { id: courtId, slots, free };
      }),
    [hours, occupied, selectedDate]
  );

  const visibleCourts = useMemo(
    () => (courtFilter === 'all' ? courts : courts.filter((court) => court.id === courtFilter)),
    [courts, courtFilter]
  );

  // Close the month calendar with Escape or by clicking anywhere outside of it
  useEffect(() => {
    if (!monthOpen) return;

    const onPointerDown = (event: MouseEvent | TouchEvent) => {
      if (!datePickerRef.current?.contains(event.target as Node)) setMonthOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMonthOpen(false);
        monthButtonRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('touchstart', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('touchstart', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [monthOpen]);

  const handleSelectDate = (date: string) => {
    setSelectedDate(date);
  };

  // Chosen from the month calendar: select it and bring its week into the strip
  const handlePickFromMonth = (date: string) => {
    setSelectedDate(date);
    setSelectedWeekOffset(Math.floor(daysBetween(today, date) / 7));
    setMonthOpen(false);
    monthButtonRef.current?.focus();
  };

  const handleSlotClick = (courtId: number, hour: number) => {
    selection.toggle({
      courtId,
      date: selectedDate,
      hour,
      price: getPriceForHour(hour) ?? 0,
    });
  };

  const handleContinue = () => {
    if (selection.count === 0) return;
    navigate('/reservation');
  };

  const ctaLabel =
    selection.count > 0
      ? `Continuar \u00b7 ${selection.count} ${
          selection.count === 1 ? 'turno' : 'turnos'
        } \u00b7 S/ ${selection.total.toFixed(2)}`
      : 'Selecciona un horario';

  return (
    <div className="font-dm text-sp-ink">
      <div className="mx-auto max-w-[1180px] px-3.5 pb-24 pt-6 sm:px-[34px] sm:pb-12 sm:pt-8">
        {/* Intro */}
        <section className="mb-5 sm:mb-[25px] sm:flex sm:items-end sm:justify-between">
          <div>
            <h1 className="mb-1.5 font-manrope text-[27px] font-extrabold tracking-[-1.2px] text-sp-ink sm:text-[32px]">
              Sistema de Reservas
            </h1>
            <p className="text-[13px] text-sp-muted sm:text-sm">
              {'Elige el d\u00eda y encuentra tu pr\u00f3ximo partido.'}
            </p>
          </div>
          <Link
            to="/my-reservations"
            className="mt-4 flex w-max items-center gap-2 rounded-full bg-sp-green px-4 py-2.5 font-manrope text-xs font-bold tracking-[-0.2px] text-white shadow-[0_5px_14px_#1f674d20] transition-colors hover:bg-[#18543e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sp-green focus-visible:ring-offset-2 sm:mt-0 sm:mb-0.5"
          >
            <span aria-hidden="true" className="h-2 w-2 rounded-full bg-sp-lime" />
            Mis reservas
            <span aria-hidden="true">{"\u2192"}</span>
          </Link>
        </section>

        {/* Date picker */}
        <section
          ref={datePickerRef}
          aria-labelledby="date-heading"
          className="relative mb-[22px] rounded-[17px] border border-[#edf0eb] bg-white px-3 pb-3 pt-[15px] shadow-[0_8px_24px_#22362408] sm:rounded-[20px] sm:px-5 sm:pb-[17px] sm:pt-[19px]"
        >
          <div className="mb-[13px] flex items-center justify-between px-[3px] sm:mb-4">
            <h2
              id="date-heading"
              className="font-manrope text-[15px] font-bold text-sp-ink"
            >
              Elige una fecha
            </h2>
            <div className="flex items-center gap-2 text-xs text-sp-muted">
              <button
                type="button"
                aria-label="Semana anterior"
                disabled={!canGoPrev}
                onClick={() => setSelectedWeekOffset((w) => w - 1)}
                className="px-1.5 text-base leading-none hover:text-sp-ink disabled:cursor-not-allowed disabled:opacity-30"
              >
                {'\u2039'}
              </button>
              <button
                ref={monthButtonRef}
                type="button"
                aria-haspopup="dialog"
                aria-expanded={monthOpen}
                aria-controls="month-calendar"
                aria-label={`Abrir calendario del mes, ${monthLabel}`}
                onClick={() => setMonthOpen((open) => !open)}
                className="flex items-center gap-1 rounded-full px-2 py-1 font-semibold text-sp-ink hover:bg-[#f0f3ee] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sp-green"
              >
                {monthLabel}
                <svg
                  className={`h-3 w-3 transition-transform ${monthOpen ? "rotate-180" : ""}`}
                  viewBox="0 0 12 12"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path d="M2.5 4.5 6 8l3.5-3.5" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Semana siguiente"
                disabled={!canGoNext}
                onClick={() => setSelectedWeekOffset((w) => w + 1)}
                className="px-1.5 text-base leading-none hover:text-sp-ink disabled:cursor-not-allowed disabled:opacity-30"
              >
                {'\u203a'}
              </button>
            </div>
          </div>

          {monthOpen && (
            <div
              id="month-calendar"
              role="dialog"
              aria-label="Calendario del mes"
              className="absolute inset-x-2 top-[52px] z-30 rounded-[16px] border border-[#e3e9e1] bg-white p-3.5 shadow-[0_16px_40px_#22362426] sm:inset-x-auto sm:right-5 sm:top-[58px] sm:w-[330px]"
            >
              <MonthCalendar
                selected={selectedDate}
                min={today}
                max={rangeEnd}
                marked={selectedDates}
                onSelect={handlePickFromMonth}
              />
            </div>
          )}

          <div className="grid grid-cols-7 gap-[5px] sm:gap-[9px]">
            {weekDays.map((day) => {
              const isSelected = day.date === selectedDate;
              const tone = isSelected
                ? 'border-transparent bg-sp-green text-[#dce9df]'
                : day.isToday
                  ? 'border-[#c6d9cd] bg-[#f7f8f5] text-[#627067]'
                  : 'border-transparent bg-[#f7f8f5] text-[#627067] hover:bg-[#eef1ec]';
              return (
                <button
                  key={day.date}
                  type="button"
                  disabled={day.disabled}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectDate(day.date)}
                  className={`relative flex min-h-[62px] flex-col items-center justify-center gap-1.5 rounded-[11px] border px-[3px] py-2.5 text-[10px] font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 sm:min-h-[70px] sm:rounded-[14px] sm:text-[11px] ${tone}`}
                >
                  <span>{day.label}</span>
                  <strong
                    className={`font-manrope text-[15px] font-bold sm:text-[17px] ${
                      isSelected ? 'text-white' : 'text-sp-ink'
                    }`}
                  >
                    {day.day}
                  </strong>
                  {selectedDates.has(day.date) && (
                    <i
                      aria-label="Tiene horarios elegidos"
                      className={`absolute bottom-1.5 h-1 w-1 rounded-full ${isSelected ? 'bg-sp-lime' : 'bg-sp-green'}`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {reservationsError && (
          <div className="mb-4">
            <Alert type="error" dismissible>
              {reservationsError}
            </Alert>
          </div>
        )}

        {/* Court filter: lets phones show a single court instead of scrolling past both */}
        <div
          role="group"
          aria-label="Ver canchas"
          className="mb-4 flex gap-2 overflow-x-auto pb-0.5"
        >
          {(['all', ...COURT_IDS] as CourtFilter[]).map((option) => {
            const active = courtFilter === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={active}
                onClick={() => setCourtFilter(option)}
                className={`whitespace-nowrap rounded-full border px-4 py-2 font-manrope text-xs font-bold transition-colors ${
                  active
                    ? 'border-sp-green bg-sp-green text-white'
                    : 'border-[#dce4dc] bg-white text-[#526258] hover:border-[#9eb4a2]'
                }`}
              >
                {option === 'all' ? 'Todas las canchas' : `Cancha ${option}`}
              </button>
            );
          })}
        </div>

        {/* Courts */}
        <section className="flex flex-col gap-4" aria-label="Canchas">
          {visibleCourts.map((court) => (
            <article
              key={court.id}
              className="overflow-hidden rounded-[17px] border border-[#edf0eb] bg-white shadow-[0_8px_24px_#22362408] sm:rounded-[20px]"
            >
              <div className="flex h-[62px] items-center justify-between border-b border-sp-line px-3.5 sm:h-[67px] sm:px-[22px]">
                <div className="flex items-center gap-3">
                  <div className="grid h-[34px] w-[34px] place-items-center rounded-[11px] bg-sp-mint text-sp-green">
                    <svg
                      className="h-[18px] w-[18px]"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      aria-hidden="true"
                    >
                      <rect x="4" y="3" width="16" height="18" rx="2" />
                      <path d="M4 12h16M12 3v18" />
                    </svg>
                  </div>
                  <div>
                    <h3 className="mb-[3px] font-manrope text-[15px] font-bold leading-tight text-sp-ink">
                      Cancha {court.id}
                    </h3>
                    <p className="text-[11px] text-sp-muted">Turnos de 1 hora</p>
                  </div>
                </div>
                <span className="rounded-full bg-[#eff7ed] px-2 py-1.5 text-[9px] font-bold text-sp-green sm:px-2.5 sm:py-[7px] sm:text-[10px]">
                  {'\u25cf'} {loading ? '...' : court.free}{' '}
                  {court.free === 1 ? 'horario libre' : 'horarios libres'}
                </span>
              </div>

              <div className="p-3 sm:px-5 sm:pb-[18px] sm:pt-4">
                <div className="grid grid-cols-2 gap-[7px] sm:grid-cols-4 sm:gap-2 lg:grid-cols-5">
                  {loading
                    ? hours.map((hour) => (
                        <div
                          key={hour}
                          className="h-10 animate-pulse rounded-[10px] bg-[#f4f5f2] sm:h-[43px]"
                        />
                      ))
                    : court.slots.map((slot) => {
                        const chosen = selection.has(court.id, selectedDate, slot.hour);
                        const state = slot.taken
                          ? 'ocupado'
                          : slot.past
                            ? 'pasado'
                            : 'disponible';
                        const tone = chosen
                          ? SLOT_CHOSEN
                          : slot.taken
                            ? SLOT_TAKEN
                            : slot.past
                              ? SLOT_PAST
                              : SLOT_AVAILABLE;
                        return (
                          <button
                            key={slot.hour}
                            type="button"
                            disabled={slot.taken || slot.past}
                            aria-pressed={chosen}
                            aria-label={`Cancha ${court.id}, ${formatRange(slot.hour)}, ${state}`}
                            title={slot.blocked ? 'Horario bloqueado' : undefined}
                            onClick={() => handleSlotClick(court.id, slot.hour)}
                            className={`${SLOT_BASE} ${tone}`}
                          >
                            {formatRange(slot.hour)}
                          </button>
                        );
                      })}
                </div>
                <p className="mt-[11px] text-[10px] text-[#89948c]">
                  {`Reserva hasta con ${MAX_DAYS_AHEAD} d\u00edas de anticipaci\u00f3n`}
                </p>
              </div>
            </article>
          ))}
        </section>

        {/* Footer: hours and legend */}
        <div className="flex items-center justify-between px-[3px] pt-5 text-[10px] text-[#8b968e] sm:pt-6 sm:text-[11px]">
          <span>
            Horarios disponibles de {OPENING_HOUR}:00 a {CLOSING_HOUR}:00
          </span>
          <div className="flex items-center gap-[18px] text-sp-muted">
            <span className="flex items-center gap-1.5">
              <i className="h-[7px] w-[7px] rounded-full bg-sp-green" />
              Disponible
            </span>
            <span className="flex items-center gap-1.5">
              <i className="h-[7px] w-[7px] rounded-full bg-[#cbd2cb]" />
              Reservado
            </span>
          </div>
        </div>

        {/* Continue button: fixed bar on mobile, inline on desktop */}
        <div className="md:mt-5 md:flex md:justify-end">
          <button
            type="button"
            onClick={handleContinue}
            disabled={selection.count === 0}
            className="fixed inset-x-3.5 bottom-3.5 z-20 rounded-[14px] bg-sp-green px-4 py-[15px] font-manrope text-sm font-bold text-white shadow-[0_8px_24px_#1f674d40] transition-opacity disabled:cursor-not-allowed disabled:opacity-70 md:static md:px-8 md:py-3.5 md:shadow-none"
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default CalendarPage;