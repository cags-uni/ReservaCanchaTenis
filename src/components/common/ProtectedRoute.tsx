import { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import useAuth from '@/context/AuthContext';
import { UserRole } from '@/types';
import { Spinner } from '@/components';

// ============================================
// ProtectedRoute Component Props
// ============================================

interface ProtectedRouteProps {
  children: ReactNode;
  requireAuth?: boolean;
  requiredRole?: UserRole;
  redirectTo?: string;
}

// ============================================
// Main ProtectedRoute Component
// ============================================

/**
 * ProtectedRoute - Route protection component with auth and role checking
 * 
 * Features:
 * - Redirects unauthenticated users to login
 * - Redirects non-admin users from admin routes
 * - Shows loading state while checking auth
 * - Supports custom redirect paths
 */
export function ProtectedRoute({
  children,
  requireAuth = true,
  requiredRole,
  redirectTo,
}: ProtectedRouteProps) {
  const { isAuthenticated, isAdmin, loading, user } = useAuth();
  const location = useLocation();

  // Show loading spinner while checking auth state
  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Spinner size="lg" label="Verificando sesión..." />
      </div>
    );
  }

  // Check if authentication is required
  if (requireAuth && !isAuthenticated) {
    // Redirect to login, preserving the intended destination
    return (
      <Navigate 
        to={redirectTo || '/login'} 
        state={{ from: location.pathname }}
        replace 
      />
    );
  }

  // Check if specific role is required
  if (requiredRole && user?.role !== requiredRole) {
    // User doesn't have required role - redirect based on their role
    if (user?.role === UserRole.ADMINISTRATOR) {
      // Admin trying to access client-only route - redirect to admin home
      return <Navigate to="/admin" replace />;
    }
    
    // Regular user trying to access admin route - redirect to home
    return <Navigate to="/" replace />;
  }

  // All checks passed - render children
  return <>{children}</>;
}

// ============================================
// Auth Guard - Show content only to authenticated users
// ============================================

interface AuthGuardProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export function AuthGuard({ children, fallback = null }: AuthGuardProps) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center p-4">
        <Spinner size="md" label="Verificando..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

// ============================================
// Admin Guard - Show content only to admins
// ============================================

interface AdminGuardProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export function AdminGuard({ children, fallback = null }: AdminGuardProps) {
  const { isAdmin, loading, isAuthenticated } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center p-4">
        <Spinner size="md" label="Verificando permisos..." />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate 
        to="/login" 
        state={{ from: window.location.pathname }}
        replace 
      />
    );
  }

  if (!isAdmin) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

// ============================================
// Guest Guard - Show content only to guests (not authenticated)
// ============================================

interface GuestGuardProps {
  children: ReactNode;
  fallback?: ReactNode;
}

export function GuestGuard({ children, fallback = null }: GuestGuardProps) {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center p-4">
        <Spinner size="md" label="Cargando..." />
      </div>
    );
  }

  if (isAuthenticated) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

// ============================================
// Role Guard - Show content based on user role
// ============================================

interface RoleGuardProps {
  children: ReactNode;
  allowedRoles: UserRole[];
  fallback?: ReactNode;
}

export function RoleGuard({ children, allowedRoles, fallback = null }: RoleGuardProps) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex items-center justify-center p-4">
        <Spinner size="md" label="Verificando permisos..." />
      </div>
    );
  }

  if (!user || !allowedRoles.includes(user.role)) {
    return <>{fallback}</>;
  }

  return <>{children}</>;
}

export default ProtectedRoute;