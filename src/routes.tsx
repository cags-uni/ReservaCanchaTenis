import { ReactNode, lazy, Suspense } from 'react';
import { Navigate, RouteObject } from 'react-router-dom';
import { UserRole } from './types';
import { AdminDashboard, PendingRequests, AdminCalendar, PaymentManagement, AuditLogViewer, UserManagement } from './components';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import LoadingPage from './components/common/LoadingPage';
import { CLUB_NAME } from './lib/club';

// ============================================
// Lazy Loaded Pages for Code Splitting
// ============================================

/**
 * Lazy-loaded page components to enable code splitting.
 * Each page will be loaded on demand, reducing initial bundle size.
 */
const CalendarPage = lazy(() => import('@/pages/CalendarPage'));
const ReservationPage = lazy(() => import('@/pages/ReservationPage'));
const MyReservationsPage = lazy(() => import('@/pages/MyReservationsPage'));
const AdminPage = lazy(() => import('@/pages/AdminPage'));
const SettingsPage = lazy(() => import('@/pages/SettingsPage'));
const LoginPage = lazy(() => import('@/pages/LoginPage'));
const RegisterPage = lazy(() => import('@/pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('@/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/pages/ResetPasswordPage'));

// ============================================
// Type Definitions
// ============================================

/**
 * Route wrapper that provides Suspense with LoadingPage fallback
 * for lazy-loaded components.
 */
const LazyRoute: React.FC<{ children: ReactNode }> = ({ children }) => (
  <Suspense fallback={<LoadingPage />}>
    {children}
  </Suspense>
);

// ============================================
// Type Definitions
// ============================================

/**
 * Route configuration with support for nested routes and route protection
 */
export interface AppRoute extends Omit<RouteObject, 'element' | 'children'> {
  /** The component to render */
  element: ReactNode;
  /** Optional children routes for nested routing */
  children?: AppRoute[];
  /** Whether this route requires authentication */
  requireAuth?: boolean;
  /** Required role for accessing this route (if any) */
  requiredRole?: UserRole;
  /** Custom redirect path when access is denied */
  redirectTo?: string;
  /** Route metadata for documentation/analytics */
  meta?: {
    title?: string;
    description?: string;
  };
}

// ============================================
// Route Params Types
// ============================================

/**
 * Common route parameter types for type safety
 */
export const RouteParams = {
  /** Reservation ID parameter (UUID) */
  RESERVATION_ID: ':reservationId',
  /** Date parameter (YYYY-MM-DD format) */
  DATE: ':date',
  /** Court ID parameter (1 or 2) */
  COURT_ID: ':courtId',
} as const;

// ============================================
// Route Configuration
// ============================================

/**
 * Complete route configuration for the application
 * 
 * Route Structure:
 * - Public routes: / (calendar), /login, /register
 * - Protected client routes: /reservation, /my-reservations, /settings
 * - Admin routes: /admin/* (with nested routes)
 */
export const routes: AppRoute[] = [
  // ========================================
  // Public Routes
  // ========================================
  
  {
    path: '/',
    element: (
      <LazyRoute>
        <CalendarPage />
      </LazyRoute>
    ),
    index: true,
    meta: {
      title: CLUB_NAME,
      description: 'Elige el d\u00eda y reserva tu cancha de tenis',
    },
  },
  
  {
    path: '/login',
    element: (
      <LazyRoute>
        <ProtectedRoute requireAuth={false} redirectTo="/">
          <LoginPage />
        </ProtectedRoute>
      </LazyRoute>
    ),
    meta: {
      title: 'Iniciar Sesión',
      description: 'Accede a tu cuenta para gestionar reservas',
    },
  },
  
  {
    path: '/register',
    element: (
      <LazyRoute>
        <ProtectedRoute requireAuth={false} redirectTo="/">
          <RegisterPage />
        </ProtectedRoute>
      </LazyRoute>
    ),
    meta: {
      title: 'Registrarse',
      description: 'Crea una cuenta nueva para reservas',
    },
  },

  {
    path: '/recuperar-contrasena',
    element: (
      <LazyRoute>
        <ProtectedRoute requireAuth={false} redirectTo="/">
          <ForgotPasswordPage />
        </ProtectedRoute>
      </LazyRoute>
    ),
    meta: {
      title: 'Recuperar contraseña',
      description: 'Recibe un enlace por correo para elegir una nueva contraseña',
    },
  },
  {
    // Reached from the email link, which signs the user in only to choose a new password
    path: '/restablecer-contrasena',
    element: (
      <LazyRoute>
        <ResetPasswordPage />
      </LazyRoute>
    ),
    meta: {
      title: 'Nueva contraseña',
      description: 'Elige una nueva contraseña',
    },
  },
  // ========================================
  // Protected Client Routes
  // ========================================

  {
    path: '/calendar',
    element: (
      <LazyRoute>
        <Navigate to="/" replace />
      </LazyRoute>
    ),
    meta: {
      title: 'Reservar Cancha',
      description: 'Selecciona fecha y horario para tu reserva',
    },
  },

  {
    path: '/reservation',
    element: (
      <LazyRoute>
        <ProtectedRoute>
          <ReservationPage />
        </ProtectedRoute>
      </LazyRoute>
    ),
    meta: {
      title: 'Completar Reserva',
      description: 'Ingresa tus datos para confirmar la reserva',
    },
  },

  {
    path: '/my-reservations',
    element: (
      <LazyRoute>
        <ProtectedRoute>
          <MyReservationsPage />
        </ProtectedRoute>
      </LazyRoute>
    ),
    meta: {
      title: 'Mis Reservas',
      description: 'Visualiza y gestiona tus reservas',
    },
  },

  {
    path: '/settings',
    element: (
      <LazyRoute>
        <ProtectedRoute>
          <SettingsPage />
        </ProtectedRoute>
      </LazyRoute>
    ),
    meta: {
      title: 'Configuración',
      description: 'Ajustes de tu cuenta',
    },
  },

  // ========================================
  // Admin Routes
  // ========================================

  {
    path: '/admin',
    element: (
      <LazyRoute>
        <ProtectedRoute requiredRole={UserRole.ADMINISTRATOR}>
          <AdminPage />
        </ProtectedRoute>
      </LazyRoute>
    ),
    children: [
      {
        index: true,
        element: <AdminDashboard />,
        meta: {
          title: 'Dashboard Admin',
          description: 'Panel de administración principal',
        },
      },
      {
        path: 'pending',
        element: <PendingRequests />,
        meta: {
          title: 'Solicitudes Pendientes',
          description: 'Gestionar solicitudes de reserva pendientes',
        },
      },
      {
        path: 'calendar',
        element: <AdminCalendar />,
        meta: {
          title: 'Calendario Admin',
          description: 'Vista consolidada de todas las reservas',
        },
      },
      {
        path: 'payments',
        element: <PaymentManagement />,
        meta: {
          title: 'Gestión de Pagos',
          description: 'Administrar pagos y comprobantes',
        },
      },
      {
        path: 'users',
        element: <UserManagement />,
        meta: {
          title: 'Usuarios',
          description: 'Administradores y clientes del sistema',
        },
      },
      {
        path: 'audit',
        element: <AuditLogViewer />,
        meta: {
          title: 'Audit Log',
          description: 'Historial de cambios y acciones',
        },
      },
      {
        path: 'settings',
        element: <SettingsPage />,
        meta: {
          title: 'Configuración Admin',
          description: 'Configuración del sistema',
        },
      },
    ],
    meta: {
      title: 'Panel de Administración',
      description: 'Área de administración del sistema',
    },
  },

  // ========================================
  // 404 - Not Found
  // ========================================

  {
    path: '*',
    element: (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-4xl font-bold text-gray-300 mb-4">404</h2>
          <p className="text-gray-600 mb-6">Página no encontrada</p>
          <a
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Volver al inicio
          </a>
        </div>
      </div>
    ),
    meta: {
      title: 'Página no encontrada',
      description: 'La página que buscas no existe',
    },
  },
];

// ============================================
// Route Helper Functions
// ============================================

/**
 * Generate a path with parameters
 * @param path Route pattern with :param placeholders
 * @param params Object with parameter values
 * @returns Interpolated path string
 */
export const generatePath = (path: string, params: Record<string, string | number>): string => {
  return Object.entries(params).reduce(
    (result, [key, value]) => result.replace(`:${key}`, String(value)),
    path
  );
};

/**
 * Get page title for a route (includes any dynamic params)
 * @param pathname Current pathname
 * @param params Extracted route params
 * @returns Formatted title
 */
export const getPageTitle = (
  pathname: string,
  params: Record<string, string> = {}
): string => {
  const findRoute = (routeList: AppRoute[]): AppRoute | undefined => {
    for (const route of routeList) {
      // Check if current route matches
      let isMatch = false;
      if (route.path === pathname) {
        isMatch = true;
      } else if (route.path?.includes(':')) {
        const pattern = route.path.replace(/:[^/]+/g, '([^/]+)');
        isMatch = new RegExp(`^${pattern}$`).test(pathname);
      }
      
      if (isMatch && route.meta?.title) {
        return route;
      }
      
      // Check children routes
      if (route.children) {
        const childMatch = findRoute(route.children);
        if (childMatch) return childMatch;
      }
    }
    return undefined;
  };

  const route = findRoute(routes);
  if (!route?.meta?.title) return CLUB_NAME;

  // Replace any dynamic params in title
  let title = route.meta.title;
  Object.entries(params).forEach(([key, value]) => {
    title = title.replace(`:${key}`, value);
  });

  return title;
};

/**
 * Check if a route path matches the current location
 * @param pathname Current pathname
 * @param routePath Route path to check
 * @returns True if paths match
 */
export const isRouteActive = (pathname: string, routePath: string): boolean => {
  // Exact match
  if (routePath === pathname) return true;
  
  // Parent route match (for nested routes)
  if (!routePath.endsWith('/*') && pathname.startsWith(routePath + '/')) {
    return true;
  }
  
  // Wildcard match
  if (routePath === '*') return true;
  
  // Dynamic segment match
  if (routePath.includes(':')) {
    const pattern = routePath.replace(/:[^/]+/g, '[^/]+');
    return new RegExp(`^${pattern}$`).test(pathname);
  }
  
  return false;
};

export default routes;