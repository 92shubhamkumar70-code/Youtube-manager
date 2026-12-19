import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

function isLegacyAnonJwt(key: string): boolean {
  const parts = key.split('.');
  if (parts.length !== 3 || !parts[1]) {
    return false;
  }

  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(
      normalized.length + ((4 - (normalized.length % 4)) % 4),
      '=',
    );
    const decoded: unknown = JSON.parse(atob(padded));
    return (
      typeof decoded === 'object' &&
      decoded !== null &&
      'role' in decoded &&
      (decoded as { role?: unknown }).role === 'anon'
    );
  } catch {
    return false;
  }
}

function validateSupabaseUrl(rawUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(
      'Invalid Supabase URL: expected a valid URL such as https://<project-ref>.supabase.co.',
    );
  }

  const isLocalHost =
    parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(isLocalHost && parsed.protocol === 'http:')) {
    throw new Error(
      'Invalid Supabase URL: must use https:// (http:// is only allowed for localhost).',
    );
  }

  return parsed.origin;
}

function validatePublicAnonKey(rawKey: string): string {
  if (!rawKey || /\s/.test(rawKey)) {
    throw new Error('Invalid Supabase publishable/anon key format.');
  }

  if (rawKey.startsWith('sb_secret_')) {
    throw new Error(
      'Unsafe key detected: sb_secret_ keys must never be used in frontend code.',
    );
  }

  if (rawKey.startsWith('sb_publishable_')) {
    if (rawKey.length < 20) {
      throw new Error('Invalid Supabase publishable key format.');
    }
    return rawKey;
  }

  if (isLegacyAnonJwt(rawKey)) {
    return rawKey;
  }

  throw new Error(
    'Unsupported or unsafe Supabase key format: expected sb_publishable_ or a legacy anon JWT key.',
  );
}

function validateSupabaseConfig(rawUrl: string, rawKey: string): SupabaseConfig {
  const missing: string[] = [];
  if (!rawUrl) missing.push('VITE_SUPABASE_URL');
  if (!rawKey) missing.push('VITE_SUPABASE_ANON_KEY');

  if (missing.length > 0) {
    throw new Error(
      `Missing required Supabase configuration: ${missing.join(', ')}. ` +
        'Configure both values via environment secrets or .env.local.',
    );
  }

  return {
    url: validateSupabaseUrl(rawUrl),
    anonKey: validatePublicAnonKey(rawKey),
  };
}

let cachedConfig: SupabaseConfig | null = null;
let pendingConfigPromise: Promise<SupabaseConfig> | null = null;
let cachedClient: SupabaseClient | null = null;

function readViteEnvConfig(): SupabaseConfig | null {
  const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
  const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';
  if (!rawUrl && !rawKey) {
    return null;
  }
  return validateSupabaseConfig(rawUrl, rawKey);
}

/**
 * Returns validated frontend-safe Supabase config from cached runtime config
 * or build-time Vite env vars. Throws if neither is available or valid.
 */
export function getSupabaseConfig(): SupabaseConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  const viteConfig = readViteEnvConfig();
  if (!viteConfig) {
    throw new Error(
      'Missing required Supabase environment variable(s): VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY. ' +
        'Load runtime config via loadPublicSupabaseConfig() or set both in .env.local.',
    );
  }

  cachedConfig = viteConfig;
  return cachedConfig;
}

/**
 * Loads and validates public Supabase configuration from same-origin
 * GET /api/config/public when Vite build-time env vars are not present.
 */
export async function loadPublicSupabaseConfig(): Promise<SupabaseConfig> {
  if (cachedConfig) {
    return cachedConfig;
  }

  const viteConfig = readViteEnvConfig();
  if (viteConfig) {
    cachedConfig = viteConfig;
    return cachedConfig;
  }

  if (!pendingConfigPromise) {
    pendingConfigPromise = (async () => {
      const response = await fetch('/api/config/public', {
        method: 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error('Failed to load public Supabase runtime configuration.');
      }

      const payload: unknown = await response.json();
      if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
        throw new Error('Invalid public Supabase configuration response.');
      }

      const record = payload as Record<string, unknown>;
      const rawUrl =
        typeof record.supabaseUrl === 'string' ? record.supabaseUrl.trim() : '';
      const rawKey =
        typeof record.supabaseAnonKey === 'string'
          ? record.supabaseAnonKey.trim()
          : '';

      const validated = validateSupabaseConfig(rawUrl, rawKey);
      cachedConfig = validated;
      return validated;
    })().finally(() => {
      pendingConfigPromise = null;
    });
  }

  return pendingConfigPromise;
}

/**
 * Returns true when valid frontend-safe Supabase credentials are already loaded
 * or present in build-time env vars. Does not open a network connection.
 */
export function isSupabaseConfigured(): boolean {
  try {
    getSupabaseConfig();
    return true;
  } catch {
    return false;
  }
}

function createSingletonClient(config: SupabaseConfig): SupabaseClient {
  if (!cachedClient) {
    cachedClient = createClient(config.url, config.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }
  return cachedClient;
}

/**
 * Lazily initializes and returns the singleton Supabase browser client using
 * already-loaded runtime config or build-time Vite env vars.
 */
export function getSupabaseClient(): SupabaseClient {
  return createSingletonClient(getSupabaseConfig());
}

/**
 * Asynchronously loads public runtime config if needed, then returns the
 * singleton Supabase browser client.
 */
export async function initSupabaseClient(): Promise<SupabaseClient> {
  const config = await loadPublicSupabaseConfig();
  return createSingletonClient(config);
}
