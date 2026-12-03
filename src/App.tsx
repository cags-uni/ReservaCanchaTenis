import { Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import { SettingsProvider } from '@/context/SettingsContext';
import { OfflineProvider } from '@/context/OfflineContext';
import { ToastProvider } from '@/hooks/useToast';
import { ToastContainer } from '@/hooks/useToast';
import { OfflineIndicator } from '@/components/common/OfflineIndicator';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { routes, AppRoute } from './routes';

// ============================================
// Route Renderer
// ============================================

/**
 * Recursively render route configuration to React Router Routes component
 */
const renderRoutes = (routeList: AppRoute[]): React.ReactNode => {
  return routeList.map((route, index) => {
    const key = route.path || `index-${index}`;
    
    if (route.children) {
      return (
        <Route key={key} path={route.path} element={route.element}>
          {renderRoutes(route.children)}
        </Route>
      );
    }
    
    return (
      <Route
        key={key}
        path={route.path}
        index={route.index}
        element={route.element}
      />
    );
  });
};

// ============================================
// Main App Component
// ============================================

// ============================================
// Main App Component
// ============================================

function App() {
  return (
    <ErrorBoundary boundaryName="app-root">
      <AuthProvider>
        <SettingsProvider>
          <OfflineProvider>
            <ToastProvider>
              <ToastContainer />
              <OfflineIndicator />
              
              <div className="min-h-screen bg-gray-50">
                {/* Header - Only show on non-admin routes */}
                <header className="bg-green-600 text-white py-4 px-4 shadow-md">
                  <div className="max-w-[1200px] mx-auto">
                    <h1 className="text-xl font-bold">Club Leoncio Prado Tenis</h1>
                    <p className="text-green-100 text-sm">Sistema de Reservas</p>
                  </div>
                </header>
                
                <main>
                  <Routes>
                    {renderRoutes(routes)}
                  </Routes>
                </main>
              </div>
              
            </ToastProvider>
          </OfflineProvider>
        </SettingsProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;