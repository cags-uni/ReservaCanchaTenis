import { useContext, createContext, useEffect, useState, ReactNode, useCallback } from 'react';
import type { FareRange } from '@/types';
import { supabase } from '@/lib/supabase';
import { DEFAULT_CLUB_NAME } from '@/lib/club';

// ============================================
// App Settings Interface
// ============================================

export interface AppSettings {
  // Court settings
  courts: Array<{ id: number; name: string; active: boolean }>;

  // Business hours
  opening_hour: number;
  closing_hour: number;
  slot_duration: number;
  buffer_time: number;

  // Fare ranges
  fare_ranges: FareRange[];

  // Contact info
  club_name: string;
  address: string;
  phone: string;
  email: string;
  yape_number: string;
  plin_number: string;
  bank_account: string;
  bank_cci: string;
  bank_name: string;

  // Payment QR codes
  yape_qr_url: string | null;

  // Social
  facebook_url: string;
  instagram_url: string;
  whatsapp_number: string;

  // Policies
  cancellation_policy: string;
  max_booking_days: number;
  deposit_amount: number;
}

interface SettingsContextType {
  settings: AppSettings;
  loading: boolean;
  error: string | null;
  refreshSettings: () => Promise<void>;
  updateSettings: (updates: Partial<AppSettings>) => Promise<{ success: boolean; error?: string }>;
  fareRanges: FareRange[];
  refreshFareRanges: () => Promise<void>;
}

const DEFAULT_SETTINGS: AppSettings = {
  courts: [
    { id: 1, name: 'Cancha 1', active: true },
    { id: 2, name: 'Cancha 2', active: true },
  ],
  opening_hour: 7,
  closing_hour: 22,
  slot_duration: 60,
  buffer_time: 0,
  fare_ranges: [],
  club_name: DEFAULT_CLUB_NAME,
  address: '',
  phone: '',
  email: '',
  yape_number: '',
  plin_number: '',
  bank_account: '',
  bank_cci: '',
  bank_name: '',
  yape_qr_url: null,
  facebook_url: '',
  instagram_url: '',
  whatsapp_number: '',
  cancellation_policy: '',
  max_booking_days: 7,
  deposit_amount: 0,
};

const SETTINGS_KEY_MAP: Record<string, string> = {
  opening_hour: 'opening_hour',
  closing_hour: 'closing_hour',
  slot_duration: 'slot_duration',
  buffer_time: 'buffer_time',
  club_name: 'club_name',
  address: 'address',
  phone: 'phone',
  email: 'email',
  yape_number: 'yape_number',
  plin_number: 'plin_number',
  bank_account: 'bank_account',
  bank_cci: 'bank_cci',
  bank_name: 'bank_name',
  yape_qr_url: 'yape_qr_url',
  facebook_url: 'facebook_url',
  instagram_url: 'instagram_url',
  whatsapp_number: 'whatsapp_number',
  cancellation_policy: 'cancellation_policy',
  max_booking_days: 'max_booking_days',
  deposit_amount: 'deposit_amount',
};

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

function parseSettingValue(key: string, value: string | null): unknown {
  if (value === null || value === undefined) return null;

  const numericKeys = ['opening_hour', 'closing_hour', 'slot_duration', 'buffer_time', 'max_booking_days', 'deposit_amount'];
  if (numericKeys.includes(key)) {
    const parsed = Number(value);
    return isNaN(parsed) ? value : parsed;
  }

  return value;
}

// ============================================
// Settings Provider Component
// ============================================

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [fareRanges, setFareRanges] = useState<FareRange[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Fetch settings from database
      const { data: settingsData, error: settingsError } = await supabase
        .from('settings')
        .select('*')
        .order('key');

      if (settingsError) throw settingsError;

      // Fetch courts from database
      const { data: courtsData, error: courtsError } = await supabase.from('courts').select('*').order('id');

      if (courtsError) throw courtsError;

      // Fetch fare ranges
      const { data: fareRangesData, error: fareRangesError } = await supabase
        .from('fare_ranges')
        .select('*')
        .eq('is_active', true)
        .order('start_hour');

      if (fareRangesError) throw fareRangesError;

      // Build settings object
      const newSettings: Partial<AppSettings> = { ...DEFAULT_SETTINGS };

      // Parse database settings
      (settingsData as Array<{ key: string; value: string | null }> | null)?.forEach((row) => {
        const key = row.key as keyof typeof SETTINGS_KEY_MAP;
        if (key in SETTINGS_KEY_MAP) {
          (newSettings as Record<string, unknown>)[key] = parseSettingValue(row.key, row.value);
        }
      });

      // Use database courts if available
      if (courtsData && courtsData.length > 0) {
        newSettings.courts = courtsData.map((court: { id: number; name: string; is_active: boolean }) => ({
          id: court.id,
          name: court.name,
          active: court.is_active,
        }));
      }

      // Use database fare ranges if available
      if (fareRangesData) {
        newSettings.fare_ranges = fareRangesData as FareRange[];
        setFareRanges(fareRangesData as FareRange[]);
      }

      setSettings(newSettings as AppSettings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar configuración');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  const handleUpdateSettings = useCallback(
    async (updates: Partial<AppSettings>): Promise<{ success: boolean; error?: string }> => {
      try {
        const updatesArr: Array<{ key: string; value: string }> = [];

        Object.entries(updates).forEach(([key, value]) => {
          if (key === 'courts' || key === 'fare_ranges') return;

          const dbKey = SETTINGS_KEY_MAP[key];
          if (dbKey) {
            updatesArr.push({ key: dbKey, value: String(value ?? '') });
          }
        });

        for (const update of updatesArr) {
          const { error } = await supabase
            .from('settings')
            .upsert({ key: update.key, value: update.value }, { onConflict: 'key' });

          if (error) {
            return { success: false, error: `Failed to update ${update.key}` };
          }
        }

        setSettings((prev) => ({ ...prev, ...updates }));
        return { success: true };
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Unknown error';
        return { success: false, error: errorMessage };
      }
    },
    []
  );

  const refreshFareRanges = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('fare_ranges')
        .select('*')
        .order('start_hour', { ascending: true });

      if (error) throw error;
      setFareRanges(data as FareRange[] || []);
    } catch (err) {
      console.error('Error refreshing fare ranges:', err);
    }
  }, []);

  const value: SettingsContextType = {
    settings,
    loading,
    error,
    refreshSettings: fetchSettings,
    updateSettings: handleUpdateSettings,
    fareRanges,
    refreshFareRanges,
  };

  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
}

// ============================================
// useSettings Hook
// ============================================

export default function useSettings(): SettingsContextType {
  const context = useContext(SettingsContext);
  if (context === undefined) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}

// ============================================
// Specialized Hooks (for convenience)
// ============================================

export function useBusinessHours() {
  const { settings } = useSettings();
  return {
    openingHour: settings.opening_hour,
    closingHour: settings.closing_hour,
    slotDuration: settings.slot_duration,
    bufferTime: settings.buffer_time,
  };
}

export function useContactSettings() {
  const { settings } = useSettings();
  return {
    clubName: settings.club_name,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    yapeNumber: settings.yape_number,
    plinNumber: settings.plin_number,
    bankAccount: settings.bank_account,
    bankCci: settings.bank_cci,
    bankName: settings.bank_name,
    yapeQrUrl: settings.yape_qr_url,
  };
}

export function useSocialSettings() {
  const { settings } = useSettings();
  return {
    facebookUrl: settings.facebook_url,
    instagramUrl: settings.instagram_url,
    whatsappNumber: settings.whatsapp_number,
  };
}

export function usePaymentSettings() {
  const { settings } = useSettings();
  return {
    yapeNumber: settings.yape_number,
    plinNumber: settings.plin_number,
    bankAccount: settings.bank_account,
    bankCci: settings.bank_cci,
    bankName: settings.bank_name,
    yapeQrUrl: settings.yape_qr_url,
    depositAmount: settings.deposit_amount,
  };
}

export function useCourtSettings() {
  const { settings } = useSettings();
  return {
    courts: settings.courts,
  };
}

export function usePolicySettings() {
  const { settings } = useSettings();
  return {
    cancellationPolicy: settings.cancellation_policy,
    maxBookingDays: settings.max_booking_days,
    depositAmount: settings.deposit_amount,
  };
}