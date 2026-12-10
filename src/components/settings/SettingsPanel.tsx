import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { Court, SettingsKey } from '@/types';
import { CLUB_NAME } from '@/lib/club';
import FareRangesManager from './FareRangesManager';
import ContactConfig from './ContactConfig';
import Button from '../common/Button';
import Card from '../common/Card';
import Alert, { AlertType } from '../common/Alert';

type TabType = 'courts' | 'hours' | 'tariffs' | 'contact' | 'general';

interface SettingsState {
  // Court settings
  courts: Court[];
  // Business hours
  openingHour: number;
  closingHour: number;
  slotDuration: number;
  bufferTime: number;
  // General settings
  maxDaysAdvance: number;
  cancellationPolicy: string;
  defaultDeposit: number;
  theme: 'light' | 'dark';
  clubName: string;
}

interface SettingsPanelProps {
  onSettingsChange?: (settings: Partial<SettingsState>) => void;
}

const DEFAULT_SETTINGS: SettingsState = {
  courts: [],
  openingHour: 7,
  closingHour: 22,
  slotDuration: 60,
  bufferTime: 0,
  maxDaysAdvance: 30,
  cancellationPolicy: '',
  defaultDeposit: 0,
  theme: 'light',
  clubName: '',
};

const SettingsPanel: React.FC<SettingsPanelProps> = ({ onSettingsChange }) => {
  const [activeTab, setActiveTab] = useState<TabType>('courts');
  const [settings, setSettings] = useState<SettingsState>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [alert, setAlert] = useState<{ type: AlertType; message: string } | null>(null);

  // Editing states
  const [editingCourt, setEditingCourt] = useState<Court | null>(null);
  const [editCourtName, setEditCourtName] = useState('');

  // Fetch initial data
  useEffect(() => {
    void loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      // Fetch courts
      const { data: courtsData, error: courtsError } = await supabase
        .from('courts')
        .select('*')
        .order('name');

      if (courtsError) throw courtsError;

      // Fetch settings from settings table
      const { data: settingsData, error: settingsError } = await supabase
        .from('settings')
        .select('key, value');

      if (settingsError) throw settingsError;

      // Parse settings into state
      const settingsMap: Record<string, string> = {};
      (settingsData || []).forEach((s: { key: string; value: string | null }) => {
        if (s.value !== null) {
          settingsMap[s.key] = s.value;
        }
      });

      setSettings({
        courts: courtsData || [],
        openingHour: parseInt(settingsMap['opening_hour'] || '7', 10),
        closingHour: parseInt(settingsMap['closing_hour'] || '22', 10),
        slotDuration: parseInt(settingsMap['slot_duration'] || '60', 10),
        bufferTime: parseInt(settingsMap['buffer_time'] || '0', 10),
        maxDaysAdvance: parseInt(settingsMap['max_days_advance'] || '30', 10),
        cancellationPolicy: settingsMap['cancellation_policy'] || '',
        defaultDeposit: parseFloat(settingsMap['default_deposit'] || '0'),
        theme: (settingsMap['theme'] as 'light' | 'dark') || 'light',
        clubName: CLUB_NAME,
      });
    } catch (error) {
      console.error('Error loading settings:', error);
      setAlert({ type: 'error', message: 'Error al cargar la configuración' });
    } finally {
      setLoading(false);
    }
  };

  const saveSettings = async (keys: { key: SettingsKey; value: string }[]) => {
    setSaving(true);
    try {
      // Upsert settings
      const operations = keys.map(({ key, value }) => ({
        key,
        value,
        updated_at: new Date().toISOString(),
      }));

      const { error } = await supabase.from('settings').upsert(operations, {
        onConflict: 'key',
      });

      if (error) throw error;

      setAlert({ type: 'success', message: 'Configuración guardada correctamente' });
      onSettingsChange?.(settings);

      // Auto-hide alert after 3 seconds
      setTimeout(() => setAlert(null), 3000);
    } catch (error) {
      console.error('Error saving settings:', error);
      setAlert({ type: 'error', message: 'Error al guardar la configuración' });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCourt = async (court: Court) => {
    const newActive = !court.is_active;
    try {
      const { error } = await supabase
        .from('courts')
        .update({ is_active: newActive })
        .eq('id', court.id);

      if (error) throw error;

      setSettings((prev) => ({
        ...prev,
        courts: prev.courts.map((c) =>
          c.id === court.id ? { ...c, is_active: newActive } : c
        ),
      }));

      setAlert({ type: 'success', message: `Cancha ${newActive ? 'activada' : 'desactivada'} correctamente` });
      setTimeout(() => setAlert(null), 3000);
    } catch (error) {
      console.error('Error toggling court:', error);
      setAlert({ type: 'error', message: 'Error al cambiar estado de cancha' });
    }
  };

  const startEditCourt = (court: Court) => {
    setEditingCourt(court);
    setEditCourtName(court.name);
  };

  const saveCourtName = async () => {
    if (!editingCourt || !editCourtName.trim()) return;

    try {
      const { error } = await supabase
        .from('courts')
        .update({ name: editCourtName.trim() })
        .eq('id', editingCourt.id);

      if (error) throw error;

      setSettings((prev) => ({
        ...prev,
        courts: prev.courts.map((c) =>
          c.id === editingCourt.id ? { ...c, name: editCourtName.trim() } : c
        ),
      }));

      setEditingCourt(null);
      setEditCourtName('');
      setAlert({ type: 'success', message: 'Nombre de cancha actualizado' });
      setTimeout(() => setAlert(null), 3000);
    } catch (error) {
      console.error('Error updating court name:', error);
      setAlert({ type: 'error', message: 'Error al actualizar nombre' });
    }
  };

  const handleAddCourt = async () => {
    const newName = `Cancha ${settings.courts.length + 1}`;
    try {
      const { data, error } = await supabase
        .from('courts')
        .insert({ name: newName, is_active: true })
        .select()
        .single();

      if (error) throw error;

      setSettings((prev) => ({
        ...prev,
        courts: [...prev.courts, data],
      }));

      setAlert({ type: 'success', message: 'Cancha agregada correctamente' });
      setTimeout(() => setAlert(null), 3000);
    } catch (error) {
      console.error('Error adding court:', error);
      setAlert({ type: 'error', message: 'Error al agregar cancha' });
    }
  };

  const handleSaveBusinessHours = () => {
    void saveSettings([
      { key: 'opening_hour', value: settings.openingHour.toString() },
      { key: 'closing_hour', value: settings.closingHour.toString() },
      { key: 'slot_duration', value: settings.slotDuration.toString() },
      { key: 'buffer_time', value: settings.bufferTime.toString() },
    ]);
  };

  const handleSaveGeneralSettings = () => {
    void saveSettings([
      { key: 'max_days_advance', value: settings.maxDaysAdvance.toString() },
      { key: 'cancellation_policy', value: settings.cancellationPolicy },
      { key: 'default_deposit', value: settings.defaultDeposit.toString() },
      { key: 'theme', value: settings.theme },
    ]);
  };

  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    {
      id: 'courts',
      label: 'Canchas',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
        </svg>
      ),
    },
    {
      id: 'hours',
      label: 'Horarios',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      id: 'tariffs',
      label: 'Tarifas',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
    },
    {
      id: 'contact',
      label: 'Contacto',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
        </svg>
      ),
    },
    {
      id: 'general',
      label: 'General',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        </svg>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div role="status" aria-label="Cargando configuración" className="animate-spin rounded-full h-8 w-8 border-b-2 border-green-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Alert notifications */}
      {alert && (
        <Alert
          type={alert.type}
          dismissible
          onDismiss={() => setAlert(null)}
        >
          {alert.message}
        </Alert>
      )}

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8" aria-label="Tabs">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`
                flex items-center gap-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors
                ${activeTab === tab.id
                  ? 'border-green-500 text-green-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }
              `}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      <div className="mt-6">
        {/* Canchas Tab */}
        {activeTab === 'courts' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="text-lg font-medium">Gestión de Canchas</h3>
              <Button size="sm" onClick={handleAddCourt}>
                Agregar Cancha
              </Button>
            </div>

            <div className="space-y-3">
              {settings.courts.map((court) => (
                <Card key={court.id} className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`
                      w-10 h-10 rounded-full flex items-center justify-center
                      ${court.is_active ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400'}
                    `}>
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                      </svg>
                    </div>
                    <div>
                      {editingCourt?.id === court.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            className="input py-2 px-3 w-48"
                            value={editCourtName}
                            onChange={(e) => setEditCourtName(e.target.value)}
                            maxLength={50}
                          />
                          <Button size="sm" variant="primary" onClick={saveCourtName}>
                            Guardar
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingCourt(null)}>
                            Cancelar
                          </Button>
                        </div>
                      ) : (
                        <>
                          <p className="font-medium">{court.name}</p>
                          <p className="text-sm text-gray-500">
                            {court.is_active ? 'Activa' : 'Inactiva'}
                          </p>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => startEditCourt(court)}
                      className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
                      title="Editar nombre"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleToggleCourt(court)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                        court.is_active ? 'bg-green-600' : 'bg-gray-200'
                      }`}
                      title={court.is_active ? 'Desactivar' : 'Activar'}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                          court.is_active ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>
                </Card>
              ))}

              {settings.courts.length === 0 && (
                <div className="text-center py-8 text-gray-500">
                  No hay canchas configuradas
                </div>
              )}
            </div>
          </div>
        )}

        {/* Horarios Tab */}
        {activeTab === 'hours' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium mb-4">Configuración de Horarios</h3>
              <p className="text-sm text-gray-500 mb-6">
                Define los horarios de operación de las canchas
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Opening Hour */}
                <div>
                  <label htmlFor="opening-hour" className="label">Hora de Apertura</label>
                  <select
                    id="opening-hour"
                    className="input"
                    value={settings.openingHour}
                    onChange={(e) => setSettings({ ...settings, openingHour: parseInt(e.target.value, 10) })}
                  >
                    {Array.from({ length: 14 }, (_, i) => i + 6).map((hour) => (
                      <option key={hour} value={hour}>
                        {hour.toString().padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>

                {/* Closing Hour */}
                <div>
                  <label htmlFor="closing-hour" className="label">Hora de Cierre</label>
                  <select
                    id="closing-hour"
                    className="input"
                    value={settings.closingHour}
                    onChange={(e) => setSettings({ ...settings, closingHour: parseInt(e.target.value, 10) })}
                  >
                    {Array.from({ length: 15 }, (_, i) => i + 8).map((hour) => (
                      <option key={hour} value={hour}>
                        {hour.toString().padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </div>

                {/* Slot Duration */}
                <div>
                  <label htmlFor="slot-duration" className="label">Duración de Turno (minutos)</label>
                  <select
                    id="slot-duration"
                    className="input"
                    value={settings.slotDuration}
                    onChange={(e) => setSettings({ ...settings, slotDuration: parseInt(e.target.value, 10) })}
                  >
                    {[30, 45, 60, 90, 120].map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {minutes} minutos
                      </option>
                    ))}
                  </select>
                </div>

                {/* Buffer Time */}
                <div>
                  <label htmlFor="buffer-time" className="label">Tiempo de Buffer entre Turnos (minutos)</label>
                  <select
                    id="buffer-time"
                    className="input"
                    value={settings.bufferTime}
                    onChange={(e) => setSettings({ ...settings, bufferTime: parseInt(e.target.value, 10) })}
                  >
                    {[0, 5, 10, 15, 30].map((minutes) => (
                      <option key={minutes} value={minutes}>
                        {minutes} minutos
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={handleSaveBusinessHours}
                isLoading={saving}
              >
                Guardar Horarios
              </Button>
            </div>
          </div>
        )}

        {/* Tarifas Tab: the fare per hour range */}
        {activeTab === 'tariffs' && <FareRangesManager />}

        {/* Contacto Tab: payment accounts, club data, social networks and opening hours */}
        {activeTab === 'contact' && <ContactConfig />}

        {/* General Tab */}
        {activeTab === 'general' && (
          <div className="space-y-6">
            <div>
              <h3 className="text-lg font-medium mb-4">Configuración General</h3>
              <p className="text-sm text-gray-500 mb-6">
                Ajustes generales de la aplicación
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Club Name */}
                <div className="md:col-span-2">
                  <label htmlFor="club-name" className="label">Nombre del Club</label>
                  <input
                    id="club-name"
                    type="text"
                    className="input bg-gray-50 text-gray-600"
                    value={settings.clubName}
                    readOnly
                    aria-describedby="club-name-help"
                  />
                  <p id="club-name-help" className="mt-1 text-xs text-gray-500">
                    Solo informativo. El nombre se define al publicar la aplicaci&oacute;n (variable
                    VITE_CLUB_NAME) y es el que ven los clientes en la pantalla, en la app instalada y en los
                    mensajes de WhatsApp.
                  </p>
                </div>

                {/* Max Days Advance */}
                <div>
                  <label htmlFor="max-days-advance" className="label">Máximo Días de Anticipación</label>
                  <input
                    id="max-days-advance"
                    type="number"
                    className="input"
                    value={settings.maxDaysAdvance}
                    onChange={(e) => setSettings({ ...settings, maxDaysAdvance: parseInt(e.target.value, 10) })}
                    min={1}
                    max={365}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Días máximos para agendar una reserva
                  </p>
                </div>

                {/* Default Deposit */}
                <div>
                  <label htmlFor="default-deposit" className="label">Deposito por Defecto (S/)</label>
                  <input
                    id="default-deposit"
                    type="number"
                    className="input"
                    value={settings.defaultDeposit}
                    onChange={(e) => setSettings({ ...settings, defaultDeposit: parseFloat(e.target.value) })}
                    min={0}
                    step={0.01}
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Monto de seña requerido para confirmar
                  </p>
                </div>

                {/* Cancellation Policy */}
                <div className="md:col-span-2">
                  <label htmlFor="cancellation-policy" className="label">Política de Cancelación</label>
                  <textarea
                    id="cancellation-policy"
                    className="input min-h-[100px] resize-y"
                    value={settings.cancellationPolicy}
                    onChange={(e) => setSettings({ ...settings, cancellationPolicy: e.target.value })}
                    placeholder="Ej: Las cancelaciones deben realizarse con al menos 24 horas de anticipación..."
                    rows={4}
                  />
                </div>

                {/* Theme Toggle */}
                <div>
                  <label className="label">Tema de la Aplicación</label>
                  <div className="flex gap-4 mt-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="theme"
                        checked={settings.theme === 'light'}
                        onChange={() => setSettings({ ...settings, theme: 'light' })}
                        className="w-4 h-4 text-green-600 focus:ring-green-500"
                      />
                      <span>Claro</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="theme"
                        checked={settings.theme === 'dark'}
                        onChange={() => setSettings({ ...settings, theme: 'dark' })}
                        className="w-4 h-4 text-green-600 focus:ring-green-500"
                      />
                      <span>Oscuro</span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <Button
                onClick={handleSaveGeneralSettings}
                isLoading={saving}
              >
                Guardar Configuración
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default SettingsPanel;