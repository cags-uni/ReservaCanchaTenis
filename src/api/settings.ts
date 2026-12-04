import { supabase } from '@/lib/supabase';
import { DEFAULT_CLUB_NAME } from '@/lib/club';
import type { FareRange } from '@/types';
import { handleDatabaseError, handleCourtError } from '@/utils/databaseErrors';

// ============================================
// App Settings Interface
// ============================================

export interface AppSettings {
  // Court settings
  courts: Array<{ id: number; name: string; active: boolean }>;

  // Business hours
  opening_hour: number;
  closing_hour: number;
  slot_duration: number; // in minutes
  buffer_time: number; // in minutes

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

// ============================================
// Database Row Types
// ============================================

interface SettingsRow {
  id: number;
  key: string;
  value: string | null;
  created_at: string;
  updated_at: string;
}

// ============================================
// Default Settings
// ============================================

export const DEFAULT_SETTINGS: AppSettings = {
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

// ============================================
// Settings Key Mapping
// ============================================

const SETTINGS_KEY_MAP: Record<keyof Omit<AppSettings, 'courts' | 'fare_ranges'>, string> = {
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

// ============================================
// Helper Functions
// ============================================

/**
 * Parse string value to appropriate type
 */
function parseSettingValue(key: string, value: string | null): unknown {
  if (value === null || value === undefined) return null;

  // Numeric fields
  if (
    ['opening_hour', 'closing_hour', 'slot_duration', 'buffer_time', 'max_booking_days', 'deposit_amount'].includes(
      key
    )
  ) {
    const parsed = Number(value);
    return isNaN(parsed) ? value : parsed;
  }

  return value;
}

// ============================================
// Public API Functions
// ============================================

/**
 * Get all application settings from Supabase
 * Falls back to default settings if database is empty
 */
export async function getSettings(): Promise<AppSettings> {
  try {
    // Fetch settings from database
    const { data: settingsData, error: settingsError } = await supabase
      .from('settings')
      .select('*')
      .order('key');

    if (settingsError) {
      const handledError = handleDatabaseError(settingsError);
      console.error('[Settings] Fetch settings error:', handledError.logMessage);
      return DEFAULT_SETTINGS;
    }

    // Fetch courts from database
    const { data: courtsData, error: courtsError } = await supabase.from('courts').select('*').order('id');

    if (courtsError) {
      const handledError = handleCourtError(courtsError);
      console.error('[Settings] Fetch courts error:', handledError.logMessage);
    }

    // Fetch fare ranges
    const { data: fareRangesData, error: fareRangesError } = await supabase
      .from('fare_ranges')
      .select('*')
      .eq('is_active', true)
      .order('start_hour');

    if (fareRangesError) {
      const handledError = handleDatabaseError(fareRangesError);
      console.error('[Settings] Fetch fare ranges error:', handledError.logMessage);
    }

    // Build settings object
    const settings: Partial<AppSettings> = { ...DEFAULT_SETTINGS };

    // Parse database settings
    (settingsData as SettingsRow[] | null)?.forEach((row) => {
      const key = row.key as keyof typeof SETTINGS_KEY_MAP;
      if (key in SETTINGS_KEY_MAP) {
        (settings as Record<string, unknown>)[key] = parseSettingValue(row.key, row.value);
      }
    });

    // Use database courts if available, otherwise use defaults
    if (courtsData && courtsData.length > 0) {
      settings.courts = courtsData.map((court) => ({
        id: court.id,
        name: court.name,
        active: court.is_active,
      }));
    }

    // Use database fare ranges if available
    if (fareRangesData) {
      settings.fare_ranges = fareRangesData as FareRange[];
    }

    return settings as AppSettings;
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Settings] Exception fetching settings:', handledError.logMessage);
    return DEFAULT_SETTINGS;
  }
}

/**
 * Update specific settings in Supabase
 * @param settings - Partial settings to update
 */
export async function updateSettings(settings: Partial<AppSettings>): Promise<{ success: boolean; error?: string }> {
  try {
    const updates: Array<{ key: string; value: string }> = [];

    // Prepare settings for database
    Object.entries(settings).forEach(([key, value]) => {
      if (key === 'courts' || key === 'fare_ranges') return;

      const dbKey = SETTINGS_KEY_MAP[key as keyof typeof SETTINGS_KEY_MAP];
      if (dbKey) {
        updates.push({ key: dbKey, value: String(value ?? '') });
      }
    });

    // Upsert each setting
    for (const update of updates) {
      const { error } = await supabase
        .from('settings')
        .upsert({ key: update.key, value: update.value }, { onConflict: 'key' });

      if (error) {
        const handledError = handleDatabaseError(error);
        console.error(`[Settings] Update setting ${update.key} error:`, handledError.logMessage);
        return { success: false, error: `Error al actualizar ${update.key}` };
      }
    }

    return { success: true };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Settings] Exception updating settings:', handledError.logMessage);
    return { success: false, error: handledError.userMessage };
  }
}

/**
 * Get all fare ranges from Supabase
 */
export async function getFareRanges(): Promise<FareRange[]> {
  try {
    const { data, error } = await supabase
      .from('fare_ranges')
      .select('*')
      .order('start_hour', { ascending: true });

    if (error) {
      console.error('Error fetching fare ranges:', error);
      return [];
    }

    return (data as FareRange[]) ?? [];
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Settings] Exception fetching fare ranges:', handledError.logMessage);
    return [];
  }
}

/**
 * Update fare ranges (replace all)
 * @param ranges - Array of fare ranges to set
 */
export async function updateFareRanges(
  ranges: FareRange[]
): Promise<{ success: boolean; error?: string }> {
  try {
    // First, deactivate all existing ranges
    const { error: deactivateError } = await supabase
      .from('fare_ranges')
      .update({ is_active: false })
      .neq('id', 0); // Update all rows

    if (deactivateError) {
      const handledError = handleDatabaseError(deactivateError);
      console.error('[Settings] Deactivate fare ranges error:', handledError.logMessage);
      return { success: false, error: handledError.userMessage };
    }

    // Insert new ranges (only active ones)
    const activeRanges = ranges.filter((r) => r.is_active);
    if (activeRanges.length > 0) {
      const { error: insertError } = await supabase.from('fare_ranges').insert(
        activeRanges.map((range) => ({
          start_hour: range.start_hour,
          end_hour: range.end_hour,
          price: range.price,
          is_active: true,
        }))
      );

      if (insertError) {
        const handledError = handleDatabaseError(insertError);
        console.error('[Settings] Insert fare ranges error:', handledError.logMessage);
        return { success: false, error: handledError.userMessage };
      }
    }

    return { success: true };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Settings] Exception updating fare ranges:', handledError.logMessage);
    return { success: false, error: handledError.userMessage };
  }
}

/**
 * Add a single fare range
 */
export async function addFareRange(
  range: Omit<FareRange, 'id' | 'created_at'>
): Promise<{ success: boolean; error?: string; id?: number }> {
  try {
    const { data, error } = await supabase
      .from('fare_ranges')
      .insert({
        start_hour: range.start_hour,
        end_hour: range.end_hour,
        price: range.price,
        is_active: range.is_active,
      })
      .select()
      .single();

    if (error) {
      const handledError = handleDatabaseError(error);
      console.error('[Settings] Add fare range error:', handledError.logMessage);
      return { success: false, error: handledError.userMessage };
    }

    return { success: true, id: data.id };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Settings] Exception adding fare range:', handledError.logMessage);
    return { success: false, error: handledError.userMessage };
  }
}

/**
 * Update a single fare range
 */
export async function updateFareRange(
  id: number,
  updates: Partial<Omit<FareRange, 'id' | 'created_at'>>
): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase
      .from('fare_ranges')
      .update({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (error) {
      const handledError = handleDatabaseError(error);
      console.error('[Settings] Update fare range error:', handledError.logMessage);
      return { success: false, error: handledError.userMessage };
    }

    return { success: true };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Settings] Exception updating fare range:', handledError.logMessage);
    return { success: false, error: handledError.userMessage };
  }
}

/**
 * Delete a fare range
 */
export async function deleteFareRange(id: number): Promise<{ success: boolean; error?: string }> {
  try {
    const { error } = await supabase.from('fare_ranges').delete().eq('id', id);

    if (error) {
      const handledError = handleDatabaseError(error);
      console.error('[Settings] Delete fare range error:', handledError.logMessage);
      return { success: false, error: handledError.userMessage };
    }

    return { success: true };
  } catch (error) {
    const handledError = handleDatabaseError(error);
    console.error('[Settings] Exception deleting fare range:', handledError.logMessage);
    return { success: false, error: handledError.userMessage };
  }
}

/**
 * Get courts from database
 */
export async function getCourts(): Promise<Array<{ id: number; name: string; active: boolean }>> {
  try {
    const { data, error } = await supabase.from('courts').select('*').order('id');

    if (error) {
      const handledError = handleCourtError(error);
      console.error('[Settings] Fetch courts error:', handledError.logMessage);
      return DEFAULT_SETTINGS.courts;
    }

    if (!data || data.length === 0) {
      return DEFAULT_SETTINGS.courts;
    }

    return data.map((court) => ({
      id: court.id,
      name: court.name,
      active: court.is_active,
    }));
  } catch (error) {
    const handledError = handleCourtError(error);
    console.error('[Settings] Exception fetching courts:', handledError.logMessage);
    return DEFAULT_SETTINGS.courts;
  }
}

/**
 * Update courts
 */
export async function updateCourts(
  courts: Array<{ id: number; name: string; active: boolean }>
): Promise<{ success: boolean; error?: string }> {
  try {
    for (const court of courts) {
      const { error } = await supabase
        .from('courts')
        .upsert(
          { id: court.id, name: court.name, is_active: court.active },
          { onConflict: 'id' }
        );

      if (error) {
        const handledError = handleCourtError(error);
        console.error(`[Settings] Update court ${court.id} error:`, handledError.logMessage);
        return { success: false, error: handledError.userMessage };
      }
    }

    return { success: true };
  } catch (error) {
    const handledError = handleCourtError(error);
    console.error('[Settings] Exception updating courts:', handledError.logMessage);
    return { success: false, error: handledError.userMessage };
  }
}