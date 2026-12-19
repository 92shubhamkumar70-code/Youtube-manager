import { AlertCircle, Eye, EyeOff, Loader2, MailCheck, RefreshCw } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../context/AuthContext';
import { SegmentedControl } from '../ui/SegmentedControl';

type AuthMode = 'signin' | 'signup';

export function AuthScreen() {
  const { status, initError, retryInit, signIn, signUp } = useAuth();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleModeChange = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    setConfirmPassword('');
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (!password) {
      setError('Please enter your password.');
      return;
    }

    if (mode === 'signup') {
      if (password.length < 8) {
        setError('Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const result = await signIn(trimmedEmail, password);
        if (!result.ok) {
          setError(result.error ?? 'Unable to sign in. Please try again.');
        }
      } else {
        const result = await signUp(trimmedEmail, password);
        if (!result.ok) {
          setError(result.error ?? 'Unable to create your account. Please try again.');
        } else if (result.needsEmailConfirmation) {
          setNotice(
            result.notice ??
              'Account created. Check your email inbox to confirm your address before signing in.',
          );
          setPassword('');
          setConfirmPassword('');
          setMode('signin');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#0B0D10] px-4 py-8 text-[#F1F3F6]">
      <div className="w-full max-w-[420px]">
        {/* Brand Header */}
        <div className="mb-7 flex flex-col items-center text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#E5483A] text-white">
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5 fill-current"
              aria-hidden="true"
            >
              <path d="M8 6.5v11l9-5.5-9-5.5Z" />
            </svg>
          </div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#F1F3F6]">
            YouTube AI Growth Partner
          </h1>
          <p className="mt-1.5 text-sm text-[#A3ADBD]">
            Personal creator command center
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-xl border border-[#232833] bg-[#12151B] p-5 sm:p-6">
          {status === 'loading' ? (
            <div className="flex flex-col items-center justify-center gap-3 py-10 text-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#E5483A]" aria-hidden="true" />
              <div className="text-sm text-[#A3ADBD]">Checking your session…</div>
            </div>
          ) : status === 'error' ? (
            <div className="space-y-4 py-2">
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#3F2020] bg-[#1A1113] px-4 py-3 text-xs text-[#F87171]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p className="leading-relaxed">
                  {initError ?? 'Unable to connect to authentication service.'}
                </p>
              </div>
              <button
                type="button"
                onClick={retryInit}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#F1F3F6] px-4 py-2 text-sm font-medium text-[#0B0D10] transition-colors hover:bg-white cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Retry connection
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              <SegmentedControl<AuthMode>
                ariaLabel="Authentication mode"
                value={mode}
                onChange={handleModeChange}
                size="md"
                options={[
                  { value: 'signin', label: 'Sign in' },
                  { value: 'signup', label: 'Create account' },
                ]}
              />

              {notice && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-lg border border-[#1E3A2F] bg-[#0F1B16] px-4 py-3 text-xs text-[#34D399]"
                >
                  <MailCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p className="leading-relaxed">{notice}</p>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-[#3F2020] bg-[#1A1113] px-4 py-3 text-xs text-[#F87171]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p className="leading-relaxed">{error}</p>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-medium text-[#A3ADBD]"
                  >
                    Email address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    disabled={submitting}
                    placeholder="creator@example.com"
                    required
                    className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#2F3645] bg-[#0F1217] px-3 py-2 text-sm text-[#F1F3F6] placeholder:text-[#5B6476] focus:outline-none focus:ring-2 focus:ring-[#E5483A] disabled:opacity-60"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-medium text-[#A3ADBD]"
                  >
                    Password
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        mode === 'signin' ? 'current-password' : 'new-password'
                      }
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={submitting}
                      placeholder={
                        mode === 'signin'
                          ? 'Enter your password'
                          : 'At least 8 characters'
                      }
                      required
                      minLength={mode === 'signup' ? 8 : undefined}
                      className="min-h-[44px] w-full rounded-lg border border-[#2F3645] bg-[#0F1217] py-2 pl-3 pr-11 text-sm text-[#F1F3F6] placeholder:text-[#5B6476] focus:outline-none focus:ring-2 focus:ring-[#E5483A] disabled:opacity-60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-[#768195] transition-colors hover:text-[#F1F3F6] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {mode === 'signup' && (
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-xs font-medium text-[#A3ADBD]"
                    >
                      Confirm password
                    </label>
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      disabled={submitting}
                      placeholder="Re-enter your password"
                      required
                      minLength={8}
                      className="mt-1.5 min-h-[44px] w-full rounded-lg border border-[#2F3645] bg-[#0F1217] px-3 py-2 text-sm text-[#F1F3F6] placeholder:text-[#5B6476] focus:outline-none focus:ring-2 focus:ring-[#E5483A] disabled:opacity-60"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#F1F3F6] px-4 py-2 text-sm font-medium text-[#0B0D10] transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer"
                >
                  {submitting && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  {mode === 'signin'
                    ? submitting
                      ? 'Signing in…'
                      : 'Sign in'
                    : submitting
                    ? 'Creating account…'
                    : 'Create account'}
                </button>
              </form>
            </div>
          )}
        </div>

        <p className="mt-5 text-center text-xs leading-relaxed text-[#768195]">
          Local workspace data in this browser stays untouched during Phase 2.1.
        </p>
      </div>
    </div>
  );
}
