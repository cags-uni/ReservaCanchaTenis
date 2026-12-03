import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTodaysReservations } from '@/hooks';
import Card from '@/components/common/Card';
import Button from '@/components/common/Button';
import { Skeleton, Alert } from '@/components';

const HomePage: React.FC = () => {
  const {
    stats,
    courtAvailability,
    loading,
    error,
    refresh,
  } = useTodaysReservations();

  const formatDate = (): string => {
    const date = new Date();
    const options: Intl.DateTimeFormatOptions = {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    };
    return date.toLocaleDateString('es-ES', options);
  };

  const formatShortDate = (): string => {
    const date = new Date();
    const options: Intl.DateTimeFormatOptions = {
      day: 'numeric',
      month: 'short',
    };
    return date.toLocaleDateString('es-ES', options);
  };

  return (
    <div className="container-responsive py-4 sm:py-6">
      {/* Hero Section with Welcome */}
      <div className="text-center mb-6 sm:mb-8">
        <div className="inline-block bg-green-100 text-green-800 text-xs font-semibold px-3 py-1 rounded-full mb-3">
          Hoy {formatShortDate()}
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">
          Cancha Tenis
        </h1>
        <p className="text-gray-600 text-sm sm:text-base">
          Sistema de Reservas
        </p>
      </div>

      {/* Today's Availability Summary */}
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">
          Disponibilidad de Hoy
        </h2>

        {loading ? (
          <div className="grid grid-cols-3 gap-3 mb-4">
            {[1, 2, 3].map((i) => (
              <Card key={i} className="text-center py-4">
                <Skeleton variant="rectangular" width={48} height={32} className="mx-auto mb-2" />
                <Skeleton width={60} height={12} className="mx-auto" />
              </Card>
            ))}
          </div>
        ) : error ? (
          <Card className="text-center py-6">
            <Alert type="error" title="Error al cargar">
              {error}
            </Alert>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => void refresh()}
            >
              Reintentar
            </Button>
          </Card>
        ) : (
          <div className="grid grid-cols-3 gap-3 mb-4">
            <Card className="text-center py-4">
              <div className="text-2xl sm:text-3xl font-bold text-green-600">
                {stats.availableSlots}
              </div>
              <div className="text-xs text-gray-600 mt-1">Disponibles</div>
            </Card>
            <Card className="text-center py-4">
              <div className="text-2xl sm:text-3xl font-bold text-amber-600">
                {stats.reservedSlots}
              </div>
              <div className="text-xs text-gray-600 mt-1">Reservadas</div>
            </Card>
            <Card className="text-center py-4">
              <div className="text-2xl sm:text-3xl font-bold text-gray-400">
                {stats.blockedSlots}
              </div>
              <div className="text-xs text-gray-600 mt-1">Bloqueadas</div>
            </Card>
          </div>
        )}
      </div>

      {/* Court Status */}
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">
          Estado de las Canchas
        </h2>

        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[1, 2].map((i) => (
              <Card key={i} padding="sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Skeleton variant="circular" width={40} height={40} />
                    <div>
                      <Skeleton width={80} height={16} className="mb-1" />
                      <Skeleton width={60} height={12} />
                    </div>
                  </div>
                  <Skeleton variant="circular" width={10} height={10} />
                </div>
              </Card>
            ))}
          </div>
        ) : courtAvailability.length > 0 ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {courtAvailability.map((status) => (
              <Card key={status.court.id} padding="sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                      <svg
                        className="w-5 h-5 text-green-600"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6"
                        />
                      </svg>
                    </div>
                    <div>
                      <div className="font-medium text-gray-900">
                        {status.court.name}
                      </div>
                      <div className="text-xs text-gray-500">
                        {status.availableSlots} de {status.totalSlots} horarios libres
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        status.availableSlots > 0 ? 'bg-green-500' : 'bg-gray-300'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="text-xs text-gray-600">
                      {status.availableSlots > 0 ? 'Activa' : 'Completa'}
                    </span>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="text-center py-4">
            <p className="text-gray-500 text-sm">No hay canchas disponibles</p>
          </Card>
        )}
      </div>

      {/* Quick Actions */}
      <div className="mb-6">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">
          Acciones Rápidas
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Link to="/calendar">
            <Card
              clickable
              className="h-full py-5 sm:py-6"
            >
              <div className="flex flex-col items-center text-center">
                <div className="w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center mb-3">
                  <svg
                    className="w-6 h-6 text-green-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"
                    />
                  </svg>
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">
                  Reservar ahora
                </h3>
                <p className="text-xs text-gray-500">
                  Ver disponibilidad y agendar
                </p>
              </div>
            </Card>
          </Link>

          <Link to="/my-reservations">
            <Card
              clickable
              className="h-full py-5 sm:py-6"
            >
              <div className="flex flex-col items-center text-center">
                <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center mb-3">
                  <svg
                    className="w-6 h-6 text-blue-600"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2"
                    />
                  </svg>
                </div>
                <h3 className="font-semibold text-gray-900 mb-1">
                  Mis Reservas
                </h3>
                <p className="text-xs text-gray-500">
                  Ver tus reservas actuales
                </p>
              </div>
            </Card>
          </Link>
        </div>
      </div>

      {/* Business Hours */}
      <div className="text-center text-sm text-gray-500 py-4 border-t border-gray-100">
        <div className="flex items-center justify-center gap-1.5 mb-1">
          <svg
            className="w-4 h-4 text-gray-400"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <span>Horario de atención: 07:00 - 22:00</span>
        </div>
        <p className="text-xs">{formatDate()}</p>
      </div>
    </div>
  );
};

export default HomePage;