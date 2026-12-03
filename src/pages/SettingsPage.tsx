import React from 'react';
import { SettingsPanel } from '@/components';
import { useAuth } from '@/hooks';

const SettingsPage: React.FC = () => {
  const { isAdmin } = useAuth();

  if (!isAdmin) {
    return (
      <div className="container-responsive py-8 text-center">
        <h1 className="text-2xl font-bold text-red-600 mb-4">Acceso Denegado</h1>
        <p className="text-gray-600">Solo los administradores pueden acceder a configuración.</p>
      </div>
    );
  }

  return (
    <div className="container-responsive py-4">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Configuración</h1>
      <SettingsPanel />
    </div>
  );
};

export default SettingsPage;