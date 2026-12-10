import {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
  useCallback,
} from 'react';
import type { FareRange } from '@/types';
import { CLUB_NAME } from '@/lib/club';
import {
  getSettings,
  updateSettings,
  getFareRanges,
  updateFareRanges,
  DEFAULT_SETTINGS,
  type AppSettings,
} from '@/api/settings';

// Re-export AppSettings type for convenience
export type { AppSettings };

// ============================================
// Settings Context Types
// ============================================

interface SettingsContextType {
  // Settings state
  settings: AppSettings;
  loading: boolean;
  error: string | null;

  // Settings actions
  refreshSettings: () => Promise<void>;
  updateSettings: (updates: Partial<AppSettings>) => Promise<{ success: boolean; error?: string }>;

  // Fare ranges actions
  fareRanges: FareRange[];
  refreshFareRanges: () => Promise<void>;
  updateFareRanges: (ranges: FareRange[]) => Promise<{ success: boolean; error?: string }>;

  // Settings change callbacks
  onSettingsChange: (callback: (settings: AppSettings) => void) => () => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

// ============================================
// Settings Provider Component
// ============================================

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [fareRanges, setFareRanges] = useState<FareRange[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Callbacks for settings change notifications
  const [changeCallbacks, setChangeCallbacks] = useState<Set<(settings: AppSettings) => void>>(new Set());

  // Fetch all settings on mount
  const fetchSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [settingsData, rangesData] = await Promise.all([getSettings(), getFareRanges()]);

      setSettings(settingsData);
      setFareRanges(rangesData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar configuración');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  // Notify callbacks when settings change
  const notifyChange = useCallback((newSettings: AppSettings) => {
    changeCallbacks.forEach((callback) => {
      try {
        callback(newSettings);
      } catch (err) {
        console.error('Error in settings change callback:', err);
      }
    });
  }, [changeCallbacks]);

  // Update settings
  const handleUpdateSettings = useCallback(
    async (updates: Partial<AppSettings>): Promise<{ success: boolean; error?: string }> => {
      try {
        const result = await updateSettings(updates);

        if (result.success) {
          // Update local state
          setSettings((prev) => {
            const newSettings = { ...prev, ...updates };
            notifyChange(newSettings);
            return newSettings;
          });
        }

        return result;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Error desconocido';
        return { success: false, error: errorMessage };
      }
    },
    [notifyChange]
  );

  // Refresh fare ranges
  const refreshFareRanges = useCallback(async () => {
    try {
      const ranges = await getFareRanges();
      setFareRanges(ranges);
    } catch (err) {
      console.error('Error refreshing fare ranges:', err);
    }
  }, []);

  // Update fare ranges
  const handleUpdateFareRanges = useCallback(
    async (ranges: FareRange[]): Promise<{ success: boolean; error?: string }> => {
      try {
        const result = await updateFareRanges(ranges);

        if (result.success) {
          // Refresh fare ranges
          await refreshFareRanges();

          // Update settings with new fare ranges
          setSettings((prev) => {
            const newSettings = { ...prev, fare_ranges: ranges };
            notifyChange(newSettings);
            return newSettings;
          });
        }

        return result;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : 'Error desconocido';
        return { success: false, error: errorMessage };
      }
    },
    [notifyChange, refreshFareRanges]
  );

  // Register settings change callback
  const onSettingsChange = useCallback((callback: (settings: AppSettings) => void) => {
    setChangeCallbacks((prev) => {
      const newSet = new Set(prev);
      newSet.add(callback);
      return newSet;
    });

    // Return unsubscribe function
    return () => {
      setChangeCallbacks((prev) => {
        const newSet = new Set(prev);
        newSet.delete(callback);
        return newSet;
      });
    };
  }, []);

  // Value object for context
  const value: SettingsContextType = {
    settings,
    loading,
    error,
    refreshSettings: fetchSettings,
    updateSettings: handleUpdateSettings,
    fareRanges,
    refreshFareRanges,
    updateFareRanges: handleUpdateFareRanges,
    onSettingsChange,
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

/**
 * Get business hours settings
 */
export function useBusinessHours() {
  const { settings } = useSettings();
  return {
    openingHour: settings.opening_hour,
    closingHour: settings.closing_hour,
    slotDuration: settings.slot_duration,
    bufferTime: settings.buffer_time,
  };
}

/**
 * Get contact settings
 */
export function useContactSettings() {
  const { settings } = useSettings();
  return {
    clubName: CLUB_NAME,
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

/**
 * Get social settings
 */
export function useSocialSettings() {
  const { settings } = useSettings();
  return {
    facebookUrl: settings.facebook_url,
    instagramUrl: settings.instagram_url,
    whatsappNumber: settings.whatsapp_number,
  };
}

/**
 * Get payment settings
 */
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

/**
 * Get court settings
 */
export function useCourtSettings() {
  const { settings } = useSettings();
  return {
    courts: settings.courts,
  };
}

/**
 * Get policy settings
 */
export function usePolicySettings() {
  const { settings } = useSettings();
  return {
    cancellationPolicy: settings.cancellation_policy,
    maxBookingDays: settings.max_booking_days,
    depositAmount: settings.deposit_amount,
  };
}