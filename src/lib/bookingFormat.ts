// Display helpers shared by the booking summary and "Mis reservas".

const DAY_LABELS = ['DOM', 'LUN', 'MAR', 'MI\u00c9', 'JUE', 'VIE', 'S\u00c1B'];
const MONTH_LABELS = [
  'ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN',
  'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC',
];

const pad = (n: number) => String(n).padStart(2, '0');

/** "S/ 40.00" */
export const money = (amount: number) => `S/ ${amount.toFixed(2)}`;

/** "08:00 \u2013 09:00" for the one-hour slot that starts at `hour` */
export const timeRange = (hour: number) => `${pad(hour)}:00 \u2013 ${pad(hour + 1)}:00`;

/** "1 turno" / "3 turnos" */
export const turnos = (n: number) => `${n} ${n === 1 ? 'turno' : 'turnos'}`;

export interface SlotDescription {
  /** Three-letter weekday, e.g. "MI\u00c9" */
  day: string;
  dayNumber: number;
  /** Three-letter month, e.g. "JUN" */
  month: string;
  court: string;
  time: string;
}

/** Labels of a slot, from a "YYYY-MM-DD" date (read as a local date, never shifted by UTC). */
export function describeSlot(date: string, hour: number, courtId: number): SlotDescription {
  const [year, month, day] = date.slice(0, 10).split('-').map(Number);
  const local = new Date(year, month - 1, day);
  return {
    day: DAY_LABELS[local.getDay()],
    dayNumber: day,
    month: MONTH_LABELS[month - 1],
    court: `Cancha ${courtId}`,
    time: timeRange(hour),
  };
}