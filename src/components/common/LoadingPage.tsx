import React from 'react';

// ============================================
// Loading Page Component
// ============================================

/**
 * LoadingPage displays a loading indicator while lazy-loaded
 * components are being imported. Used as a Suspense fallback.
 */
const LoadingPage: React.FC = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        {/* Spinner */}
        <div className="relative w-16 h-16 mx-auto mb-6">
          <div className="absolute w-full h-full border-4 border-gray-200 rounded-full"></div>
          <div className="absolute w-full h-full border-4 border-green-600 rounded-full animate-spin border-t-transparent"></div>
        </div>

        {/* Loading Text */}
        <h2 className="text-xl font-semibold text-gray-700 mb-2">
          Cargando...
        </h2>

        <p className="text-gray-500 text-sm">
          Estamos preparando tu contenido
        </p>

        {/* Progress Bar (optional visual feedback) */}
        <div className="mt-6 w-48 h-1 bg-gray-200 rounded-full overflow-hidden mx-auto">
          <div className="h-full bg-green-600 rounded-full animate-pulse w-1/2"></div>
        </div>
      </div>
    </div>
  );
};

export default LoadingPage;