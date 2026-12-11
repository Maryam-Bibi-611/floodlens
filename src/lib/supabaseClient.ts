import { createClient, SupabaseClient } from '@supabase/supabase-js';

const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const envAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function hasValidSupabaseCredentials(url: string, key: string): boolean {
  return isValidHttpUrl(url) && key.length > 20;
}

export interface SupabaseInitState {
  initialized: boolean;
  configured: boolean;
  error: string | null;
}

const hasEnvCredentials = hasValidSupabaseCredentials(envUrl, envAnonKey);

export let isSupabaseConfigured: boolean = hasEnvCredentials;
export let supabaseInitialized: boolean = hasEnvCredentials;
export let supabaseInitError: string | null = null;
export let supabaseConfigMessage: string = hasEnvCredentials
  ? 'Supabase client initialized from Vite environment variables.'
  : 'Initializing Supabase public configuration from server...';

export let supabase: SupabaseClient | null = hasEnvCredentials
  ? createClient(envUrl, envAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

let initPromise: Promise<SupabaseInitState> | null = hasEnvCredentials
  ? Promise.resolve({
      initialized: true,
      configured: true,
      error: null,
    })
  : null;

export async function initializeSupabase(options?: {
  forceRetry?: boolean;
}): Promise<SupabaseInitState> {
  if (hasEnvCredentials && supabase) {
    isSupabaseConfigured = true;
    supabaseInitialized = true;
    supabaseInitError = null;
    return {
      initialized: true,
      configured: true,
      error: null,
    };
  }

  if (options?.forceRetry) {
    initPromise = null;
  }

  if (initPromise) {
    return initPromise;
  }

  initPromise = (async (): Promise<SupabaseInitState> => {
    try {
      const response = await fetch('/api/public-config', {
        method: 'GET',
        cache: 'no-store',
      });

      const payload = (await response.json().catch(() => null)) as {
        configured?: boolean;
        supabaseUrl?: string | null;
        supabaseAnonKey?: string | null;
        error?: string;
      } | null;

      if (
        !response.ok ||
        !payload?.configured ||
        !payload.supabaseUrl ||
        !payload.supabaseAnonKey ||
        !hasValidSupabaseCredentials(payload.supabaseUrl, payload.supabaseAnonKey)
      ) {
        const message =
          payload?.error ||
          `Supabase public configuration is unavailable (HTTP ${response.status}).`;
        supabase = null;
        isSupabaseConfigured = false;
        supabaseInitialized = true;
        supabaseInitError = message;
        supabaseConfigMessage = message;
        return {
          initialized: true,
          configured: false,
          error: message,
        };
      }

      supabase = createClient(payload.supabaseUrl, payload.supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      });
      isSupabaseConfigured = true;
      supabaseInitialized = true;
      supabaseInitError = null;
      supabaseConfigMessage = 'Supabase client initialized from /api/public-config.';

      return {
        initialized: true,
        configured: true,
        error: null,
      };
    } catch {
      const message =
        'Unable to reach the FloodLens backend (/api/public-config) to initialize Supabase. Check that the server is running and retry.';
      supabase = null;
      isSupabaseConfigured = false;
      supabaseInitialized = true;
      supabaseInitError = message;
      supabaseConfigMessage = message;
      return {
        initialized: true,
        configured: false,
        error: message,
      };
    }
  })();

  return initPromise;
}
