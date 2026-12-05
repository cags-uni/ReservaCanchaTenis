import React, { useMemo, useState } from 'react';
import { getMonthName, parseLocalDate } from '@/lib/dateUtils';

interface MonthCalendarProps {
  /** Selected date, YYYY-MM-DD */
  selected: string;
  /** First date that can be chosen, YYYY-MM-DD (usually today) */
  min: string;
  /** Last date that can be chosen, YYYY-MM-DD */
  max: string;
  /** Dates that already have chosen turns, they get a dot */
  marked?: ReadonlySet<string>;
  onSelect: (date: string) => void;
}

// Monday first, as calendars are printed in Peru
const WEEKDAYS = [
  { short: 'L', full: 'lunes' },
  { short: 'M', full: 'martes' },
  { short: 'M', full: 'mi\u00e9rcoles' },
  { short: 'J', full: 'jueves' },
  { short: 'V', full: 'viernes' },
  { short: 'S', full: 's\u00e1bado' },
  { short: 'D', full: 'domingo' },
];

const pad = (n: number) => String(n).padStart(2, '0');
const toISO = (year: number, month: number, day: number) => `${year}-${pad(month + 1)}-${pad(day)}`;
const monthIndex = (d: Date) => d.getFullYear() * 12 + d.getMonth();

/**
 * Full month, to jump to a date that is far from today without paging week by week.
 * Dates outside min..max are shown but cannot be chosen.
 */
const MonthCalendar: React.FC<MonthCalendarProps> = ({ selected, min, max, marked, onSelect }) => {
  const minDate = useMemo(() => parseLocalDate(min), [min]);
  const maxDate = useMemo(() => parseLocalDate(max), [max]);
  const first = monthIndex(minDate);
  const last = monthIndex(maxDate);

  // Month on screen, as months counted from year 0 so that paging is a plain +1 / -1
  const [viewIndex, setViewIndex] = useState(() =>
    Math.min(last, Math.max(first, monthIndex(parseLocalDate(selected))))
  );
  const year = Math.floor(viewIndex / 12);
  const month = viewIndex % 12;

  const cells = useMemo(() => {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const leading = (new Date(year, month, 1).getDay() + 6) % 7; // blanks before day 1, Monday first
    return [
      ...Array.from({ length: leading }, () => null),
      ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
    ];
  }, [year, month]);

  const monthName = getMonthName(new Date(year, month, 1));

  return (
    <div className="font-dm text-sp-ink">
      <div className="mb-2.5 flex items-center justify-between">
        <button
          type="button"
          aria-label="Mes anterior"
          disabled={viewIndex <= first}
          onClick={() => setViewIndex((i) => i - 1)}
          className="grid h-8 w-8 place-items-center rounded-full text-lg leading-none text-sp-muted hover:bg-[#f0f3ee] hover:text-sp-ink disabled:cursor-not-allowed disabled:opacity-30"
        >
          {'\u2039'}
        </button>
        <strong aria-live="polite" className="font-manrope text-sm font-bold">
          {monthName} {year}
        </strong>
        <button
          type="button"
          aria-label="Mes siguiente"
          disabled={viewIndex >= last}
          onClick={() => setViewIndex((i) => i + 1)}
          className="grid h-8 w-8 place-items-center rounded-full text-lg leading-none text-sp-muted hover:bg-[#f0f3ee] hover:text-sp-ink disabled:cursor-not-allowed disabled:opacity-30"
        >
          {'\u203a'}
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 text-center text-[10px] font-bold text-[#8a968e]" aria-hidden="true">
        {WEEKDAYS.map((d, i) => (
          <span key={i}>{d.short}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-y-1" role="grid" aria-label={`${monthName} ${year}`}>
        {cells.map((day, i) => {
          if (day === null) return <span key={`blank-${i}`} role="gridcell" aria-hidden="true" />;

          const date = toISO(year, month, day);
          const disabled = date < min || date > max;
          const isSelected = date === selected;
          const isToday = date === min;
          const hasPicks = marked?.has(date) ?? false;

          const tone = isSelected
            ? 'bg-sp-green font-bold text-white'
            : isToday
              ? 'border border-[#c6d9cd] bg-[#f7f8f5] font-semibold text-sp-ink hover:bg-[#eef1ec]'
              : 'text-sp-ink hover:bg-[#eef1ec]';

          return (
            <div key={date} role="gridcell" className="flex justify-center">
              <button
                type="button"
                disabled={disabled}
                aria-pressed={isSelected}
                aria-label={`${day} de ${monthName.toLowerCase()} de ${year}${isToday ? ', hoy' : ''}${hasPicks ? ', tiene horarios elegidos' : ''}`}
                onClick={() => onSelect(date)}
                className={`relative grid h-9 w-9 place-items-center rounded-full text-[13px] transition-colors disabled:cursor-not-allowed disabled:text-[#c3cac4] disabled:hover:bg-transparent ${tone}`}
              >
                {day}
                {hasPicks && (
                  <i
                    aria-hidden="true"
                    className={`absolute bottom-1 h-1 w-1 rounded-full ${isSelected ? 'bg-sp-lime' : 'bg-sp-green'}`}
                  />
                )}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MonthCalendar;