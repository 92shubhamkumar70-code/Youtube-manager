import type { Session, SupabaseClient, User } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { initSupabaseClient } from '../lib/supabase';

export type AuthStatus = 'loading' | 'unauthenticated' | 'authenticated' | 'error';

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  notice?: string;
  needsEmailConfirmation?: boolean;
}

interface AuthContextValue {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  initError: string | null;
  retryInit: () => void;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signUp: (email: string, password: string) => Promise<AuthActionResult>;
  signOut: () => Promise<AuthActionResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapAuthErrorMessage(err: unknown, mode: 'signIn' | 'signUp' | 'signOut'): string {
  const raw =
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string'
      ? (err as { message: string }).message
      : '';
  const lower = raw.toLowerCase();

  if (
    lower.includes('failed to fetch') ||
    lower.includes('network') ||
    lower.includes('fetch error') ||
    lower.includes('load failed')
  ) {
    return 'Network error while reaching authentication service. Check your connection and try again.';
  }

  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }

  if (mode === 'signIn') {
    if (lower.includes('invalid login credentials')) {
      return 'Incorrect email or password. Please check your details and try again.';
    }
    if (lower.includes('email not confirmed')) {
      return 'Email confirmation is pending. Open the confirmation link sent to your inbox before signing in.';
    }
    if (lower.includes('user is banned') || lower.includes('account disabled')) {
      return 'This account is currently disabled.';
    }
    return raw || 'Unable to sign in right now. Please try again.';
  }

  if (mode === 'signUp') {
    if (
      lower.includes('already registered') ||
      lower.includes('already exists') ||
      lower.includes('duplicate')
    ) {
      return 'An account with this email already exists. Try signing in instead.';
    }
    if (lower.includes('password') && (lower.includes('weak') || lower.includes('least') || lower.includes('short'))) {
      return 'Password does not meet the minimum strength requirement. Use at least 8 characters.';
    }
    if (lower.includes('invalid') && lower.includes('email')) {
      return 'Please enter a valid email address.';
    }
    if (lower.includes('signups not allowed') || lower.includes('signup is disabled')) {
      return 'New account sign-ups are currently disabled on this project.';
    }
    return raw || 'Unable to create your account right now. Please try again.';
  }

  return raw || 'Unable to sign out right now. Please try again.';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [initAttempt, setInitAttempt] = useState(0);
  const clientRef = useRef<SupabaseClient | null>(null);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | null = null;

    setStatus('loading');
    setInitError(null);

    (async () => {
      try {
        const client = await initSupabaseClient();
        if (!active) return;
        clientRef.current = client;

        // Subscribe before reading initial session so fast auth transitions aren't missed.
        const {
          data: { subscription },
        } = client.auth.onAuthStateChange((_event, nextSession) => {
          if (!active) return;
          setSession(nextSession);
          setStatus(nextSession ? 'authenticated' : 'unauthenticated');
        });
        unsubscribe = () => subscription.unsubscribe();

        const { data, error } = await client.auth.getSession();
        if (!active) return;

        if (error) {
          setInitError(
            'Could not restore your session right now. Please check your connection and retry.',
          );
          setSession(null);
          setStatus('error');
          return;
        }

        setSession(data.session);
        setStatus(data.session ? 'authenticated' : 'unauthenticated');
      } catch (err) {
        if (!active) return;
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Authentication service is unavailable right now.';
        setInitError(message);
        setSession(null);
        setStatus('error');
      }
    })();

    return () => {
      active = false;
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, [initAttempt]);

  const retryInit = useCallback(() => {
    setInitAttempt((n) => n + 1);
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        return { ok: false, error: 'Please enter both your email and password.' };
      }

      try {
        const client = clientRef.current ?? (await initSupabaseClient());
        clientRef.current = client;

        const { data, error } = await client.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          return { ok: false, error: mapAuthErrorMessage(error, 'signIn') };
        }

        setSession(data.session);
        setStatus(data.session ? 'authenticated' : 'unauthenticated');
        return { ok: true };
      } catch (err) {
        return { ok: false, error: mapAuthErrorMessage(err, 'signIn') };
      }
    },
    [],
  );

  const signUp = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      const trimmedEmail = email.trim();
      if (!trimmedEmail || !password) {
        return { ok: false, error: 'Please enter both your email and password.' };
      }

      if (password.length < 8) {
        return {
          ok: false,
          error: 'Password must be at least 8 characters long.',
        };
      }

      try {
        const client = clientRef.current ?? (await initSupabaseClient());
        clientRef.current = client;

        const { data, error } = await client.auth.signUp({
          email: trimmedEmail,
          password,
        });

        if (error) {
          return { ok: false, error: mapAuthErrorMessage(error, 'signUp') };
        }

        // When email confirmations are enabled, Supabase returns an obfuscated user
        // with an empty identities array for duplicate emails instead of an error.
        if (
          data.user &&
          Array.isArray(data.user.identities) &&
          data.user.identities.length === 0
        ) {
          return {
            ok: false,
            error:
              'An account with this email may already exist. Try signing in instead, or check your inbox for a confirmation link.',
          };
        }

        if (data.session) {
          setSession(data.session);
          setStatus('authenticated');
          return { ok: true };
        }

        return {
          ok: true,
          needsEmailConfirmation: true,
          notice:
            'Account created. Check your email inbox and confirm your address before signing in.',
        };
      } catch (err) {
        return { ok: false, error: mapAuthErrorMessage(err, 'signUp') };
      }
    },
    [],
  );

  const signOut = useCallback(async (): Promise<AuthActionResult> => {
    try {
      const client = clientRef.current ?? (await initSupabaseClient());
      clientRef.current = client;

      const { error } = await client.auth.signOut();
      if (error) {
        return { ok: false, error: mapAuthErrorMessage(error, 'signOut') };
      }

      setSession(null);
      setStatus('unauthenticated');
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapAuthErrorMessage(err, 'signOut') };
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      initError,
      retryInit,
      signIn,
      signUp,
      signOut,
    }),
    [status, session, initError, retryInit, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
