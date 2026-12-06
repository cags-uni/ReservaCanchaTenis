import React, { useState, useCallback, useEffect } from 'react';
import Modal, { ModalSize } from '../common/Modal';
import Button from '../common/Button';
import { Court } from '@/types';
import { supabase } from '@/lib/supabase';
import { blockSlot } from '@/api/reservation';
import { getTodayInLima, formatDateToDD_MM_AAAA } from '@/lib/dateUtils';

// ============================================
// Types
// ============================================

export type BlockType = 'single' | 'daily' | 'weekly' | 'until';

export interface BlockSlotData {
  courtId: number | 'all';
  date: string; // Start date (YYYY-MM-DD)
  endDate?: string; // For "until" recurring blocks
  startHour: number;
  endHour: number;
  blockType: BlockType;
  reason: string;
  notes?: string;
}

interface BlockSlotModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Called after at least one slot was blocked */
  onSuccess?: () => void;
  courts: Court[];
  defaultDate?: string;
  defaultCourtId?: number;
  defaultHour?: number;
}

// ============================================
// Constants
// ============================================

const HOURS = Array.from({ length: 15 }, (_, i) => i + 7); // start: 7:00 to 21:00
const END_HOURS = Array.from({ length: 15 }, (_, i) => i + 8); // end: 8:00 to 22:00

/** Upper bound of slots blocked in one operation (each one is a request) */
const MAX_SLOTS = 200;

const BLOCK_TYPE_OPTIONS: { value: BlockType; label: string; description: string }[] = [
  { value: 'single', label: 'Una vez', description: 'Bloquear solo la fecha seleccionada' },
  { value: 'daily', label: 'Diario', description: 'Bloquear todos los días entre la fecha de inicio y la final' },
  { value: 'weekly', label: 'Semanal', description: 'Bloquear el mismo día de la semana hasta la fecha final' },
  { value: 'until', label: 'Hasta fecha', description: 'Bloquear todos los días hasta la fecha final' },
];

const COURT_ALL_VALUE = 'all';

// ============================================
// Helper Functions
// ============================================

function formatHour(hour: number): string {
  return `${hour.toString().padStart(2, '0')}:00`;
}

function formatDate(dateStr: string): string {
  if (!dateStr) return '-';
  const date = new Date(dateStr + 'T00:00:00');
  return date.toLocaleDateString('es-PE', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

interface SlotToBlock {
  courtId: number;
  date: string;
  hour: number;
}

const slotKey = (s: SlotToBlock) => `${s.courtId}|${s.date}|${s.hour}`;

/** Dates (YYYY-MM-DD) affected by a block, according to its type. */
export function expandBlockDates(type: BlockType, start: string, end?: string): string[] {
  if (type === 'single' || !end) return [start];
  const step = type === 'weekly' ? 7 : 1;
  const dates: string[] = [];
  const cursor = new Date(`${start}T00:00:00Z`);
  const last = new Date(`${end}T00:00:00Z`);
  // Guard against absurd ranges; the caller rejects them by slot count anyway
  while (cursor <= last && dates.length <= MAX_SLOTS) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + step);
  }
  return dates;
}

function getMinDate(): string {
  // Lima calendar day (toISOString() is UTC and flips to tomorrow after 7 pm)
  return getTodayInLima();
}

// ============================================
// Component
// ============================================

const BlockSlotModal: React.FC<BlockSlotModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  courts,
  defaultDate,
  defaultCourtId,
  defaultHour,
}) => {
  // Form state
  const [courtId, setCourtId] = useState<number | 'all'>(COURT_ALL_VALUE);
  const [date, setDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [startHour, setStartHour] = useState(7);
  const [endHour, setEndHour] = useState(8);
  const [blockType, setBlockType] = useState<BlockType>('single');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflictingReservations, setConflictingReservations] = useState<string[]>([]);
  const [checkedConflicts, setCheckedConflicts] = useState(false);

  // Initialize default values
  useEffect(() => {
    if (isOpen) {
      setCourtId(defaultCourtId !== undefined ? defaultCourtId : COURT_ALL_VALUE);
      setDate(defaultDate || getMinDate());
      setEndDate('');
      setStartHour(defaultHour !== undefined ? defaultHour : 7);
      setEndHour(defaultHour !== undefined ? Math.min(defaultHour + 1, 22) : 8);
      setBlockType('single');
      setReason('');
      setNotes('');
      setError(null);
      setConflictingReservations([]);
      setCheckedConflicts(false);
    }
  }, [isOpen, defaultDate, defaultCourtId, defaultHour]);

  // A change in the selection invalidates a previous conflict check
  useEffect(() => {
    setCheckedConflicts(false);
    setConflictingReservations([]);
  }, [courtId, date, endDate, startHour, endHour, blockType]);

  // Validation
  const validateForm = useCallback((): string | null => {
    if (!date) return 'La fecha es obligatoria';
    if (!reason.trim()) return 'El motivo del bloqueo es obligatorio';
    if (date < getMinDate()) return 'La fecha de inicio no puede ser anterior a hoy';
    if (startHour >= endHour) return 'La hora de inicio debe ser menor a la hora de fin';
    // The end date only exists for repeated blocks; a leftover value must not be validated
    if (blockType !== 'single') {
      if (!endDate) return 'La fecha final es obligatoria para bloqueos repetidos';
      if (endDate < date) return 'La fecha final no puede ser anterior a la fecha de inicio';
    }
    return null;
  }, [date, endDate, startHour, endHour, blockType, reason]);

  // Starting later than the end hour moves the end hour along instead of leaving an invalid range
  const handleStartHourChange = (value: number) => {
    setStartHour(value);
    if (endHour <= value) setEndHour(value + 1);
  };

  // What will be blocked, shown before confirming
  const summaryDates = date ? expandBlockDates(blockType, date, endDate) : [];
  const courtCount = courtId === COURT_ALL_VALUE ? courts.length : 1;
  const slotCount = summaryDates.length * courtCount * Math.max(0, endHour - startHour);

  // Handle form submission
  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    const dates = expandBlockDates(blockType, date, endDate);
    const courtIds = courtId === COURT_ALL_VALUE ? courts.map((c) => c.id) : [courtId];
    const slots: SlotToBlock[] = [];
    for (const d of dates) {
      for (const c of courtIds) {
        for (let h = startHour; h < endHour; h++) slots.push({ courtId: c, date: d, hour: h });
      }
    }

    if (slots.length === 0) {
      setError('No hay horarios para bloquear con la selecci\u00f3n actual.');
      return;
    }
    if (slots.length > MAX_SLOTS) {
      setError(
        `La selecci\u00f3n genera ${slots.length} horarios. El m\u00e1ximo por bloqueo es ${MAX_SLOTS}; reduce el rango.`
      );
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // Slots that already have an active reservation or block cannot be blocked
      const { data: existing, error: fetchError } = await supabase
        .from('reservations')
        .select('court_id, date, start_hour, customer_name')
        .gte('date', dates[0])
        .lte('date', dates[dates.length - 1])
        .in('court_id', courtIds)
        .neq('status', 'rejected');

      if (fetchError) throw new Error('No se pudo verificar la disponibilidad. Intenta de nuevo.');

      const taken = new Map<string, string>();
      for (const r of existing ?? []) {
        taken.set(`${r.court_id}|${r.date}|${r.start_hour}`, r.customer_name as string);
      }

      const occupied = slots.filter((s) => taken.has(slotKey(s)));
      const free = slots.filter((s) => !taken.has(slotKey(s)));

      // First submit only reports the conflicts; the second one confirms skipping them
      if (occupied.length > 0 && !checkedConflicts) {
        setConflictingReservations(
          occupied.map((s) => {
            const court = courts.find((c) => c.id === s.courtId);
            return `${court?.name ?? `Cancha ${s.courtId}`} - ${s.date} ${formatHour(s.hour)} (${taken.get(slotKey(s))})`;
          })
        );
        setCheckedConflicts(true);
        return;
      }

      if (free.length === 0) {
        setError('Todos los horarios seleccionados ya est\u00e1n ocupados.');
        return;
      }

      let blocked = 0;
      for (const slot of free) {
        const result = await blockSlot({
          courtId: slot.courtId,
          date: slot.date,
          startHour: slot.hour,
          endHour: slot.hour + 1,
          reason: reason.trim(),
          notes: notes.trim() || undefined,
        });

        if (!result.success) {
          if (blocked > 0) onSuccess?.();
          throw new Error(
            `${result.error || 'Error al bloquear el horario'} (se bloquearon ${blocked} de ${free.length}).`
          );
        }
        blocked++;
      }

      onSuccess?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al bloquear el horario');
    } finally {
      setIsLoading(false);
    }
  };
  // Handle court selection change
  const handleCourtChange = (value: string) => {
    if (value === COURT_ALL_VALUE) {
      setCourtId(COURT_ALL_VALUE);
    } else {
      setCourtId(parseInt(value, 10));
    }
  };

  // Get court name for display
  const getSelectedCourtName = (): string => {
    if (courtId === COURT_ALL_VALUE) {
      return 'Todas las canchas';
    }
    const court = courts.find(c => c.id === courtId);
    return court?.name ?? 'Cancha';
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Bloquear horario"
      size="lg"
      closeOnBackdropClick={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancelar
          </Button>
          <Button
            variant="danger"
            onClick={handleSubmit}
            isLoading={isLoading}
            disabled={isLoading}
          >
            {checkedConflicts && conflictingReservations.length > 0
              ? 'Bloquear los demás'
              : 'Bloquear horario'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Court Selection */}
        <div>
          <label htmlFor="court" className="label">
            Cancha
          </label>
          <select
            id="court"
            className="input"
            value={courtId === COURT_ALL_VALUE ? COURT_ALL_VALUE : courtId.toString()}
            onChange={(e) => handleCourtChange(e.target.value)}
            disabled={isLoading}
          >
            <option value={COURT_ALL_VALUE}>Todas las canchas</option>
            {courts.map((court) => (
              <option key={court.id} value={court.id.toString()}>
                {court.name}
              </option>
            ))}
          </select>
        </div>

        {/* Date Selection */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="date" className="label">
              Fecha de inicio *
            </label>
            <input
              type="date"
              id="date"
              className="input"
              value={date}
              min={getMinDate()}
              onChange={(e) => setDate(e.target.value)}
              required
              disabled={isLoading}
            />
          </div>

          {blockType !== 'single' && (
            <div>
              <label htmlFor="endDate" className="label">
                Fecha final *
              </label>
              <input
                type="date"
                id="endDate"
                className="input"
                value={endDate}
                min={date}
                onChange={(e) => setEndDate(e.target.value)}
                required
                disabled={isLoading}
              />
            </div>
          )}
        </div>

        {/* Time Range */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="startHour" className="label">
              Hora de inicio
            </label>
            <select
              id="startHour"
              className="input"
              value={startHour}
              onChange={(e) => handleStartHourChange(parseInt(e.target.value, 10))}
              disabled={isLoading}
            >
              {HOURS.map((hour) => (
                <option key={hour} value={hour}>
                  {formatHour(hour)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="endHour" className="label">
              Hora de fin
            </label>
            <select
              id="endHour"
              className="input"
              value={endHour}
              onChange={(e) => setEndHour(parseInt(e.target.value, 10))}
              disabled={isLoading}
            >
              {END_HOURS.filter(h => h > startHour).map((hour) => (
                <option key={hour} value={hour}>
                  {formatHour(hour)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Block Type */}
        <div>
          <label className="label">Tipo de bloqueo</label>
          <div className="grid grid-cols-2 gap-2">
            {BLOCK_TYPE_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={`
                  flex items-start p-3 rounded-lg border-2 cursor-pointer transition-colors
                  ${blockType === option.value
                    ? 'border-red-500 bg-red-50'
                    : 'border-gray-200 hover:border-gray-300'
                  }
                `}
              >
                <input
                  type="radio"
                  name="blockType"
                  value={option.value}
                  checked={blockType === option.value}
                  onChange={(e) => setBlockType(e.target.value as BlockType)}
                  className="mt-1 mr-2"
                  disabled={isLoading}
                />
                <div>
                  <span className="font-medium text-sm block">{option.label}</span>
                  <span className="text-xs text-gray-500">{option.description}</span>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Reason */}
        <div>
          <label htmlFor="reason" className="label">
            Motivo del bloqueo *
          </label>
          <textarea
            id="reason"
            className="input min-h-[80px]"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ej: Mantenimiento de la cancha, evento especial..."
            required
            disabled={isLoading}
          />
        </div>

        {/* Notes */}
        <div>
          <label htmlFor="notes" className="label">
            Notas adicionales (opcional)
          </label>
          <textarea
            id="notes"
            className="input min-h-[60px]"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Solo las ve el equipo: quedan en el registro de auditoría"
            disabled={isLoading}
          />
        </div>

        {/* Summary */}
        <div className="bg-gray-50 rounded-lg p-4 text-sm">
          <h4 className="font-medium text-gray-900 mb-2">Resumen del bloqueo</h4>
          <ul className="space-y-1 text-gray-600">
            <li><strong>Cancha:</strong> {getSelectedCourtName()}</li>
            <li>
              <strong>Fecha:</strong>{' '}
              {blockType === 'single' || !endDate
                ? formatDate(date)
                : `${formatDateToDD_MM_AAAA(date)} al ${formatDateToDD_MM_AAAA(endDate)}`}
            </li>
            <li><strong>Horario:</strong> {formatHour(startHour)} - {formatHour(endHour)}</li>
            <li><strong>Tipo:</strong> {BLOCK_TYPE_OPTIONS.find(o => o.value === blockType)?.label}</li>
            <li className={slotCount > MAX_SLOTS ? 'text-red-700' : undefined}>
              <strong>Horarios a bloquear:</strong> {slotCount}
              {slotCount > MAX_SLOTS && ` (máximo ${MAX_SLOTS} por bloqueo)`}
            </li>
          </ul>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-50 text-red-800 p-3 rounded-lg text-sm">
            {error}
          </div>
        )}

        {/* Conflicting Reservations Warning */}
        {conflictingReservations.length > 0 && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
            <div className="flex items-start">
              <svg
                className="w-5 h-5 text-yellow-500 mt-0.5 mr-2 flex-shrink-0"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                />
              </svg>
              <div>
                <h4 className="font-medium text-yellow-800">
                  Horarios ya ocupados
                </h4>
                <p className="text-sm text-yellow-700 mt-1 mb-2">
                  Estos horarios ya están ocupados y se omitirán al bloquear:
                </p>
                <ul className="text-sm text-yellow-700 list-disc list-inside max-h-32 overflow-y-auto">
                  {conflictingReservations.map((conflict, index) => (
                    <li key={index}>{conflict}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
};

export default BlockSlotModal;