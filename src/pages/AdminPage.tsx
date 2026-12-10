import React, { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  AdminDashboard,
  PendingRequests,
  AdminCalendar,
  PaymentManagement,
  AuditLogViewer,
  Button,
  PendingIndicator,
} from '@/components';
import { usePendingCount, usePendingPaymentsCount } from '@/hooks';
import { CLUB_NAME } from '@/lib/club';
import Avatar from '@/components/common/Avatar';
import ClubLogo from '@/components/common/ClubLogo';
import ChangePasswordModal from '@/components/common/ChangePasswordModal';
import EditProfileModal from '@/components/common/EditProfileModal';
import useAuth from '@/context/AuthContext';

// Navigation item type
interface NavItem {
  key: 'dashboard' | 'requests' | 'calendar' | 'payments' | 'users' | 'audit' | 'settings';
  label: string;
  icon: React.ReactNode;
  path?: string;
}

// SVG Icons as components for better quality
const Icons = {
  dashboard: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
    </svg>
  ),
  requests: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
    </svg>
  ),
  calendar: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
    </svg>
  ),
  payments: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
    </svg>
  ),
  audit: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  ),
  settings: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
  ),
  menu: (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  ),
  close: (
    <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  ),
  logout: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
    </svg>
  ),
  key: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
    </svg>
  ),
  user: (
    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
    </svg>
  ),
  chevronDown: (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
    </svg>
  ),
};

const AdminPage: React.FC = () => {
  const { isAdmin, signOut, user, session, loading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  // Real-time pending count from Supabase
  // Requests waiting for confirmation, and comprobantes waiting for review (in Pagos)
  const pendingCount = usePendingCount();
  const paymentsCount = usePendingPaymentsCount();

  // Navigation items with paths for React Router
  const navItems: NavItem[] = [
    { key: 'dashboard', label: 'Dashboard', icon: Icons.dashboard, path: '/admin' },
    { key: 'requests', label: 'Solicitudes Pendientes', icon: Icons.requests, path: '/admin/pending' },
    { key: 'calendar', label: 'Calendario', icon: Icons.calendar, path: '/admin/calendar' },
    { key: 'payments', label: 'Pagos', icon: Icons.payments, path: '/admin/payments' },
    { key: 'users', label: 'Usuarios', icon: Icons.user, path: '/admin/users' },
  { key: 'audit', label: 'Audit Log', icon: Icons.audit, path: '/admin/audit' },
    { key: 'settings', label: 'Configuración', icon: Icons.settings, path: '/admin/settings' },
  ];

  // Get current active tab from location
  const getCurrentTab = (): NavItem['key'] => {
    const path = location.pathname;
    const matchedItem = navItems.find((item) => item.path === path);
    return matchedItem?.key ?? 'dashboard';
  };

  const currentTab = getCurrentTab();

  // Close sidebar on mobile when clicking a nav item
  const handleNavClick = () => {
    if (window.innerWidth < 1024) {
      setSidebarOpen(false);
    }
  };

  // Handle navigation
  const handleNavigate = (path: string) => {
    navigate(path);
    handleNavClick();
  };

  // Admin access check
  if (!loading && !isAdmin) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-xl shadow-lg p-8 max-w-md w-full text-center">
          <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg
              className="w-8 h-8 text-red-600"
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
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Acceso Denegado</h1>
          <p className="text-gray-600 mb-6">
            No tienes permisos para acceder a esta sección. Esta área está reservada
            para administradores.
          </p>
          <Button variant="primary" onClick={() => (window.location.href = '/')}>
            Volver al Inicio
          </Button>
        </div>
      </div>
    );
  }

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-12 h-12 border-4 border-green-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Cargando...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed top-0 left-0 z-50 h-full w-64 bg-green-800 text-white
          transform transition-transform duration-300 ease-in-out
          lg:translate-x-0
          ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}
        `}
      >
        {/* Sidebar header */}
        <div className="flex items-center justify-between p-4 border-b border-green-700">
          <div className="flex items-center gap-3">
            <ClubLogo className="h-11 w-11" />
            <div>
              <h1 className="font-bold text-lg leading-tight">Admin Panel</h1>
              <p className="text-green-300 text-xs">{CLUB_NAME}</p>
            </div>
          </div>
          <button
            className="lg:hidden p-2 hover:bg-green-700 rounded-lg transition-colors"
            onClick={() => setSidebarOpen(false)}
          >
            {Icons.close}
          </button>
        </div>

        {/* Navigation */}
        <nav className="p-4 space-y-1">
          {navItems.map((item) => {
            const isActive = currentTab === item.key;
            const badgeCount =
              item.key === 'requests' ? pendingCount : item.key === 'payments' ? paymentsCount : 0;

            return (
              <button
                key={item.key}
                onClick={() => item.path && handleNavigate(item.path)}
                className={`
                  w-full flex items-center gap-3 px-4 py-3 rounded-lg
                  transition-all duration-200
                  ${
                    isActive
                      ? 'bg-green-700 text-white shadow-sm'
                      : 'text-green-100 hover:bg-green-700/50 hover:text-white'
                  }
                `}
              >
                <span className={isActive ? 'text-green-200' : 'text-green-300'}>
                  {item.icon}
                </span>
                <span className="flex-1 text-left font-medium">{item.label}</span>
                {badgeCount > 0 && (
                  <PendingIndicator
                    count={badgeCount}
                    animate
                    label={
                      item.key === 'payments'
                        ? `${badgeCount} comprobantes por revisar`
                        : `${badgeCount} solicitudes pendientes`
                    }
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Sidebar footer - User info */}
        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-green-700">
          <div className="flex items-center gap-3">
            <Avatar
              name={user?.full_name}
              src={user?.avatar_url}
              className="w-10 h-10 bg-green-600 text-sm font-bold text-white"
            />
            <div className="flex-1 min-w-0">
              <p className="font-medium text-sm truncate">
                {user?.full_name || 'Administrador'}
              </p>
              <p className="text-green-300 text-xs truncate">
                {(session?.user as { email?: string })?.email || 'admin@club.com'}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="lg:ml-64 min-h-screen flex flex-col">
        {/* Header */}
        <header className="bg-white shadow-sm sticky top-0 z-30">
          <div className="flex items-center justify-between px-4 py-3">
            {/* Mobile menu button */}
            <button
              className="lg:hidden p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
              onClick={() => setSidebarOpen(true)}
            >
              {Icons.menu}
            </button>

            {/* Page title - shows on desktop */}
            <div className="hidden lg:block">
              <h1 className="text-xl font-semibold text-gray-900">
                {navItems.find((item) => item.key === currentTab)?.label}
              </h1>
            </div>

            {/* Right side actions */}
            <div className="flex items-center gap-3 ml-auto">
              {/* Quick stats badge - shows pending count */}
              <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-green-50 text-green-700 rounded-full text-sm">
                <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                <span className="font-medium flex items-center gap-1">
                  {pendingCount}
                  <span className="text-xs font-normal opacity-75">
                    {pendingCount === 1 ? 'solicitud' : 'solicitudes'}
                  </span>
                  {paymentsCount > 0 && (
                    <span className="text-xs font-normal opacity-75">
                      &middot; {paymentsCount} {paymentsCount === 1 ? 'pago' : 'pagos'} por revisar
                    </span>
                  )}
                </span>
              </div>

              {/* Divider */}
              <div className="hidden sm:block w-px h-8 bg-gray-200" />

              {/* User info (desktop) */}
              <div className="hidden lg:flex items-center gap-2">
                <Avatar
                  name={user?.full_name}
                  src={user?.avatar_url}
                  className="w-8 h-8 bg-gray-200 text-xs font-bold text-gray-600"
                />
                <span className="text-sm font-medium text-gray-700 max-w-[150px] truncate">
                  {user?.full_name || 'Admin'}
                </span>
              </div>

              {/* Edit profile */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setProfileOpen(true)}
                aria-label="Editar perfil"
                className="text-gray-600 hover:text-green-700 hover:bg-green-50"
              >
                <span className="flex items-center gap-2">
                  {Icons.user}
                  <span className="hidden md:inline">Editar perfil</span>
                </span>
              </Button>
              {/* Change password */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setPasswordOpen(true)}
                aria-label="Cambiar contraseña"
                className="text-gray-600 hover:text-green-700 hover:bg-green-50"
              >
                <span className="flex items-center gap-2">
                  {Icons.key}
                  <span className="hidden md:inline">Cambiar contraseña</span>
                </span>
              </Button>

              {/* Logout button */}
              <Button
                variant="ghost"
                size="sm"
                onClick={signOut}
                className="text-gray-600 hover:text-red-600 hover:bg-red-50"
              >
                <span className="flex items-center gap-2">
                  {Icons.logout}
                  <span className="hidden sm:inline">Cerrar Sesión</span>
                </span>
              </Button>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="flex-1 p-4 md:p-6">
          <div className="max-w-7xl mx-auto">
            <Outlet />
          </div>
        </main>

        {/* Footer */}
        <footer className="bg-white border-t border-gray-200 py-3 px-4">
          <div className="max-w-7xl mx-auto text-center text-sm text-gray-500">
            {CLUB_NAME} - Sistema de Reservas v1.0
          </div>
        </footer>
      </div>

      <ChangePasswordModal isOpen={passwordOpen} onClose={() => setPasswordOpen(false)} />
      {profileOpen && <EditProfileModal onClose={() => setProfileOpen(false)} />}
    </div>
  );
};

export default AdminPage;