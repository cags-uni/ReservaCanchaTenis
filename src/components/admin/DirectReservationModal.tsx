import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Modal, { ModalSize } from '../common/Modal';
import Button from '../common/Button';
import FieldError from '../common/FieldError';
import { Court, FareRange, Reservation, ReservationStatus, PaymentStatus } from '@/types';
import { supabase } from '@/lib/supabase';
import { formatPriceToPEN } from '@/lib/currencyUtils';
import { formatDateToDD_MM_AAAA, formatTimeSlotRange, getTodayInLima, getTimeSlots, isDateNotInPast } from '@/lib/dateUtils';
import { createDirectReservation } from '@/api/reservation';
import { validateCustomerInfoIntl } from '@/utils/validation';
import { DEFAULT_COUNTRY_ISO, buildInternationalPhone } from '@/lib/phone';
import PhoneField from '../common/PhoneField';

// ============================================
// Types
// ============================================

export interface DirectReservationData {
  courtId: number;
  date: string; // YYYY-MM-DD
  startHour: number;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  price: number;
  paymentMethod: 'cash' | 'direct'; // 'cash' = pago en efectivo, 'direct' = reserva directa
  notes?: string;
}

interface DirectReservationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (reservationId: string) => void;
  courts: Court[];
  fareRanges: FareRange[];
  defaultDate?: string;
  defaultCourtId?: number;
}

// ============================================
// Component
// ============================================

const DirectReservationModal: React.FC<DirectReservationModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  courts,
  fareRanges,
  defaultDate,
  defaultCourtId,
}) => {
  // Form state
  const [courtId, setCourtId] = useState<number | null>(null);
  const [date, setDate] = useState('');
  const [startHour, setStartHour] = useState<number | null>(null);
  const [customerName, setCustomerName] = useState('');
  const [phoneIso, setPhoneIso] = useState(DEFAULT_COUNTRY_ISO);
  const [phoneNumber, setPhoneNumber] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [price, setPrice] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'direct'>('cash');
  const [notes, setNotes] = useState('');

  // UI state
  const [isLoading, setIsLoading] = useState(false);
  const [isCheckingSlot, setIsCheckingSlot] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [availableSlots, setAvailableSlots] = useState<number[]>([]);
  const [reservedSlots, setReservedSlots] = useState<number[]>([]);
  const [blockedSlots, setBlockedSlots] = useState<number[]>([]);
  const [step, setStep] = useState<'select' | 'customer' | 'confirm'>('select');
  // Validation errors state
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Computed once: a new array on every render would change "fetchSlots" every time, which
  // re-runs the loading effect, which sets state, which renders again... without end.
  const timeSlots = useMemo(() => getTimeSlots(), []);
  const today = getTodayInLima();

  // Initialize default values
  useEffect(() => {
    if (isOpen) {
      setCourtId(defaultCourtId ?? courts[0]?.id ?? null);
      setDate(defaultDate ?? today);
      setStartHour(null);
      setCustomerName('');
      setPhoneIso(DEFAULT_COUNTRY_ISO);
      setPhoneNumber('');
      setCustomerEmail('');
      setPaymentMethod('cash');
      setNotes('');
      setError(null);
      setStep('select');
      setValidationErrors({});
    }
  }, [isOpen, defaultDate, defaultCourtId, courts, today]);

  // Get price for selected slot
  useEffect(() => {
    if (startHour !== null) {
      const range = fareRanges.find((r) => startHour >= r.start_hour && startHour < r.end_hour);
      setPrice(range?.price ?? 0);
    }
  }, [startHour, fareRanges]);

  // Fetch available slots when date or court changes
  const fetchSlots = useCallback(async () => {
    if (!courtId || !date) return;

    setIsCheckingSlot(true);
    try {
      const { data, error: fetchError } = await supabase
        .from('reservations')
        .select('start_hour, block_reason')
        .eq('court_id', courtId)
        .eq('date', date)
        .not('status', 'eq', 'rejected');

      if (fetchError) {
        console.error('Error fetching slots:', fetchError);
        return;
      }

      const reserved: number[] = [];
      const blocked: number[] = [];

      (data || []).forEach((r) => {
        if (r.block_reason) {
          blocked.push(r.start_hour);
        } else {
          reserved.push(r.start_hour);
        }
      });

      setReservedSlots(reserved);
      setBlockedSlots(blocked);

      // Calculate available slots (not reserved and not blocked)
      const allOccupied = [...reserved, ...blocked];
      const available = timeSlots.filter((hour) => !allOccupied.includes(hour));
      setAvailableSlots(available);
    } catch (err) {
      console.error('Error fetching slots:', err);
    } finally {
      setIsCheckingSlot(false);
    }
  }, [courtId, date, timeSlots]);

  useEffect(() => {
    if (isOpen && courtId && date) {
      void fetchSlots();
    }
  }, [isOpen, courtId, date, fetchSlots]);

  // Validation using the new validation utilities
  const isSlotAvailable = (hour: number): boolean => {
    return availableSlots.includes(hour) && !blockedSlots.includes(hour);
  };

  // Form validation
  const canProceedToCustomer = (): boolean => {
    return courtId !== null && date !== '' && startHour !== null && isSlotAvailable(startHour);
  };

  // Handlers
  const handleSlotSelect = (hour: number) => {
    if (isSlotAvailable(hour)) {
      setStartHour(hour);
      setError(null);
    }
  };

  const handleProceedToCustomer = () => {
    if (canProceedToCustomer()) {
      setStep('customer');
      setError(null);
    }
  };

  const handleBackToSelect = () => {
    setStep('select');
    setError(null);
  };

  // Validate customer info using the new validation utilities
  const validateFormData = (): boolean => {
    const errors = validateCustomerInfoIntl({
      customerName,
      customerEmail,
      phoneIso,
      phoneNumber,
    });
    const isValid = Object.keys(errors).length === 0;

    if (!isValid) {
      setValidationErrors(errors as Record<string, string>);

      // Focus on first error field
      if (typeof document !== 'undefined') {
        const firstErrorField = document.querySelector('[aria-invalid="true"]') as HTMLElement;
        firstErrorField?.focus();
      }
    }

    return isValid;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!courtId || !date || !startHour) {
      setError('Por favor complete todos los campos requeridos');
      return;
    }

    // Use the new validation utilities
    if (!validateFormData()) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // Determine status based on payment method
      const status = paymentMethod === 'cash'
        ? ReservationStatus.CONFIRMED
        : ReservationStatus.CONFIRMED;
      const paymentStatus = paymentMethod === 'cash'
        ? PaymentStatus.PENDING
        : PaymentStatus.PENDING;

      // Create reservation using the API function
      const result = await createDirectReservation({
        courtId: courtId!,
        date,
        startHour: startHour!,
        customerName: customerName.trim(),
        customerPhone: buildInternationalPhone(phoneIso, phoneNumber),
        customerEmail: customerEmail.trim() || undefined,
        price,
        paymentMethod,
        notes: notes.trim() || undefined,
      });

      if (!result.success || !result.reservationId) {
        if (result.error?.includes('duplicate')) {
          setError('Este horario ya ha sido reservado. Por favor seleccione otro.');
          setStep('select');
          setStartHour(null);
          void fetchSlots();
          setIsLoading(false);
          return;
        }
        throw new Error(result.error || 'Error creating reservation');
      }

      onSuccess(result.reservationId);
      onClose();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error al crear la reserva';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Helper functions
  const getSelectedCourtName = (): string => {
    if (courtId === null) return '';
    const court = courts.find((c) => c.id === courtId);
    return court?.name ?? '';
  };

  const formatHourDisplay = (hour: number): string => {
    return formatTimeSlotRange(hour);
  };

  const getMinDate = (): string => {
    return today;
  };

  const getSlotClass = (hour: number): string => {
    const available = isSlotAvailable(hour);
    const selected = startHour === hour;
    const reserved = reservedSlots.includes(hour);
    const blocked = blockedSlots.includes(hour);

    if (blocked) {
      return 'bg-red-100 text-red-400 border-red-200 cursor-not-allowed';
    }
    if (reserved) {
      return 'bg-yellow-50 text-yellow-600 border-yellow-200 cursor-not-allowed';
    }
    if (selected) {
      return 'bg-green-600 text-white border-green-600 shadow-md';
    }
    if (available) {
      return 'bg-green-50 text-green-700 border-green-200 hover:border-green-400 hover:bg-green-100 cursor-pointer';
    }
    return 'bg-gray-50 text-gray-400 border-gray-200 cursor-not-allowed';
  };

  // Render slot grid
  const renderSlotGrid = () => (
    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto">
      {timeSlots.map((hour) => (
        <button
          key={hour}
          type="button"
          onClick={() => handleSlotSelect(hour)}
          disabled={!isSlotAvailable(hour)}
          className={`
            p-2 text-sm font-medium rounded-lg border-2 transition-all
            ${getSlotClass(hour)}
          `}
        >
          <div className="flex flex-col items-center gap-1">
            <span>{formatHourDisplay(hour)}</span>
            {isSlotAvailable(hour) && !blockedSlots.includes(hour) && (
              <span className="text-xs opacity-75">
                {formatPriceToPEN(fareRanges.find((r) => hour >= r.start_hour && hour < r.end_hour)?.price ?? 0)}
              </span>
            )}
            {blockedSlots.includes(hour) && (
              <span className="text-xs">Bloqueado</span>
            )}
            {reservedSlots.includes(hour) && !blockedSlots.includes(hour) && (
              <span className="text-xs">Reservado</span>
            )}
          </div>
        </button>
      ))}
    </div>
  );

  // Render customer form
  const renderCustomerForm = () => (
    <div className="space-y-4">
      {/* Reservation Summary */}
      <div className="bg-gray-50 rounded-lg p-4">
        <h4 className="font-medium text-gray-900 mb-2">Resumen de la Reserva</h4>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <div>
            <span className="text-gray-500">Cancha:</span>
            <span className="font-medium ml-2">{getSelectedCourtName()}</span>
          </div>
          <div>
            <span className="text-gray-500">Fecha:</span>
            <span className="font-medium ml-2">{formatDateToDD_MM_AAAA(date)}</span>
          </div>
          <div>
            <span className="text-gray-500">Hora:</span>
            <span className="font-medium ml-2">{startHour !== null ? formatHourDisplay(startHour) : '-'}</span>
          </div>
          <div>
            <span className="text-gray-500">Precio:</span>
            <span className="font-medium ml-2 text-green-600">{formatPriceToPEN(price)}</span>
          </div>
        </div>
      </div>

      {/* Customer Name */}
      <div>
        <label htmlFor="customerName" className="label">
          Nombre del cliente <span className="text-red-500">*</span>
        </label>
        <input
          type="text"
          id="customerName"
          className={`input ${validationErrors.customerName ? 'border-red-300' : ''}`}
          value={customerName}
          onChange={(e) => {
            setCustomerName(e.target.value);
            setValidationErrors((prev) => ({ ...prev, customerName: '' }));
          }}
          placeholder="Nombre completo"
          required
          disabled={isLoading}
          aria-invalid={validationErrors.customerName ? 'true' : 'false'}
          aria-describedby={validationErrors.customerName ? 'customerName-error' : undefined}
        />
        <FieldError error={validationErrors.customerName} />
      </div>

      {/* Customer Phone */}
      <div>
        <label htmlFor="customerPhone" className="label">
          N&uacute;mero de WhatsApp <span className="text-red-500">*</span>
        </label>
        <PhoneField
          id="customerPhone"
          variant="admin"
          value={{ iso: phoneIso, number: phoneNumber }}
          onChange={({ iso, number }) => {
            setPhoneIso(iso);
            setPhoneNumber(number);
            setValidationErrors((prev) => ({ ...prev, customerPhone: '' }));
          }}
          error={validationErrors.customerPhone}
          disabled={isLoading}
        />
      </div>
      {/* Customer Email (Optional) */}
      <div>
        <label htmlFor="customerEmail" className="label">
          Correo electrónico <span className="text-gray-400">(opcional)</span>
        </label>
        <input
          type="email"
          id="customerEmail"
          className="input"
          value={customerEmail}
          onChange={(e) => setCustomerEmail(e.target.value)}
          placeholder="correo@ejemplo.com"
          disabled={isLoading}
        />
      </div>

      {/* Payment Method */}
      <div>
        <label className="label">
          Método de pago <span className="text-red-500">*</span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setPaymentMethod('cash')}
            disabled={isLoading}
            className={`
              p-4 rounded-lg border-2 transition-all text-left
              ${paymentMethod === 'cash'
                ? 'border-green-500 bg-green-50'
                : 'border-gray-200 hover:border-gray-300'
              }
            `}
          >
            <div className="flex items-center gap-2 mb-1">
              <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              <span className="font-medium">Pago en efectivo</span>
            </div>
            <p className="text-xs text-gray-500">El cliente pagará en efectivo en el club</p>
          </button>
          <button
            type="button"
            onClick={() => setPaymentMethod('direct')}
            disabled={isLoading}
            className={`
              p-4 rounded-lg border-2 transition-all text-left
              ${paymentMethod === 'direct'
                ? 'border-green-500 bg-green-50'
                : 'border-gray-200 hover:border-gray-300'
              }
            `}
          >
            <div className="flex items-center gap-2 mb-1">
              <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="font-medium">Reserva directa</span>
            </div>
            <p className="text-xs text-gray-500">Reserva sin pago requerido aún</p>
          </button>
        </div>
      </div>

      {/* Notes */}
      <div>
        <label htmlFor="notes" className="label">
          Notas <span className="text-gray-400">(opcional)</span>
        </label>
        <textarea
          id="notes"
          className="input min-h-[80px]"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notas adicionales sobre la reserva..."
          disabled={isLoading}
        />
      </div>

      {/* Price Summary */}
      <div className="bg-green-50 rounded-lg p-4 flex justify-between items-center">
        <span className="font-medium text-gray-700">Precio total:</span>
        <span className="text-2xl font-bold text-green-600">{formatPriceToPEN(price)}</span>
      </div>
    </div>
  );

  // Render slot selection step
  const renderSlotSelection = () => (
    <div className="space-y-4">
      {/* Court Selection */}
      <div>
        <label htmlFor="court" className="label">
          Cancha
        </label>
        <select
          id="court"
          className="input"
          value={courtId ?? ''}
          onChange={(e) => {
            setCourtId(e.target.value ? parseInt(e.target.value, 10) : null);
            setStartHour(null);
          }}
          disabled={isLoading}
        >
          <option value="">Seleccionar cancha</option>
          {courts.map((court) => (
            <option key={court.id} value={court.id.toString()}>
              {court.name}
            </option>
          ))}
        </select>
      </div>

      {/* Date Selection */}
      <div>
        <label htmlFor="date" className="label">
          Fecha
        </label>
        <input
          type="date"
          id="date"
          className="input"
          value={date}
          min={getMinDate()}
          onChange={(e) => {
            setDate(e.target.value);
            setStartHour(null);
          }}
          required
          disabled={isLoading}
        />
      </div>

      {/* Slot Grid */}
      <div>
        <label className="label">Horarios disponibles</label>
        {isCheckingSlot ? (
          <div className="flex items-center justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600" />
          </div>
        ) : (
          <>
            {renderSlotGrid()}
            <div className="flex flex-wrap gap-4 mt-3 text-xs">
              <div className="flex items-center gap-1">
                <div className="w-4 h-4 bg-green-50 border-2 border-green-200 rounded" />
                <span className="text-gray-600">Disponible</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-4 h-4 bg-yellow-50 border-2 border-yellow-200 rounded" />
                <span className="text-gray-600">Reservado</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-4 h-4 bg-red-100 border-2 border-red-200 rounded" />
                <span className="text-gray-600">Bloqueado</span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 text-red-800 p-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Price display when slot selected */}
      {startHour !== null && (
        <div className="bg-green-50 rounded-lg p-4 flex justify-between items-center">
          <span className="font-medium text-gray-700">Precio:</span>
          <span className="text-xl font-bold text-green-600">{formatPriceToPEN(price)}</span>
        </div>
      )}
    </div>
  );

  // Modal footer based on step
  const renderFooter = () => {
    if (step === 'select') {
      return (
        <>
          <Button variant="secondary" onClick={onClose} disabled={isLoading}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            onClick={handleProceedToCustomer}
            disabled={!canProceedToCustomer() || isLoading}
          >
            Continuar
          </Button>
        </>
      );
    }

    if (step === 'customer') {
      return (
        <>
          <Button variant="secondary" onClick={handleBackToSelect} disabled={isLoading}>
            Volver
          </Button>
          <Button
            variant="primary"
            onClick={handleSubmit}
            isLoading={isLoading}
          >
            Crear Reserva Directa
          </Button>
        </>
      );
    }

    return null;
  };

  // Step indicator
  const renderStepIndicator = () => (
    <div className="flex items-center justify-center mb-6">
      <div className="flex items-center">
        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${step === 'select' ? 'bg-green-600 text-white' : 'bg-green-100 text-green-600'}`}>
          1
        </div>
        <span className="ml-2 text-sm font-medium text-gray-700">Seleccionar horario</span>
      </div>
      <div className={`w-16 h-0.5 mx-4 ${step === 'customer' ? 'bg-green-600' : 'bg-gray-200'}`} />
      <div className="flex items-center">
        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-medium ${step === 'customer' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-400'}`}>
          2
        </div>
        <span className="ml-2 text-sm font-medium text-gray-700">Datos del cliente</span>
      </div>
    </div>
  );

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Crear Reserva Directa"
      size="lg"
      footer={renderFooter()}
      closeOnBackdropClick={!isLoading}
    >
      {renderStepIndicator()}
      <form>
        {step === 'select' && renderSlotSelection()}
        {step === 'customer' && renderCustomerForm()}
      </form>
    </Modal>
  );
};

export default DirectReservationModal;