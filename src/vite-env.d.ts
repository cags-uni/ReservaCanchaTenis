/// <reference types="vite/client" />

interface Window {
  __SW_MANIFEST?: Record<string, string>;
}

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_CLUB_NAME: string;
  readonly VITE_OPENING_HOUR: string;
  readonly VITE_CLOSING_HOUR: string;
  readonly VITE_GA_ID: string;
  readonly VITE_ENABLE_MOCK_DATA: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare const global: { navigator: Navigator };
