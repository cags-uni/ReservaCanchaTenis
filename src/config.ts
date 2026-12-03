/**
 * Environment Configuration
 * Centralized access to all environment variables
 * Uses import.meta.env for Vite environment variables
 */

// Type definitions for environment variables
interface EnvConfig {
  supabase: {
    url: string | undefined;
    anonKey: string | undefined;
  };
  app: {
    clubName: string;
    openingHour: number;
    closingHour: number;
  };
  analytics: {
    gaId: string | undefined;
    isEnabled: boolean;
  };
  features: {
    enableMockData: boolean;
    isDevelopment: boolean;
    isProduction: boolean;
  };
}

export const config: EnvConfig = {
  supabase: {
    url: import.meta.env.VITE_SUPABASE_URL,
    anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
  },
  app: {
    clubName: import.meta.env.VITE_CLUB_NAME || 'Club Leoncio Prado Tenis',
    openingHour: Number(import.meta.env.VITE_OPENING_HOUR) || 7,
    closingHour: Number(import.meta.env.VITE_CLOSING_HOUR) || 22,
  },
  analytics: {
    gaId: import.meta.env.VITE_GA_ID,
    isEnabled: Boolean(import.meta.env.VITE_GA_ID),
  },
  features: {
    enableMockData: import.meta.env.VITE_ENABLE_MOCK_DATA === 'true',
    isDevelopment: import.meta.env.DEV,
    isProduction: import.meta.env.PROD,
  },
};

// Validation helper - check required environment variables
export function validateEnv(): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!import.meta.env.VITE_SUPABASE_URL) {
    errors.push('VITE_SUPABASE_URL is required');
  }

  if (!import.meta.env.VITE_SUPABASE_ANON_KEY) {
    errors.push('VITE_SUPABASE_ANON_KEY is required');
  }

  // Validate Supabase URL format
  if (import.meta.env.VITE_SUPABASE_URL) {
    try {
      const url = new URL(import.meta.env.VITE_SUPABASE_URL);
      if (!url.hostname.includes('supabase.co')) {
        errors.push('VITE_SUPABASE_URL should be a valid Supabase project URL');
      }
    } catch {
      errors.push('VITE_SUPABASE_URL must be a valid URL');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// Runtime validation - warn in development if config is incomplete
if (import.meta.env.DEV) {
  const { valid, errors } = validateEnv();
  if (!valid) {
    console.warn('Environment configuration issues:', errors);
  }
}