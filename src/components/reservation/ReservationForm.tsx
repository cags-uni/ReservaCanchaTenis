import React, { useState, useMemo, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components';
import Card from '@/components/common/Card';
import { formatDateToDD_MM_AAAA, formatTimeSlotRange, getTodayInLima, isDateNotInPast, formatHourTo12Hour } from '@/lib/dateUtils';
import { formatPriceToPEN } from '@/lib/currencyUtils';
import { validators, getErrorsRecord, validateReservationForm, type ValidationError } from '@/utils/validation';
import type { FareRange, TimeSlot } from '@/types';
import { TimeSlot as TimeSlotComponent } from '@/components';
import FieldError from '../common/FieldError';

// ============================================
// Interfaces
// ============================================

export interface ReservationFormData {
  customerName: string;
  customerPhone: string;
  customerEmail: string;
  courtId: number;
  date: string;
  startHour: number;
  price: number;
}

interface ReservationFormProps {
  // New interface (preferred)
  selectedCourt?: number;
  selectedDate?: string;
  selectedHour?: number;
  initialPrice?: number;
  onSubmit?: (data: ReservationFormData) => void;

  // Legacy interface (for backward compatibility)
  courtId?: number;
  date?: string;
  startHour?: number;
  price?: number;
  onSubmitLegacy?: (data: { customerName: string; customerPhone: string }) => void;
  onCancel?: () => void;

  // Common
  className?: string;
}

// ============================================
// Input Component (inline for this file)
// ============================================

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  helperText?: string;
}

const Input: React.FC<InputProps> = ({
  label,
  error,
  helperText,
  className = '',
  id,
  ...props
}) => {
  const inputId = id || label.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="space-y-1">
      <label
        htmlFor={inputId}
        className="block text-sm font-medium text-gray-700"
      >
        {label}
        {props.required && <span className="text-red-500 ml-1">*</span>}
      </label>
      <input
        id={inputId}
        className={`
          w-full px-4 py-2.5 rounded-lg border transition-colors duration-200
          focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent
          ${error
            ? 'border-red-300 bg-red-50 text-red-900 placeholder-red-300 focus:ring-red-500'
            : 'border-gray-300 bg-white text-gray-900 placeholder-gray-400'
          }
          disabled:bg-gray-100 disabled:cursor-not-allowed
          ${className}
        `.trim()}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={error ? `${inputId}-error` : helperText ? `${inputId}-helper` : undefined}
        {...props}
      />
      {helperText && !error && (
        <p id={`${inputId}-helper`} className="text-xs text-gray-500">
          {helperText}
        </p>
      )}
      <FieldError error={error} />
    </div>
  );
};

// ============================================
// Main Component
// ============================================

const ReservationForm: React.FC<ReservationFormProps> = (props) => {
  const {
    className = '',
  } = props;

  // Determine which interface is being used
  const isUsingLegacyInterface = 'onSubmitLegacy' in props || 'onCancel' in props;

  // Resolve effective values from either interface
  const selectedCourt = props.selectedCourt ?? props.courtId ?? 1;
  const selectedDate = props.selectedDate ?? props.date ?? getTodayInLima();
  const selectedHour = props.selectedHour ?? props.startHour ?? 0;
  const initialPrice = props.initialPrice ?? props.price;

  // Form state
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [localSelectedDate, setLocalSelectedDate] = useState(selectedDate);
  const [localSelectedHour, setLocalSelectedHour] = useState(selectedHour);

  // Validation errors state
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Data loading state
  const [fareRanges, setFareRanges] = useState<FareRange[]>([]);
  const [existingReservations, setExistingReservations] = useState<TimeSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Determine effective values
  const effectiveDate = localSelectedDate;
  const effectiveHour = localSelectedHour;

  // Fetch fare ranges on mount
  useEffect(() => {
    const fetchFareRanges = async () => {
      try {
        const { data, error } = await supabase
          .from('fare_ranges')
          .select('*')
          .eq('is_active', true)
          .order('start_hour', { ascending: true });

        if (error) throw error;
        setFareRanges((data ?? []) as FareRange[]);
      } catch (err) {
        console.error('Error fetching fare ranges:', err);
      } finally {
        setLoading(false);
      }
    };

    void fetchFareRanges();
  }, []);

  // Fetch existing reservations for the selected date and court
  useEffect(() => {
    const fetchReservations = async () => {
      try {
        const { data, error } = await supabase
          .from('reservations')
          .select('*')
          .eq('date', effectiveDate)
          .eq('court_id', selectedCourt)
          .in('status', ['pending_confirmation', 'confirmed']);

        if (error) throw error;

        const slots: TimeSlot[] = [];
        const reservedHours = new Set<number>();

        (data ?? []).forEach((res) => {
          reservedHours.add(res.start_hour);
        });

        // Create time slots for all hours
        for (let hour = 7; hour < 22; hour++) {
          slots.push({
            hour,
            available: !reservedHours.has(hour),
          });
        }

        setExistingReservations(slots);
      } catch (err) {
        console.error('Error fetching reservations:', err);
      }
    };

    void fetchReservations();
  }, [effectiveDate, selectedCourt]);

  // Calculate price for selected hour
  const currentPrice = useMemo(() => {
    if (initialPrice !== undefined) {
      return initialPrice;
    }

    const applicableRange = fareRanges.find(
      (range) => effectiveHour >= range.start_hour && effectiveHour < range.end_hour
    );

    return applicableRange?.price ?? 0;
  }, [fareRanges, effectiveHour, initialPrice]);

  // Generate available time slots for display
  const availableTimeSlots = useMemo(() => {
    return existingReservations.map((slot) => ({
      time: formatTimeSlotRange(slot.hour),
      status: slot.available ? ('available' as const) : ('reserved' as const),
      hour: slot.hour,
      price: currentPrice,
    }));
  }, [existingReservations, currentPrice]);

  // Handle date change
  const handleDateChange = (newDate: string) => {
    setLocalSelectedDate(newDate);
    setErrors((prev) => ({ ...prev, date: '' }));
  };

  // Handle time selection
  const handleTimeSelect = (hour: number) => {
    setLocalSelectedHour(hour);
    setErrors((prev) => ({ ...prev, time: '' }));
  };

  // Validate entire form
  const validateForm = (): boolean => {
    const result = validateReservationForm({
      customerName,
      customerPhone,
      customerEmail,
      date: effectiveDate,
      startHour: effectiveHour,
    });

    const errorsRecord = getErrorsRecord(result.errors);
    setErrors(errorsRecord);

    // Focus on first error field if there are errors
    if (!result.isValid && typeof document !== 'undefined') {
      const firstErrorField = document.querySelector('[aria-invalid="true"]') as HTMLElement;
      firstErrorField?.focus();
    }

    return result.isValid;
  };

  // Handle form submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      return;
    }

    setSubmitting(true);

    try {
      const formData: ReservationFormData = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerEmail: customerEmail.trim(),
        courtId: selectedCourt,
        date: effectiveDate,
        startHour: effectiveHour,
        price: currentPrice,
      };

      if (isUsingLegacyInterface && props.onSubmitLegacy) {
        props.onSubmitLegacy({
          customerName: formData.customerName,
          customerPhone: formData.customerPhone,
        });
      } else if (props.onSubmit) {
        props.onSubmit(formData);
      }
    } finally {
      setSubmitting(false);
    }
  };

  // Generate date options (next 60 days)
  const dateOptions = useMemo(() => {
    const options: { value: string; label: string }[] = [];
    const todayDate = new Date();

    for (let i = 0; i < 60; i++) {
      const date = new Date(todayDate);
      date.setDate(date.getDate() + i);
      const dateStr = date.toISOString().split('T')[0];

      options.push({
        value: dateStr,
        label: formatDateToDD_MM_AAAA(dateStr),
      });
    }

    return options;
  }, []);

  if (loading) {
    return (
      <div className={`flex items-center justify-center py-12 ${className}`}>
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-green-600 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-gray-500">Cargando horarios disponibles...</p>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={className}>
      {/* Reservation Summary Card */}
      <Card className="mb-6 bg-gradient-to-r from-green-50 to-emerald-50 border-green-200">
        <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          Resumen de tu Reserva
        </h3>

        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white rounded-lg p-3 shadow-sm">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Cancha</p>
            <p className="font-semibold text-gray-800">
              {selectedCourt === 1 ? 'Cancha 1' : 'Cancha 2'}
            </p>
          </div>

          <div className="bg-white rounded-lg p-3 shadow-sm">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Precio</p>
            <p className="font-semibold text-green-600 text-lg">
              {formatPriceToPEN(currentPrice)}
            </p>
          </div>

          <div className="bg-white rounded-lg p-3 shadow-sm">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Fecha</p>
            <p className="font-semibold text-gray-800">
              {formatDateToDD_MM_AAAA(effectiveDate)}
            </p>
          </div>

          <div className="bg-white rounded-lg p-3 shadow-sm">
            <p className="text-xs text-gray-500 uppercase tracking-wide mb-1">Hora</p>
            <p className="font-semibold text-gray-800">
              {formatHourTo12Hour(effectiveHour)}
            </p>
          </div>
        </div>
      </Card>

      {/* Personal Information Section */}
      <Card className="mb-6">
        <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
          </svg>
          Datos Personales
        </h3>

        <div className="space-y-4">
          <Input
            label="Nombre completo"
            value={customerName}
            onChange={(e) => {
              setCustomerName(e.target.value);
              setErrors((prev) => ({ ...prev, customerName: '' }));
            }}
            error={errors.customerName}
            placeholder="Ej: Juan Pérez García"
            required
            autoComplete="name"
          />

          <Input
            label="Número de WhatsApp"
            type="tel"
            value={customerPhone}
            onChange={(e) => {
              const value = e.target.value.replace(/\D/g, '').slice(0, 9);
              setCustomerPhone(value);
              setErrors((prev) => ({ ...prev, customerPhone: '' }));
            }}
            error={errors.customerPhone}
            placeholder="9xxxxxxxx"
            required
            autoComplete="tel"
            helperText="Número de 9 dígitos para recibir confirmaciones por WhatsApp"
          />

          <Input
            label="Correo electrónico"
            type="email"
            value={customerEmail}
            onChange={(e) => {
              setCustomerEmail(e.target.value);
              setErrors((prev) => ({ ...prev, customerEmail: '' }));
            }}
            error={errors.customerEmail}
            placeholder="tu@email.com"
            required
            autoComplete="email"
            helperText="Te enviaremos la confirmación de tu reserva"
          />
        </div>
      </Card>

      {/* Date and Time Selection */}
      <Card className="mb-6">
        <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
          <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Fecha y Hora
        </h3>

        {/* Date Selection */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Fecha <span className="text-red-500">*</span>
          </label>
          <select
            value={effectiveDate}
            onChange={(e) => handleDateChange(e.target.value)}
            className={`
              w-full px-4 py-2.5 rounded-lg border transition-colors duration-200
              focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent
              ${errors.date
                ? 'border-red-300 bg-red-50 text-red-900'
                : 'border-gray-300 bg-white text-gray-900'
              }
            `.trim()}
            aria-invalid={errors.date ? 'true' : 'false'}
            aria-describedby={errors.date ? 'date-error' : undefined}
          >
            {dateOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          {errors.date && (
            <p id="date-error" className="text-sm text-red-600 mt-1 flex items-center gap-1" role="alert">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              {errors.date}
            </p>
          )}
        </div>

        {/* Time Slot Selection */}
        <div className="mb-2">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Horario <span className="text-red-500">*</span>
          </label>

          {availableTimeSlots.length === 0 ? (
            <p className="text-gray-500 text-sm py-4 text-center">
              No hay horarios disponibles para esta fecha
            </p>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-64 overflow-y-auto">
              {availableTimeSlots.map((slot) => (
                <TimeSlotComponent
                  key={slot.hour}
                  time={slot.time}
                  status={slot.status}
                  onClick={slot.status === 'available' ? () => handleTimeSelect(slot.hour) : undefined}
                  price={slot.price}
                  className={effectiveHour === slot.hour ? 'ring-2 ring-green-500 ring-offset-1' : ''}
                />
              ))}
            </div>
          )}

          {errors.time && (
            <p className="text-sm text-red-600 mt-1 flex items-center gap-1" role="alert">
              <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
              </svg>
              {errors.time}
            </p>
          )}

          <p className="text-xs text-gray-500 mt-3">
            Los horarios en verde están disponibles. Haz clic para seleccionar.
          </p>
        </div>
      </Card>

      {/* Submit Button */}
      <div className="flex gap-3">
        {props.onCancel ? (
          <Button
            type="button"
            variant="outline"
            onClick={props.onCancel}
            className="flex-1"
          >
            Cancelar
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            onClick={() => window.history.back()}
            className="flex-1"
          >
            Cancelar
          </Button>
        )}
        <Button
          type="submit"
          isLoading={submitting}
          className="flex-1"
          size="lg"
        >
          {submitting ? 'Procesando...' : 'Continuar al Pago'}
        </Button>
      </div>

      {/* Help Text */}
      <p className="text-xs text-gray-500 text-center mt-4">
        Al continuar, aceptas nuestras políticas de reserva y cancelación.
      </p>
    </form>
  );
};

export default ReservationForm;