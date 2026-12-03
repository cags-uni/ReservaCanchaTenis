import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ReservationForm } from '@/components';
import type { ReservationFormData } from '@/components/reservation/ReservationForm';
import { createReservation, type ReservationData, type ReservationResponse } from '@/api/reservation';
import useToast from '@/hooks/useToast';
import { formatDateToDD_MM_AAAA, formatTimeSlotRange } from '@/lib/dateUtils';
import { formatPriceToPEN } from '@/lib/currencyUtils';

// ============================================
// Interfaces
// ============================================

interface ReservationPageState {
  courtId: number;
  date: string;
  startHour: number;
  price: number;
}

// ============================================
// Main Component
// ============================================

const ReservationPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { showToast } = useToast();

  // Get state from navigation or use defaults
  const state = location.state as ReservationPageState | null;
  const courtId = state?.courtId ?? 1;
  const date = state?.date ?? new Date().toISOString().split('T')[0];
  const startHour = state?.startHour ?? 9;
  const price = state?.price ?? 0;

  // Handle form submission
  const handleSubmit = async (data: ReservationFormData) => {
    try {
      // Map form data to API format
      const reservationData: ReservationData = {
        courtId: data.courtId,
        date: data.date,
        startHour: data.startHour,
        customerName: data.customerName,
        customerPhone: data.customerPhone,
        customerEmail: data.customerEmail,
        paymentMethod: 'yape', // Default to Yape, could be selected in a future step
        price: data.price,
      };

      // Create the reservation
      const result: ReservationResponse = await createReservation(reservationData);

      if (result.success) {
        showToast({
          type: 'success',
          title: '¡Reserva creada!',
          message: 'Por favor, completa el pago.',
        });

        // Navigate to My Reservations to show the new reservation
        navigate('/my-reservations', {
          state: { newReservationId: result.reservationId },
        });
      } else {
        showToast({
          type: 'error',
          title: 'Error al crear reserva',
          message: result.message || 'Por favor, intenta de nuevo.',
        });
      }
    } catch (error) {
      console.error('Error creating reservation:', error);
      showToast({
        type: 'error',
        title: 'Error',
        message: error instanceof Error ? error.message : 'Error al crear la reserva. Por favor, intenta de nuevo.',
      });
    }
  };

  // Handle cancel
  const handleCancel = () => {
    navigate('/calendar');
  };

  return (
    <div className="container-responsive py-4">
      {/* Page Header */}
      <div className="mb-6">
        <button
          type="button"
          onClick={() => navigate('/calendar')}
          className="text-green-600 hover:text-green-700 text-sm font-medium flex items-center gap-1 mb-3"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Volver al calendario
        </button>
        <h1 className="text-2xl font-bold text-gray-900">Completar Reserva</h1>
        <p className="text-gray-600 text-sm">
          Ingresa tus datos para confirmar tu reserva en {formatDateToDD_MM_AAAA(date)}
        </p>
      </div>

      {/* Reservation Form */}
      <ReservationForm
        selectedCourt={courtId}
        selectedDate={date}
        selectedHour={startHour}
        initialPrice={price}
        onSubmit={handleSubmit}
        onCancel={handleCancel}
      />
    </div>
  );
};

export default ReservationPage;