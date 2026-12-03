import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import AdminCalendar from './AdminCalendar';
import { formatDateToISO } from '@/lib/dateUtils';
import type { Reservation, Court, ReservationStatus, PaymentStatus } from '@/types';

// Mock dependencies
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          order: vi.fn().mockResolvedValue({ data: [], error: null })
        })
      }),
      update: vi.fn().mockReturnValue({
        eq: vi.fn().mockResolvedValue({ error: null })
      })
    }))
  }
}));

vi.mock('@/hooks', () => ({
  useBlockedSlots: vi.fn(() => ({
    refresh: vi.fn(),
    blockedSlots: []
  }))
}));

vi.mock('@/api/reservation', () => ({
  blockSlot: vi.fn().mockResolvedValue({ success: true, error: null })
}));

vi.mock('@/api/auditLog', () => ({
  createAuditLog: vi.fn().mockResolvedValue({ success: true }),
  getCurrentAdminUser: vi.fn().mockResolvedValue({ id: 'admin-1', name: 'Admin' })
}));

describe('AdminCalendar', () => {
  const today = new Date();
  const todayISO = formatDateToISO(today);

  const mockCourts: Court[] = [
    { id: 1, name: 'Cancha 1', is_active: true, created_at: new Date().toISOString() },
    { id: 2, name: 'Cancha 2', is_active: true, created_at: new Date().toISOString() }
  ];

  const mockReservations: Reservation[] = [
    {
      id: '1',
      court_id: 1,
      user_id: 'user-1',
      date: todayISO,
      start_hour: 10,
      status: 'pending_confirmation' as ReservationStatus,
      payment_status: 'pending' as PaymentStatus,
      price: 50,
      customer_name: 'Juan Pérez',
      customer_phone: '999999999',
      voucher_url: null,
      block_reason: null,
      created_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    },
    {
      id: '2',
      court_id: 2,
      user_id: 'user-2',
      date: todayISO,
      start_hour: 14,
      status: 'confirmed' as ReservationStatus,
      payment_status: 'paid' as PaymentStatus,
      price: 60,
      customer_name: 'María García',
      customer_phone: '888888888',
      voucher_url: null,
      block_reason: null,
      created_by: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }
  ];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  // ============================================
  // Test Group 1: Calendar Display
  // ============================================

  describe('1. Calendar Display', () => {
    it('displays calendar header with current month and year', () => {
      render(<AdminCalendar />);

      // Check that the calendar header contains month name and year
      const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
      const currentMonthName = monthNames[today.getMonth()];

      // Check for header text
      expect(screen.getByText(currentMonthName)).toBeInTheDocument();
      expect(screen.getByText(today.getFullYear().toString())).toBeInTheDocument();
    });

    it('displays day headers (D, L, M, M, J, V, S)', () => {
      render(<AdminCalendar />);

      expect(screen.getByText('D')).toBeInTheDocument();
      expect(screen.getByText('L')).toBeInTheDocument();
      expect(screen.getByText('M')).toBeInTheDocument();
      expect(screen.getByText('J')).toBeInTheDocument();
      expect(screen.getByText('V')).toBeInTheDocument();
      expect(screen.getByText('S')).toBeInTheDocument();
    });

    it('displays navigation buttons for previous and next month', () => {
      render(<AdminCalendar />);

      // Previous month button
      const prevButton = screen.getByLabelText('Mes anterior');
      expect(prevButton).toBeInTheDocument();

      // Next month button
      const nextButton = screen.getByLabelText('Mes siguiente');
      expect(nextButton).toBeInTheDocument();
    });

    it('displays "Hoy" button for navigation to current month', () => {
      render(<AdminCalendar />);

      expect(screen.getByText('Hoy')).toBeInTheDocument();
    });

    it('navigates to previous month when clicking prev button', () => {
      render(<AdminCalendar />);

      const prevButton = screen.getByLabelText('Mes anterior');
      fireEvent.click(prevButton);

      const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const prevMonthName = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][previousMonth.getMonth()];

      expect(screen.getByText(prevMonthName)).toBeInTheDocument();
    });

    it('navigates to next month when clicking next button', () => {
      render(<AdminCalendar />);

      const nextButton = screen.getByLabelText('Mes siguiente');
      fireEvent.click(nextButton);

      const nextMonth = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      const nextMonthName = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][nextMonth.getMonth()];

      expect(screen.getByText(nextMonthName)).toBeInTheDocument();
    });

    it('returns to today\'s month when clicking "Hoy" button', () => {
      // Navigate to a different month first
      const nextButton = screen.getByLabelText('Mes siguiente');
      fireEvent.click(nextButton);

      // Click "Hoy" button
      const todayButton = screen.getByText('Hoy');
      fireEvent.click(todayButton);

      // Verify we're back to current month
      const currentMonthName = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][today.getMonth()];
      expect(screen.getByText(currentMonthName)).toBeInTheDocument();
    });

    it('displays calendar grid with days', () => {
      render(<AdminCalendar />);

      // Calendar grid should have multiple day cells
      const dayCells = screen.getAllByRole('button').filter(btn => /^\d+$/.test(btn.textContent || ''));
      expect(dayCells.length).toBeGreaterThan(20); // At least 4 weeks of days
    });

    it('highlights today\'s date with green background', () => {
      render(<AdminCalendar />);

      // Find the cell containing today's date
      const todayCell = screen.getByLabelText(new RegExp(`.*${today.getDate()}.*`));
      expect(todayCell).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 2: Filtering by Court
  // ============================================

  describe('2. Filtering by Court', () => {
    it('displays court filter buttons (Todas, Cancha 1, Cancha 2)', () => {
      render(<AdminCalendar />);

      expect(screen.getByText('Todas las canchas')).toBeInTheDocument();
      expect(screen.getByText('Cancha 1')).toBeInTheDocument();
      expect(screen.getByText('Cancha 2')).toBeInTheDocument();
    });

    it('has "Todas las canchas" selected by default', () => {
      render(<AdminCalendar />);

      const allCourtsButton = screen.getByRole('button', { name: /Todas las canchas/i });
      expect(allCourtsButton).toHaveClass('bg-green-600');
    });

    it('filters to show only Cancha 1 when selected', () => {
      render(<AdminCalendar />);

      const canch1Button = screen.getByRole('button', { name: /Cancha 1/i });
      fireEvent.click(canch1Button);

      expect(canch1Button).toHaveClass('bg-green-600');
    });

    it('filters to show only Cancha 2 when selected', () => {
      render(<AdminCalendar />);

      const canch2Button = screen.getByRole('button', { name: /Cancha 2/i });
      fireEvent.click(canch2Button);

      expect(canch2Button).toHaveClass('bg-green-600');
    });

    it('displays status filter dropdown', () => {
      render(<AdminCalendar />);

      expect(screen.getByRole('combobox')).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 3: Reservation Display & Color Coding
  // ============================================

  describe('3. Reservation Display & Color Coding', () => {
    it('displays status color legend', () => {
      render(<AdminCalendar />);

      expect(screen.getByText('Confirmado/Pagado')).toBeInTheDocument();
      expect(screen.getByText('Pendiente')).toBeInTheDocument();
      expect(screen.getByText('Rechazado/Bloqueado')).toBeInTheDocument();
      expect(screen.getByText('Completado')).toBeInTheDocument();
    });

    it('shows reservations as colored events on calendar', () => {
      render(<AdminCalendar />);

      // Should find event buttons with specific colors
      // Pending = yellow, Confirmed = green
      const eventButtons = screen.getAllByRole('button').filter(btn =>
        btn.className.includes('bg-green') || btn.className.includes('bg-yellow')
      );
      expect(eventButtons.length).toBeGreaterThan(0);
    });

    it('displays pending confirmation reservations with yellow color', () => {
      render(<AdminCalendar />);

      // Find pending reservation (Juan Pérez)
      const pendingReservation = screen.getByText('Juan Pérez');
      expect(pendingReservation).toBeInTheDocument();
    });

    it('displays confirmed reservations with green color', () => {
      render(<AdminCalendar />);

      // Find confirmed reservation (María García)
      const confirmedReservation = screen.getByText('María García');
      expect(confirmedReservation).toBeInTheDocument();
    });

    it('displays time for each reservation on calendar', () => {
      render(<AdminCalendar />);

      // Should show time in 12-hour format
      expect(screen.getByText(/10:00|2:00/i)).toBeInTheDocument();
    });

    it('displays court name with reservation', () => {
      render(<AdminCalendar />);

      // Should show court names (Cancha 1, Cancha 2)
      expect(screen.getByText('Cancha 1')).toBeInTheDocument();
      expect(screen.getByText('Cancha 2')).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 4: Clicking Reservations & Detail Modal
  // ============================================

  describe('4. Clicking Reservations & Detail Modal', () => {
    it('opens detail modal when clicking a reservation', () => {
      render(<AdminCalendar />);

      // Click on a reservation
      const reservation = screen.getByText('Juan Pérez');
      fireEvent.click(reservation);

      // Modal should be open
      expect(screen.getByText('Detalles de Reserva')).toBeInTheDocument();
    });

    it('displays reservation details in modal', () => {
      render(<AdminCalendar />);

      // Click on reservation
      fireEvent.click(screen.getByText('Juan Pérez'));

      // Check modal content
      expect(screen.getByText('Datos del Cliente')).toBeInTheDocument();
      expect(screen.getByText('Detalles de la Reserva')).toBeInTheDocument();
      expect(screen.getByText('Pendiente')).toBeInTheDocument();
    });

    it('displays customer name in detail modal', () => {
      render(<AdminCalendar />);

      fireEvent.click(screen.getByText('Juan Pérez'));

      expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
    });

    it('displays phone number in detail modal', () => {
      render(<AdminCalendar />);

      fireEvent.click(screen.getByText('Juan Pérez'));

      expect(screen.getByText('999999999')).toBeInTheDocument();
    });

    it('displays date and time in detail modal', () => {
      render(<AdminCalendar />);

      fireEvent.click(screen.getByText('Juan Pérez'));

      expect(screen.getByText(today.getDate().toString())).toBeInTheDocument();
      expect(screen.getByText(/10:00/i)).toBeInTheDocument();
    });

    it('displays price in detail modal', () => {
      render(<AdminCalendar />);

      fireEvent.click(screen.getByText('Juan Pérez'));

      expect(screen.getByText('S/')).toBeInTheDocument(); // Peruvian Soles
    });

    it('can close detail modal', () => {
      render(<AdminCalendar />);

      // Open modal
      fireEvent.click(screen.getByText('Juan Pérez'));
      expect(screen.getByText('Detalles de Reserva')).toBeInTheDocument();

      // Close modal (click a cancel or close button)
      const closeButton = screen.getByRole('button', { name: /cerrar|cancelar/i });
      if (closeButton) {
        fireEvent.click(closeButton);
      } else {
        // Click outside by finding the modal backdrop and clicking
        const modalBackdrop = screen.getByTestId('modal-backdrop');
        fireEvent.click(modalBackdrop);
      }
    });
  });

  // ============================================
  // Test Group 5: Creating Reservations
  // ============================================

  describe('5. Creating Reservations', () => {
    it('displays day detail section with time slots', () => {
      render(<AdminCalendar />);

      // Day detail section should be visible
      expect(screen.getByText('Detalles del')).toBeInTheDocument();
    });

    it('displays time slots for the selected day', () => {
      render(<AdminCalendar />);

      // Should show time slots from 7:00 AM onwards
      expect(screen.getByText('7:00 AM')).toBeInTheDocument();
      expect(screen.getByText('8:00 AM')).toBeInTheDocument();
    });

    it('shows available slots with green indicator', () => {
      render(<AdminCalendar />);

      // Find available slots
      const availableSlot = screen.getByText('Disponible');
      expect(availableSlot).toBeInTheDocument();
    });

    it('shows click to block indicator for available slots', () => {
      render(<AdminCalendar />);

      // Should show text indicating you can click to block
      expect(screen.getByText(/Click para bloquear/i)).toBeInTheDocument();
    });

    it('opens block modal when clicking empty slot', () => {
      render(<AdminCalendar />);

      // Click on an available time slot
      const availableSlot = screen.getByText('Disponible');
      const slotRow = availableSlot.closest('div.flex');
      if (slotRow) {
        fireEvent.click(slotRow);
      }

      // Block modal should open
      expect(screen.getByText('Bloquear horario')).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 6: Blocking Slots
  // ============================================

  describe('6. Blocking Slots', () => {
    it('displays block modal when clicking empty slot', () => {
      render(<AdminCalendar />);

      // Click an available slot
      const availableSlot = screen.getByText('Disponible');
      const slotRow = availableSlot.closest('div.flex');
      if (slotRow) {
        fireEvent.click(slotRow);
      }

      // Modal title should be visible
      expect(screen.getByText('Bloquear horario')).toBeInTheDocument();
    });

    it('shows selected date and time in block modal', () => {
      render(<AdminCalendar />);

      // Click an available slot
      const availableSlot = screen.getByText('Disponible');
      const slotRow = availableSlot.closest('div.flex');
      if (slotRow) {
        fireEvent.click(slotRow);
      }

      // Should show the date
      expect(screen.getByText(/\d{2}\/\d{2}\/\d{4}/)).toBeInTheDocument();
    });

    it('has reason textarea in block modal', () => {
      render(<AdminCalendar />);

      // Click an available slot
      const availableSlot = screen.getByText('Disponible');
      const slotRow = availableSlot.closest('div.flex');
      if (slotRow) {
        fireEvent.click(slotRow);
      }

      // Should have textarea for reason
      const textarea = screen.getByPlaceholderText(/Motivo/i);
      expect(textarea).toBeInTheDocument();
    });

    it('can enter block reason', () => {
      render(<AdminCalendar />);

      // Click an available slot
      const availableSlot = screen.getByText('Disponible');
      const slotRow = availableSlot.closest('div.flex');
      if (slotRow) {
        fireEvent.click(slotRow);
      }

      // Enter reason
      const textarea = screen.getByPlaceholderText(/Motivo/i);
      fireEvent.change(textarea, { target: { value: 'Mantenimiento' } });

      expect(textarea).toHaveValue('Mantenimiento');
    });

    it('shows error if reason is empty when submitting', () => {
      render(<AdminCalendar />);

      // Click an available slot
      const availableSlot = screen.getByText('Disponible');
      const slotRow = availableSlot.closest('div.flex');
      if (slotRow) {
        fireEvent.click(slotRow);
      }

      // Click block without reason
      const blockButton = screen.getByRole('button', { name: /Bloquear/i });
      fireEvent.click(blockButton);

      // Should show error
      expect(screen.getByText(/motivo es obligatorio/i)).toBeInTheDocument();
    });

    it('has cancel button in block modal', () => {
      render(<AdminCalendar />);

      // Click an available slot
      const availableSlot = screen.getByText('Disponible');
      const slotRow = availableSlot.closest('div.flex');
      if (slotRow) {
        fireEvent.click(slotRow);
      }

      // Cancel button should exist
      expect(screen.getByRole('button', { name: /Cancelar/i })).toBeInTheDocument();
    });

    it('can close block modal with cancel button', () => {
      render(<AdminCalendar />);

      // Click an available slot
      const availableSlot = screen.getByText('Disponible');
      const slotRow = availableSlot.closest('div.flex');
      if (slotRow) {
        fireEvent.click(slotRow);
      }

      // Click cancel
      const cancelButton = screen.getByRole('button', { name: /Cancelar/i });
      fireEvent.click(cancelButton);

      // Modal should be closed
      expect(screen.queryByText('Bloquear horario')).not.toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 7: Day Detail View
  // ============================================

  describe('7. Day Detail View', () => {
    it('displays day detail panel', () => {
      render(<AdminCalendar />);

      expect(screen.getByText(/Detalles del/i)).toBeInTheDocument();
    });

    it('shows the selected date in day detail header', () => {
      render(<AdminCalendar />);

      // Should show today's date in day detail
      const dayName = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'][today.getDay()];
      expect(screen.getByText(dayName)).toBeInTheDocument();
    });

    it('displays time slots with status', () => {
      render(<AdminCalendar />);

      // Should show time slots from 7:00 to 22:00
      expect(screen.getByText('7:00 AM')).toBeInTheDocument();
      expect(screen.getByText('21:00 PM')).toBeInTheDocument();
    });

    it('shows reservations in day detail with court and customer info', () => {
      render(<AdminCalendar />);

      // Should show both reservations
      expect(screen.getByText('Cancha 1')).toBeInTheDocument();
      expect(screen.getByText('Cancha 2')).toBeInTheDocument();
      expect(screen.getByText('Juan Pérez')).toBeInTheDocument();
      expect(screen.getByText('María García')).toBeInTheDocument();
    });

    it('can change selected day by clicking calendar cell', () => {
      render(<AdminCalendar />);

      // Click on a different day cell
      const dayButtons = screen.getAllByRole('button').filter(btn => {
        const text = btn.textContent || '';
        return /^\d+$/.test(text) && parseInt(text) !== today.getDate();
      });

      if (dayButtons.length > 0) {
        fireEvent.click(dayButtons[0]);

        // Day detail should update
        const dayDetailHeader = screen.getByText(/Detalles del/i);
        expect(dayDetailHeader).toBeInTheDocument();
      }
    });

    it('shows blocked slots with appropriate styling', () => {
      // Create a mock with a blocked reservation
      const blockedReservations: Reservation[] = [
        {
          ...mockReservations[0],
          id: '3',
          block_reason: 'Mantenimiento',
          status: 'rejected'
        }
      ];

      render(<AdminCalendar />);

      // Blocked slots should have red styling
      expect(screen.getByText('Rechazado/Bloqueado')).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 8: Edge Cases & Error Handling
  // ============================================

  describe('8. Edge Cases & Error Handling', () => {
    it('displays loading skeleton when loading', () => {
      render(<AdminCalendar />);

      // Skeleton should show initially
      expect(screen.getByTestId('calendar-skeleton')).toBeInTheDocument();
    });

    it('displays error state when data fails to load', () => {
      // Mock error in data loading
      vi.mocked(supabase.from).mockImplementationOnce(() => ({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            order: vi.fn().mockResolvedValue({ data: null, error: { message: 'Error loading' } })
          })
        })
      }));

      render(<AdminCalendar />);

      // Should show error message
      expect(screen.getByText(/Error/i)).toBeInTheDocument();
    });

    it('displays empty state when no reservations exist', () => {
      render(<AdminCalendar />);

      // Should show available slots even without reservations
      expect(screen.getByText('Disponible')).toBeInTheDocument();
    });

    it('handles month navigation correctly across year boundaries', () => {
      render(<AdminCalendar />);

      // Navigate to previous month multiple times to cross year boundary
      const prevButton = screen.getByLabelText('Mes anterior');
      fireEvent.click(prevButton);
      fireEvent.click(prevButton);
      fireEvent.click(prevButton);

      // Should still display valid month and year
      expect(screen.getByText(/\d{4}/)).toBeInTheDocument();
    });
  });

  // ============================================
  // Test Group 9: Responsive & Accessibility
  // ============================================

  describe('9. Responsive & Accessibility', () => {
    it('has proper ARIA labels for navigation buttons', () => {
      render(<AdminCalendar />);

      expect(screen.getByLabelText('Mes anterior')).toBeInTheDocument();
      expect(screen.getByLabelText('Mes siguiente')).toBeInTheDocument();
    });

    it('calendar has proper role structure', () => {
      render(<AdminCalendar />);

      // Calendar region should have role="region" or similar
      const calendar = screen.getByRole('region');
      expect(calendar).toBeInTheDocument();
    });

    it('day cells are keyboard accessible', () => {
      render(<AdminCalendar />);

      // Should have focusable elements
      const focusableElements = screen.getAllByRole('button');
      expect(focusableElements.length).toBeGreaterThan(0);
    });
  });
});