import React, { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import Button from '../common/Button';
import Card from '../common/Card';
import Alert, { AlertType } from '../common/Alert';
import { generateDirectWhatsAppLink } from '@/lib/whatsappUtils';
import { CLUB_NAME } from '@/lib/club';
import { publicObjectPath } from '@/lib/storage';

/** Bucket and folder of the Yape QR, and what the bucket accepts (migration 11). */
const QR_BUCKET = 'public';
const QR_FOLDER = 'payment-qrcodes/';
const QR_MAX_BYTES = 2 * 1024 * 1024;
const QR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

interface ContactSettings {
  // Business information
  club_name: string;
  club_address: string;
  club_phone: string;
  club_email: string;
  // Payment accounts
  yape_number: string;
  yape_qr_url: string;
  plin_number: string;
  bank_name: string;
  bank_account_number: string;
  bank_cci: string;
  // Social media
  facebook_url: string;
  instagram_url: string;
  whatsapp_number: string;
  // Operating hours
  operating_hours_weekday: string;
  operating_hours_saturday: string;
  operating_hours_sunday: string;
}

interface ContactConfigProps {
  onPreviewUpdate?: (settings: ContactSettings) => void;
}

const defaultSettings: ContactSettings = {
  // Informative only: the name comes from the environment (VITE_CLUB_NAME), not from the database
  club_name: CLUB_NAME,
  club_address: '',
  club_phone: '',
  club_email: '',
  yape_number: '',
  yape_qr_url: '',
  plin_number: '',
  bank_name: '',
  bank_account_number: '',
  bank_cci: '',
  facebook_url: '',
  instagram_url: '',
  whatsapp_number: '',
  operating_hours_weekday: '07:00 - 22:00',
  operating_hours_saturday: '08:00 - 20:00',
  operating_hours_sunday: '08:00 - 18:00',
};

const ContactConfig: React.FC<ContactConfigProps> = ({ onPreviewUpdate }) => {
  const [settings, setSettings] = useState<ContactSettings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [alert, setAlert] = useState<{ type: AlertType; message: string } | null>(null);
  const [activeSection, setActiveSection] = useState<string>('business');
  const [previewMode, setPreviewMode] = useState(false);
  // The QR that is saved, and the ones uploaded since: when another one is saved, the old files go
  const savedQrUrl = useRef('');
  const uploadedQrUrls = useRef<string[]>([]);

  // club_name is not saved: it comes from the environment
  const settingsKeys = (Object.keys(defaultSettings) as (keyof ContactSettings)[]).filter(
    (key) => key !== 'club_name'
  );

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.from('settings').select('key, value');
      if (error) throw error;

      const loadedSettings = { ...defaultSettings };
      (data as { key: string; value: string | null }[] | null)?.forEach((item) => {
        if (item.key in loadedSettings && item.key !== 'club_name') {
          loadedSettings[item.key as keyof ContactSettings] = item.value ?? '';
        }
      });

      setSettings(loadedSettings);
      savedQrUrl.current = loadedSettings.yape_qr_url;
      uploadedQrUrls.current = [];
      onPreviewUpdate?.(loadedSettings);
    } catch (err) {
      console.error('Error loading settings:', err);
      setAlert({ type: 'error', message: 'Error al cargar la configuración' });
    } finally {
      setLoading(false);
    }
  }, [onPreviewUpdate]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleChange = (field: keyof ContactSettings, value: string) => {
    setSettings((prev) => ({ ...prev, [field]: value }));
    if (previewMode) {
      onPreviewUpdate?.({ ...settings, [field]: value });
    }
  };

  /**
   * Once a QR is saved, the files it replaced are no longer needed: the one that was saved before
   * and the ones uploaded in between. Only files this screen put in its own folder are touched,
   * never an address typed by hand. A failure here does not matter to the administrator.
   */
  const removeReplacedQrFiles = async (finalUrl: string) => {
    const paths = new Set<string>();
    for (const url of [savedQrUrl.current, ...uploadedQrUrls.current]) {
      if (!url || url === finalUrl) continue;
      const path = publicObjectPath(url, QR_BUCKET);
      if (path && path.startsWith(QR_FOLDER)) paths.add(path);
    }
    savedQrUrl.current = finalUrl;
    uploadedQrUrls.current = [];
    if (paths.size === 0) return;
    try {
      const { error } = await supabase.storage.from(QR_BUCKET).remove([...paths]);
      if (error) console.warn('Could not remove the old QR files:', error);
    } catch (err) {
      console.warn('Could not remove the old QR files:', err);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setAlert(null);
    try {
      const operations = settingsKeys.map((key) => ({
        key,
        value: settings[key] || null,
      }));

      const { error } = await supabase.from('settings').upsert(operations, { onConflict: 'key' });
      if (error) throw error;
      await removeReplacedQrFiles(settings.yape_qr_url);
      setAlert({ type: 'success', message: 'Configuración guardada correctamente' });
    } catch (err) {
      console.error('Error saving settings:', err);
      setAlert({ type: 'error', message: 'Error al guardar la configuración' });
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (file: File, field: 'yape_qr_url') => {
    if (!QR_TYPES.includes(file.type)) {
      setAlert({ type: 'error', message: 'La imagen debe ser JPG, PNG o WEBP.' });
      return;
    }
    if (file.size > QR_MAX_BYTES) {
      setAlert({ type: 'error', message: 'La imagen pesa más de 2 MB. Elige una más liviana.' });
      return;
    }
    setUploading(field);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `${field}_${Date.now()}.${fileExt}`;
      const filePath = `${QR_FOLDER}${fileName}`;

      const { error: uploadError } = await supabase.storage
        .from('public')
        .upload(filePath, file, { upsert: true });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage.from('public').getPublicUrl(filePath);
      uploadedQrUrls.current.push(data.publicUrl);
      handleChange(field, data.publicUrl);
      setAlert({ type: 'success', message: 'Imagen subida correctamente' });
    } catch (err) {
      console.error('Error uploading file:', err);
      setAlert({ type: 'error', message: 'Error al subir la imagen' });
    } finally {
      setUploading(null);
    }
  };

  const sections = [
    { id: 'business', label: 'Información del Club', icon: '🏢' },
    { id: 'payment', label: 'Cuentas de Pago', icon: '💳' },
    { id: 'social', label: 'Redes Sociales', icon: '📱' },
    { id: 'hours', label: 'Horario de Atención', icon: '🕐' },
  ];

  const renderBusinessSection = () => (
    <div className="grid gap-4">
      <div>
        <label htmlFor="contact-club-name" className="label">Nombre del Club</label>
        <input id="contact-club-name"
          type="text"
          className="input bg-gray-50 text-gray-600"
          value={settings.club_name}
          readOnly
          aria-describedby="contact-club-name-help"
        />
        <p id="contact-club-name-help" className="mt-1 text-xs text-gray-500">
          Solo informativo. Se define al publicar la aplicaci&oacute;n (variable VITE_CLUB_NAME).
        </p>
      </div>
      <div>
        <label htmlFor="contact-club-address" className="label">Dirección</label>
        <input id="contact-club-address"
          type="text"
          className="input"
          value={settings.club_address}
          onChange={(e) => handleChange('club_address', e.target.value)}
          placeholder="Av. Ejemplo 123, Lima"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="contact-club-phone" className="label">Teléfono</label>
          <input id="contact-club-phone"
            type="tel"
            className="input"
            value={settings.club_phone}
            onChange={(e) => handleChange('club_phone', e.target.value)}
            placeholder="+51 999 999 999"
          />
        </div>
        <div>
          <label htmlFor="contact-club-email" className="label">Correo Electrónico</label>
          <input id="contact-club-email"
            type="email"
            className="input"
            value={settings.club_email}
            onChange={(e) => handleChange('club_email', e.target.value)}
            placeholder="info@clubtenis.com"
          />
        </div>
      </div>
    </div>
  );

  const renderPaymentSection = () => (
    <div className="space-y-6">
      {/* Yape */}
      <div className="p-4 bg-gray-50 rounded-lg">
        <h4 className="font-medium mb-3 flex items-center gap-2">
          <span>💰</span> Yape
        </h4>
        <div className="grid gap-3">
          <div>
            <label htmlFor="contact-yape-number" className="label">Número de Yape</label>
            <input id="contact-yape-number"
              type="text"
              className="input"
              value={settings.yape_number}
              onChange={(e) => handleChange('yape_number', e.target.value)}
              placeholder="999 999 999"
            />
          </div>
          <div>
            <span className="label">Código QR</span>
            <div className="flex items-start gap-4">
              {settings.yape_qr_url ? (
                <div className="relative">
                  <img
                    src={settings.yape_qr_url}
                    alt="QR Yape"
                    className="w-32 h-32 object-cover rounded-lg border"
                  />
                  <button
                    type="button"
                    aria-label="Quitar QR"
                    className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full w-6 h-6 flex items-center justify-center text-sm"
                    onClick={() => handleChange('yape_qr_url', '')}
                  >
                    ×
                  </button>
                </div>
              ) : null}
              <div className="flex-1">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  id="yape-qr-upload"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleFileUpload(file, 'yape_qr_url');
                  }}
                  disabled={uploading !== null}
                />
                <label
                  htmlFor="yape-qr-upload"
                  className={`btn btn-outline btn-sm inline-flex items-center gap-2 ${
                    uploading === 'yape_qr_url' ? 'opacity-50' : ''
                  }`}
                >
                  {uploading === 'yape_qr_url' ? 'Subiendo...' : 'Subir QR'}
                </label>
                <p className="text-sm text-gray-500 mt-1">
                  Formatos: JPG, PNG o WEBP. Tamaño máximo: 2 MB. Se publica al guardar los cambios.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Plin */}
      <div className="p-4 bg-gray-50 rounded-lg">
        <h4 className="font-medium mb-3 flex items-center gap-2">
          <span>📲</span> Plin
        </h4>
        <div>
          <label htmlFor="contact-plin-number" className="label">Número de Plin</label>
          <input id="contact-plin-number"
            type="text"
            className="input"
            value={settings.plin_number}
            onChange={(e) => handleChange('plin_number', e.target.value)}
            placeholder="999 999 999"
          />
        </div>
      </div>

      {/* Bank Transfer */}
      <div className="p-4 bg-gray-50 rounded-lg">
        <h4 className="font-medium mb-3 flex items-center gap-2">
          <span>🏦</span> Transferencia Bancaria
        </h4>
        <div className="grid gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="contact-bank-name" className="label">Banco</label>
              <input id="contact-bank-name"
                type="text"
                className="input"
                value={settings.bank_name}
                onChange={(e) => handleChange('bank_name', e.target.value)}
                placeholder="Banco de la Nación"
              />
            </div>
            <div>
              <label htmlFor="contact-bank-account" className="label">Número de Cuenta</label>
              <input id="contact-bank-account"
                type="text"
                className="input"
                value={settings.bank_account_number}
                onChange={(e) => handleChange('bank_account_number', e.target.value)}
                placeholder="123-4567890-1"
              />
            </div>
          </div>
          <div>
            <label htmlFor="contact-bank-cci" className="label">CCI (Código de Cuenta Interbancaria)</label>
            <input id="contact-bank-cci"
              type="text"
              className="input"
              value={settings.bank_cci}
              onChange={(e) => handleChange('bank_cci', e.target.value)}
              placeholder="002-123-001234567890-12"
            />
          </div>
        </div>
      </div>
    </div>
  );

  const renderSocialSection = () => (
    <div className="grid gap-4">
      <div>
        <label htmlFor="contact-whatsapp" className="label">WhatsApp</label>
        <div className="flex items-center gap-2">
          <span className="text-gray-500 text-lg">💬</span>
          <input id="contact-whatsapp"
            type="text"
            className="input"
            value={settings.whatsapp_number}
            onChange={(e) => handleChange('whatsapp_number', e.target.value)}
            placeholder="+51 999 999 999"
          />
        </div>
        <p className="text-xs text-gray-500 mt-1">
          Formato internacional con código de país
        </p>
      </div>
      <div>
        <label htmlFor="contact-facebook" className="label">Facebook</label>
        <div className="flex items-center gap-2">
          <span className="text-gray-500 text-lg">📘</span>
          <input id="contact-facebook"
            type="url"
            className="input"
            value={settings.facebook_url}
            onChange={(e) => handleChange('facebook_url', e.target.value)}
            placeholder="https://facebook.com/tuclub"
          />
        </div>
      </div>
      <div>
        <label htmlFor="contact-instagram" className="label">Instagram</label>
        <div className="flex items-center gap-2">
          <span className="text-gray-500 text-lg">📷</span>
          <input id="contact-instagram"
            type="url"
            className="input"
            value={settings.instagram_url}
            onChange={(e) => handleChange('instagram_url', e.target.value)}
            placeholder="https://instagram.com/tuclub"
          />
        </div>
      </div>
    </div>
  );

  const renderHoursSection = () => (
    <div className="grid gap-4">
      <div>
        <label htmlFor="contact-hours-weekday" className="label">Lunes a Viernes</label>
        <input id="contact-hours-weekday"
          type="text"
          className="input"
          value={settings.operating_hours_weekday}
          onChange={(e) => handleChange('operating_hours_weekday', e.target.value)}
          placeholder="07:00 - 22:00"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="contact-hours-saturday" className="label">Sábado</label>
          <input id="contact-hours-saturday"
            type="text"
            className="input"
            value={settings.operating_hours_saturday}
            onChange={(e) => handleChange('operating_hours_saturday', e.target.value)}
            placeholder="08:00 - 20:00"
          />
        </div>
        <div>
          <label htmlFor="contact-hours-sunday" className="label">Domingo</label>
          <input id="contact-hours-sunday"
            type="text"
            className="input"
            value={settings.operating_hours_sunday}
            onChange={(e) => handleChange('operating_hours_sunday', e.target.value)}
            placeholder="08:00 - 18:00"
          />
        </div>
      </div>
    </div>
  );

  const renderPreview = () => (
    <div className="bg-white rounded-lg p-6 border">
      <h4 className="font-medium mb-4 text-gray-600">Vista Previa en Página Principal</h4>
      <div className="space-y-4">
        {settings.club_name && (
          <div className="text-center border-b pb-4">
            <h3 className="text-xl font-bold text-green-700">{settings.club_name}</h3>
          </div>
        )}
        <div className="grid grid-cols-2 gap-4 text-sm">
          {settings.club_address && (
            <div>
              <span className="font-medium text-gray-600">📍 Dirección:</span>
              <p>{settings.club_address}</p>
            </div>
          )}
          {settings.club_phone && (
            <div>
              <span className="font-medium text-gray-600">📞 Teléfono:</span>
              <p>{settings.club_phone}</p>
            </div>
          )}
          {settings.club_email && (
            <div>
              <span className="font-medium text-gray-600">✉️ Email:</span>
              <p>{settings.club_email}</p>
            </div>
          )}
        </div>
        <div className="border-t pt-4">
          <h5 className="font-medium mb-2">Horario de Atención</h5>
          <div className="text-sm space-y-1">
            <p>Lunes - Viernes: {settings.operating_hours_weekday}</p>
            <p>Sábado: {settings.operating_hours_saturday}</p>
            <p>Domingo: {settings.operating_hours_sunday}</p>
          </div>
        </div>
        <div className="border-t pt-4">
          <h5 className="font-medium mb-2">Pago con Yape</h5>
          {settings.yape_number ? (
            <p className="text-sm">Yape: {settings.yape_number}</p>
          ) : null}
          {settings.yape_qr_url && (
            <img
              src={settings.yape_qr_url}
              alt="QR Yape"
              className="w-24 h-24 mt-2 rounded-lg border"
            />
          )}
        </div>
        {settings.whatsapp_number && (
          <div className="border-t pt-4">
            <a
              href={generateDirectWhatsAppLink(settings.whatsapp_number)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 text-green-600 hover:text-green-700"
            >
              <span>💬</span> Contactar por WhatsApp
            </a>
          </div>
        )}
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div role="status" aria-label="Cargando configuración" className="animate-spin h-8 w-8 border-4 border-green-600 border-t-transparent rounded-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {alert && (
        <Alert
          type={alert.type}
          dismissible
          onDismiss={() => setAlert(null)}
        >
          {alert.message}
        </Alert>
      )}

      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold">Configuración de Contacto</h3>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            className="toggle toggle-primary"
            checked={previewMode}
            onChange={(e) => setPreviewMode(e.target.checked)}
          />
          <span className="text-sm text-gray-600">Vista previa</span>
        </label>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Form Section */}
        <div className="flex-1 space-y-4">
          {/* Section Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-gray-200 pb-2">
            {sections.map((section) => (
              <button
                key={section.id}
                type="button"
                className={`px-3 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1 ${
                  activeSection === section.id
                    ? 'bg-green-100 text-green-700'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
                onClick={() => setActiveSection(section.id)}
              >
                <span>{section.icon}</span>
                <span className="hidden sm:inline">{section.label}</span>
              </button>
            ))}
          </div>

          {/* Section Content */}
          <div className="card bg-white">
            {activeSection === 'business' && renderBusinessSection()}
            {activeSection === 'payment' && renderPaymentSection()}
            {activeSection === 'social' && renderSocialSection()}
            {activeSection === 'hours' && renderHoursSection()}
          </div>

          {/* Save Button */}
          <div className="flex justify-end">
            <Button onClick={handleSave} isLoading={saving}>
              Guardar Cambios
            </Button>
          </div>
        </div>

        {/* Preview Section */}
        {previewMode && (
          <div className="lg:w-80 shrink-0">
            {renderPreview()}
          </div>
        )}
      </div>
    </div>
  );
};

export default ContactConfig;