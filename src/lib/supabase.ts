import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

function isServiceRoleJwt(key: string): boolean {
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
      (decoded as { role?: unknown }).role === 'service_role'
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
      'Invalid VITE_SUPABASE_URL: expected a valid URL such as https://<project-ref>.supabase.co.',
    );
  }

  const isLocalHost =
    parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol !== 'https:' && !(isLocalHost && parsed.protocol === 'http:')) {
    throw new Error(
      'Invalid VITE_SUPABASE_URL: must use https:// (http:// is only allowed for localhost).',
    );
  }

  return parsed.origin;
}

/**
 * Reads and validates frontend-safe Supabase credentials from Vite env vars.
 * Throws a descriptive error if either required variable is missing or unsafe.
 */
export function getSupabaseConfig(): SupabaseConfig {
  const rawUrl = import.meta.env.VITE_SUPABASE_URL?.trim() ?? '';
  const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

  const missing: string[] = [];
  if (!rawUrl) missing.push('VITE_SUPABASE_URL');
  if (!rawKey) missing.push('VITE_SUPABASE_ANON_KEY');

  if (missing.length > 0) {
    throw new Error(
      `Missing required Supabase environment variable(s): ${missing.join(', ')}. ` +
        'Copy .env.example to .env.local and set your Supabase Project URL and publishable/anon key.',
    );
  }

  if (rawKey.startsWith('sb_secret_') || isServiceRoleJwt(rawKey)) {
    throw new Error(
      'Unsafe key detected in VITE_SUPABASE_ANON_KEY: service_role and sb_secret_ keys must never be used in frontend code.',
    );
  }

  return {
    url: validateSupabaseUrl(rawUrl),
    anonKey: rawKey,
  };
}

/**
 * Returns true when valid frontend-safe Supabase credentials are present.
 * Does not open a network connection.
 */
export function isSupabaseConfigured(): boolean {
  try {
    getSupabaseConfig();
    return true;
  } catch {
    return false;
  }
}

let cachedClient: SupabaseClient | null = null;

/**
 * Lazily initializes and returns the singleton Supabase browser client.
 * Not called automatically at module load so local Phase 1.5 mode remains
 * unaffected until Supabase auth/sync is wired in a later step.
 */
export function getSupabaseClient(): SupabaseClient {
  if (!cachedClient) {
    const { url, anonKey } = getSupabaseConfig();
    cachedClient = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    });
  }

  return cachedClient;
}
