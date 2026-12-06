import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminDashboard from './AdminDashboard';

const mocks = vi.hoisted(() => ({
  loading: false,
  paymentsToReview: 5,
  navigate: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock('react-router-dom', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-router-dom')>()),
  useNavigate: () => mocks.navigate,
}));

vi.mock('@/lib/supabase', () => {
  const query: Record<string, unknown> = {};
  query.select = () => query;
  query.eq = () => query;
  query.order = () => Promise.resolve({ data: [], error: null });
  return { supabase: { from: () => query, auth: { getSession: vi.fn() } } };
});

vi.mock('@/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks')>()),
  // Same hook as the number next to "Pagos" in the menu
  usePendingPaymentsCount: () => mocks.paymentsToReview,
  useTodaysReservations: () => ({
    stats: { totalReservations: 4, pendingPayments: 2, blockedSlots: 1, availableSlots: 20 },
    courtAvailability: [],
    loading: mocks.loading,
    refresh: mocks.refresh,
  }),
  useCourts: () => ({
    courts: [
      { id: 1, name: 'Cancha 1', is_active: true, created_at: '' },
      { id: 2, name: 'Cancha 2', is_active: true, created_at: '' },
    ],
    loading: false,
  }),
  useAdminReservations: () => ({
    recentActivity: [],
    pendingConfirmations: 3,
    loading: mocks.loading,
    refresh: mocks.refresh,
  }),
}));

// The modals have their own tests; here we only check they are opened
vi.mock('./BlockSlotModal', () => ({
  default: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div>Modal de bloqueo</div> : null),
}));
vi.mock('./DirectReservationModal', () => ({
  default: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div>Modal de reserva</div> : null),
}));

const renderDashboard = () =>
  render(
    <MemoryRouter>
      <AdminDashboard />
    </MemoryRouter>
  );

const action = (name: RegExp) => screen.getByRole('button', { name });

describe('AdminDashboard payments summary', () => {
  afterEach(cleanup);

  it('shows the comprobantes to review, the same number as the menu and the payments page', () => {
    // Today's unpaid reservations (stats.pendingPayments = 2) are a different thing
    mocks.paymentsToReview = 5;
    renderDashboard();

    const card = screen.getByText('Pagos por Revisar').closest('div') as HTMLElement;
    expect(card).toHaveTextContent('5');
    expect(card).not.toHaveTextContent(/\b2\b/);
  });

  it('shows the same number as a badge on the payments shortcut', () => {
    mocks.paymentsToReview = 5;
    renderDashboard();
    expect(within(action(/Gestionar Pagos/)).getByText('5')).toBeInTheDocument();
  });

  it('shows no badge when nothing is waiting for review', () => {
    mocks.paymentsToReview = 0;
    renderDashboard();
    expect(within(action(/Gestionar Pagos/)).queryByText(/^\d+$/)).not.toBeInTheDocument();
  });
});

describe('AdminDashboard quick actions', () => {
  beforeEach(() => {
    mocks.navigate.mockReset();
    mocks.paymentsToReview = 5;
    mocks.loading = false;
  });
  afterEach(cleanup);

  it('opens the pending requests section', () => {
    renderDashboard();
    fireEvent.click(action(/Solicitudes Pendientes/));
    expect(mocks.navigate).toHaveBeenCalledWith('/admin/pending');
  });

  it('opens the calendar section', () => {
    renderDashboard();
    fireEvent.click(action(/Ver Calendario/));
    expect(mocks.navigate).toHaveBeenCalledWith('/admin/calendar');
  });

  it('opens the payments section', () => {
    renderDashboard();
    fireEvent.click(action(/Gestionar Pagos/));
    expect(mocks.navigate).toHaveBeenCalledWith('/admin/payments');
  });

  it('opens the block slot modal', () => {
    renderDashboard();
    expect(screen.queryByText('Modal de bloqueo')).not.toBeInTheDocument();
    fireEvent.click(action(/Bloquear Horario/));
    expect(screen.getByText('Modal de bloqueo')).toBeInTheDocument();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });

  it('opens the new reservation modal', () => {
    renderDashboard();
    fireEvent.click(action(/Nueva Reserva/));
    expect(screen.getByText('Modal de reserva')).toBeInTheDocument();
  });
});

describe('AdminDashboard data refresh', () => {
  beforeEach(() => {
    mocks.loading = false;
    mocks.paymentsToReview = 5;
  });
  afterEach(cleanup);

  it('shows the skeleton only while the data loads for the first time', () => {
    mocks.loading = true;
    renderDashboard();
    expect(screen.queryByText('Acciones Rápidas')).not.toBeInTheDocument();
  });

  // The dashboard refreshes itself (realtime and every 30 s). Swapping the whole screen for
  // the skeleton each time destroyed the open dialogs and wiped what had been typed in them.
  it('keeps an open dialog when the data refreshes', () => {
    const view = renderDashboard();
    fireEvent.click(action(/Bloquear Horario/));
    expect(screen.getByText('Modal de bloqueo')).toBeInTheDocument();

    mocks.loading = true; // a refresh starts
    view.rerender(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    );

    expect(screen.getByText('Modal de bloqueo')).toBeInTheDocument();
    expect(screen.getByText('Acciones Rápidas')).toBeInTheDocument();
  });

  it('keeps the new reservation dialog too', () => {
    const view = renderDashboard();
    fireEvent.click(action(/Nueva Reserva/));
    mocks.loading = true;
    view.rerender(
      <MemoryRouter>
        <AdminDashboard />
      </MemoryRouter>
    );
    expect(screen.getByText('Modal de reserva')).toBeInTheDocument();
  });
});