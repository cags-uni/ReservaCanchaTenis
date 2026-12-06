import React, { useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import {
  useAdminReservations,
  useCourts,
  useTodaysReservations,
  usePendingPaymentsCount,
} from '@/hooks';
import { getTimeSlots, DEFAULT_OPENING_HOUR, DEFAULT_CLOSING_HOUR, formatTimeSlotRange } from '@/lib/dateUtils';
import { ReservationStatus, PaymentStatus, Court, FareRange } from '@/types';
import Card from '../common/Card';
import Button from '../common/Button';
import { Skeleton } from '@/components';
import PendingIndicator from '../common/PendingIndicator';
import DirectReservationModal from './DirectReservationModal';
import BlockSlotModal from './BlockSlotModal';

interface AdminDashboardProps {
  onNavigateToPending?: () => void;
  onNavigateToBlockSlot?: () => void;
  onNavigateToCalendar?: () => void;
  onNavigateToPayments?: () => void;
  onNavigateToDirectReservation?: () => void;
}

interface DashboardStats {
  totalTodayReservations: number;
  pendingConfirmations: number;
  pendingPayments: number;
  availableSlots: number;
  blockedSlots: number;
  totalSlots: number;
}

interface CourtOccupancy {
  courtId: number;
  courtName: string;
  reserved: number;
  blocked: number;
  available: number;
  occupancyPercentage: number;
}

interface RecentActivity {
  id: string;
  type: 'reservation' | 'payment' | 'block' | 'unblock' | 'status_change';
  title: string;
  description: string;
  timestamp: string;
  color: string;
}

const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onNavigateToPending,
  onNavigateToBlockSlot,
  onNavigateToCalendar,
  onNavigateToPayments,
  onNavigateToDirectReservation,
}) => {
  const navigate = useNavigate();
  const { stats, courtAvailability, loading: loadingToday, refresh: refreshToday } = useTodaysReservations();
  const { courts, loading: loadingCourts } = useCourts();
  // Same number as "Pagos" in the menu and "Comprobantes por revisar" in the payments page
  const paymentsToReview = usePendingPaymentsCount();
  const {
    recentActivity,
    pendingConfirmations: allPendingConfirmations,
    loading: loadingAdmin,
    refresh: refreshAdmin,
  } = useAdminReservations({ enableRealtime: true });

  const [fareRanges, setFareRanges] = useState<FareRange[]>([]);
  const [isDirectReservationModalOpen, setIsDirectReservationModalOpen] = useState(false);
  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);

  // Quick actions: an explicit handler wins, otherwise go to the matching admin section
  const goToPending = onNavigateToPending ?? (() => navigate('/admin/pending'));
  const goToCalendar = onNavigateToCalendar ?? (() => navigate('/admin/calendar'));
  const goToPayments = onNavigateToPayments ?? (() => navigate('/admin/payments'));
  const openBlockSlot = onNavigateToBlockSlot ?? (() => setIsBlockModalOpen(true));

  const loading = loadingToday || loadingCourts || loadingAdmin;

  // Only the first load replaces the screen with the skeleton. The data refreshes itself
  // (realtime and every 30 s); swapping the whole dashboard for the skeleton each time
  // destroyed the open dialogs and wiped what the administrator had typed in them.
  const [hasLoaded, setHasLoaded] = useState(false);
  React.useEffect(() => {
    if (!loading) setHasLoaded(true);
  }, [loading]);

  // Fetch fare ranges
  React.useEffect(() => {
    const fetchFareRanges = async () => {
      const { data } = await supabase
        .from('fare_ranges')
        .select('*')
        .eq('is_active', true)
        .order('start_hour');
      setFareRanges(data as FareRange[] || []);
    };
    void fetchFareRanges();
  }, []);

  const generateRecentActivity = useCallback((reservations: typeof recentActivity): RecentActivity[] => {
    return reservations.slice(0, 5).map((r: any) => {
      let type: RecentActivity['type'] = 'reservation';
      let title = 'Nueva reserva';
      let color = 'bg-green-500';
      let description = `${r.customer_name} - ${r.date} ${formatTimeSlotRange(r.start_hour)}`;

      if (r.block_reason) {
        type = 'block';
        title = 'Horario bloqueado';
        color = 'bg-red-500';
        description = `Motivo: ${r.block_reason}`;
      } else if (r.payment_status === PaymentStatus.VOUCHER_RECEIVED && r.status === ReservationStatus.CONFIRMED) {
        type = 'payment';
        title = 'Pago recibido';
        color = 'bg-blue-500';
        description = `${r.customer_name} - S/ ${r.price?.toFixed(2)}`;
      } else if (r.status === ReservationStatus.PENDING_CONFIRMATION) {
        type = 'status_change';
        title = 'Pendiente de confirmación';
        color = 'bg-yellow-500';
        description = `${r.customer_name} - Esperando aprobación`;
      }

      return {
        id: r.id,
        type,
        title,
        description,
        timestamp: r.created_at,
        color,
      };
    });
  }, []);

  const activity = useMemo(
    () => generateRecentActivity(recentActivity as any),
    [recentActivity, generateRecentActivity]
  );

  const refresh = useCallback(async () => {
    await Promise.all([refreshToday(), refreshAdmin()]);
  }, [refreshToday, refreshAdmin]);

  const StatCard: React.FC<{
    title: string;
    value: number | string;
    subtitle?: string;
    color: 'green' | 'blue' | 'yellow' | 'red' | 'purple';
    icon?: React.ReactNode;
    showIndicator?: boolean;
    indicatorCount?: number;
  }> = ({ title, value, subtitle, color, icon, showIndicator, indicatorCount }) => {
    const colorClasses = {
      green: 'bg-green-50 border-green-200 text-green-700',
      blue: 'bg-blue-50 border-blue-200 text-blue-700',
      yellow: 'bg-yellow-50 border-yellow-200 text-yellow-700',
      red: 'bg-red-50 border-red-200 text-red-700',
      purple: 'bg-purple-50 border-purple-200 text-purple-700',
    };

    const iconBgClasses = {
      green: 'bg-green-100',
      blue: 'bg-blue-100',
      yellow: 'bg-yellow-100',
      red: 'bg-red-100',
      purple: 'bg-purple-100',
    };

    return (
      <Card className={`border ${colorClasses[color]}`}>
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm font-medium opacity-75">{title}</p>
            <div className="flex items-center gap-2">
              <p className="text-3xl font-bold mt-1">{value}</p>
              {showIndicator && indicatorCount !== undefined && indicatorCount > 0 && (
                <PendingIndicator count={indicatorCount} animate />
              )}
            </div>
            {subtitle && <p className="text-xs mt-1 opacity-75">{subtitle}</p>}
          </div>
          {icon && (
            <div className={`p-2 rounded-lg ${iconBgClasses[color]}`}>
              {icon}
            </div>
          )}
        </div>
      </Card>
    );
  };

  const CourtOccupancyBar: React.FC<{ occupancy: typeof courtAvailability[0] }> = ({ occupancy }) => {
    const getStatusColor = (percentage: number) => {
      if (percentage >= 80) return 'bg-red-500';
      if (percentage >= 50) return 'bg-yellow-500';
      return 'bg-green-500';
    };

    const getStatusText = (percentage: number) => {
      if (percentage >= 80) return 'Muy ocupado';
      if (percentage >= 50) return 'Moderado';
      return 'Disponible';
    };

    return (
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <span className="font-medium text-gray-700">{occupancy.court.name}</span>
          <span className="text-sm text-gray-500">
            {occupancy.reservedSlots + occupancy.blockedSlots}/{occupancy.totalSlots} slots
          </span>
        </div>
        <div className="relative h-3 bg-gray-200 rounded-full overflow-hidden">
          <div
            className={`h-full ${getStatusColor(occupancy.occupancyPercentage)} transition-all duration-500`}
            style={{ width: `${occupancy.occupancyPercentage}%` }}
          />
        </div>
        <div className="flex justify-between items-center text-xs">
          <span className="text-green-600 font-medium">{occupancy.availableSlots} disponibles</span>
          <span className="text-gray-500">{getStatusText(occupancy.occupancyPercentage)}</span>
          <span className="text-red-600 font-medium">{occupancy.reservedSlots + occupancy.blockedSlots} ocupados</span>
        </div>
      </div>
    );
  };

  const QuickActionButton: React.FC<{
    label: string;
    onClick?: () => void;
    icon: React.ReactNode;
    color: 'primary' | 'secondary' | 'outline' | 'danger';
    badge?: number;
  }> = ({ label, onClick, icon, color, badge }) => (
    <Button
      variant={color}
      fullWidth
      onClick={onClick}
      className="h-auto py-4 flex-col gap-2 relative"
    >
      <div className="text-xl">{icon}</div>
      <span className="text-sm">{label}</span>
      {badge !== undefined && badge > 0 && (
        <span className="absolute top-2 right-2 bg-red-500 text-white text-xs w-5 h-5 rounded-full flex items-center justify-center">
          {badge > 9 ? '9+' : badge}
        </span>
      )}
    </Button>
  );

  const ActivityItem: React.FC<{ activity: RecentActivity }> = ({ activity }) => (
    <div className="flex gap-3 items-start">
      <div className={`w-2 h-2 rounded-full mt-2 flex-shrink-0 ${activity.color}`} />
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm text-gray-800 truncate">{activity.title}</p>
        <p className="text-xs text-gray-500 truncate">{activity.description}</p>
        <p className="text-xs text-gray-400 mt-1">
          {new Date(activity.timestamp).toLocaleString('es-PE')}
        </p>
      </div>
    </div>
  );

  // Loading skeleton for stats
  const StatsSkeleton: React.FC = () => (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {[1, 2, 3, 4].map((i) => (
        <Card key={i} className="border">
          <div className="flex items-start justify-between">
            <div>
              <Skeleton width={80} height={14} />
              <Skeleton width={48} height={32} className="mt-2" />
            </div>
            <Skeleton variant="circular" width={40} height={40} />
          </div>
        </Card>
      ))}
    </div>
  );

  if (loading && !hasLoaded) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton width={200} height={32} />
          <Skeleton width={150} height={16} className="mt-2" />
        </div>
        <StatsSkeleton />
        <Card>
          <Skeleton width={120} height={24} className="mb-4" />
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i}>
                <Skeleton width={80} height={16} className="mb-2" />
                <Skeleton width="100%" height={12} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-800">Panel de Administración</h1>
        <p className="text-gray-500 mt-1">Resumen de operaciones del día</p>
      </div>

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Reservas Hoy"
          value={stats.totalReservations}
          subtitle={`${courts.length} canchas activas`}
          color="green"
          icon={
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          }
        />
        <StatCard
          title="Por Confirmar"
          value={allPendingConfirmations}
          subtitle="esperando aprobación"
          color="yellow"
          showIndicator
          indicatorCount={allPendingConfirmations}
          icon={
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          }
        />
        <StatCard
          title="Pagos por Revisar"
          value={paymentsToReview}
          subtitle="comprobantes enviados"
          color="blue"
          showIndicator
          indicatorCount={paymentsToReview}
          icon={
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
          }
        />
        <StatCard
          title="Horarios Bloqueados"
          value={stats.blockedSlots}
          subtitle={`${stats.availableSlots} disponibles`}
          color="red"
          icon={
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
          }
        />
      </div>

      {/* Quick Actions */}
      <Card>
        <h2 className="text-lg font-semibold text-gray-800 mb-4">Acciones Rápidas</h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <QuickActionButton
            label="Nueva Reserva"
            onClick={() => setIsDirectReservationModalOpen(true)}
            color="primary"
            icon={
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
            }
          />
          <QuickActionButton
            label="Solicitudes Pendientes"
            onClick={goToPending}
            color="secondary"
            badge={allPendingConfirmations}
            icon={
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
              </svg>
            }
          />
          <QuickActionButton
            label="Bloquear Horario"
            onClick={openBlockSlot}
            color="danger"
            icon={
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
              </svg>
            }
          />
          <QuickActionButton
            label="Ver Calendario"
            onClick={goToCalendar}
            color="primary"
            icon={
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            }
          />
          <QuickActionButton
            label="Gestionar Pagos"
            onClick={goToPayments}
            color="secondary"
            badge={paymentsToReview}
            icon={
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
              </svg>
            }
          />
        </div>
      </Card>

      {/* Court Occupancy and Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Court Occupancy */}
        <Card>
          <h2 className="text-lg font-semibold text-gray-800 mb-4">Ocupación de Canchas</h2>
          <div className="space-y-4">
            {courtAvailability.length > 0 ? (
              courtAvailability.map((occupancy) => (
                <CourtOccupancyBar key={occupancy.court.id} occupancy={occupancy} />
              ))
            ) : (
              <p className="text-gray-500 text-center py-4">No hay datos de ocupación</p>
            )}
          </div>
        </Card>

        {/* Recent Activity */}
        <Card>
          <h2 className="text-lg font-semibold text-gray-800 mb-4">Actividad Reciente</h2>
          <div className="space-y-4">
            {activity.length > 0 ? (
              activity.map((item) => (
                <ActivityItem key={item.id} activity={item} />
              ))
            ) : (
              <p className="text-gray-500 text-center py-4">No hay actividad reciente</p>
            )}
          </div>
        </Card>
      </div>

      {/* Direct Reservation Modal */}
      <DirectReservationModal
        isOpen={isDirectReservationModalOpen}
        onClose={() => setIsDirectReservationModalOpen(false)}
        onSuccess={(reservationId) => {
          console.log('Reservation created:', reservationId);
          void refresh();
        }}
        courts={courts}
        fareRanges={fareRanges}
      />

      {/* Block Slot Modal */}
      <BlockSlotModal
        isOpen={isBlockModalOpen}
        onClose={() => setIsBlockModalOpen(false)}
        onSuccess={() => void refresh()}
        courts={courts}
      />
    </div>
  );
};

export default AdminDashboard;