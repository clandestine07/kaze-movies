import {
  ArrowRight,
  Bookmark,
  Check,
  Lock,
  Moon,
  ShieldCheck,
  Sparkles,
  Star,
  Sun,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { UserAccount } from '../types/movie';
import { APP_CONFIG, AUTH_CONFIG, FEATURES_CONFIG } from '../config/app.config';
import { fetchEmailOtpStatus, loginAccount, registerAccount, requestEmailOtp } from '../utils/api';
import {
  assessPassword,
  EMAIL_MAX_LENGTH,
  isLoginEmailInput,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  validateEmail,
} from '../utils/validation';

interface AuthGateProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  notice?: string | null;
  onAuthenticated: (user: UserAccount) => Promise<void>;
}

const HIGHLIGHTS = [
  {
    icon: Bookmark,
    title: 'Cloud-synced library & lists',
    body: 'Track movies, ratings, favorites, custom lists, and manual notes across devices.',
  },
  {
    icon: Sparkles,
    title: 'Calibrated taste matching',
    body: 'Explainable recommendations shaped by your library and manual taste calibration.',
  },
  {
    icon: Star,
    title: 'Reviews under your handle',
    body: 'Post community reviews tied to your account identity — never an anonymous fallback.',
  },
];

export function AuthGate({ theme, onToggleTheme, notice, onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [otpEnabled, setOtpEnabled] = useState(false);
  const [otpStage, setOtpStage] = useState<'details' | 'code'>('details');
  const [otpCode, setOtpCode] = useState('');
  const [otpCooldownSec, setOtpCooldownSec] = useState(0);
  const [requestingOtp, setRequestingOtp] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchEmailOtpStatus().then((res) => {
      if (!cancelled && res.ok) setOtpEnabled(res.data.enabled);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (otpCooldownSec <= 0) return;
    const timer = window.setTimeout(() => setOtpCooldownSec((sec) => Math.max(0, sec - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [otpCooldownSec]);

  const cleanName = name.trim();
  const cleanEmail = email.trim();
  const emailCheck = validateEmail(cleanEmail);
  const pwAssessment = assessPassword(password, { name: cleanName, email: cleanEmail });

  function switchMode(next: 'login' | 'register') {
    if (submitting || requestingOtp || next === mode) return;
    if (next === 'register' && !FEATURES_CONFIG.registrationEnabled) return;
    setMode(next);
    setError(null);
    setPassword('');
    setOtpStage('details');
    setOtpCode('');
    setOtpCooldownSec(0);
  }

  async function handleRequestOtp() {
    if (requestingOtp || otpCooldownSec > 0) return;
    setError(null);
    setRequestingOtp(true);
    const res = await requestEmailOtp(cleanEmail);
    setRequestingOtp(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOtpStage('code');
    setOtpCode('');
    setOtpCooldownSec(60);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    if (mode === 'register' && cleanName.length < AUTH_CONFIG.displayNameMinLength) {
      setError(`Enter a display name of at least ${AUTH_CONFIG.displayNameMinLength} characters.`);
      return;
    }
    if (mode === 'login') {
      if (!cleanEmail) {
        setError('Enter your email address.');
        return;
      }
      if (!isLoginEmailInput(cleanEmail)) {
        setError('Enter a valid email address.');
        return;
      }
      if (password.length === 0) {
        setError('Enter your password.');
        return;
      }
    } else {
      if (!emailCheck.valid) {
        setError(emailCheck.error ?? 'Enter a valid email address.');
        return;
      }
      if (!pwAssessment.valid) {
        setError(pwAssessment.feedback);
        return;
      }
    }
    if (password.length > PASSWORD_MAX_LENGTH) {
      setError(`Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`);
      return;
    }

    if (mode === 'register' && otpEnabled && otpStage === 'details') {
      await handleRequestOtp();
      return;
    }
    if (mode === 'register' && otpEnabled && otpStage === 'code' && !/^\d{6}$/.test(otpCode.trim())) {
      setError('Enter the 6-digit verification code sent to your email.');
      return;
    }

    setSubmitting(true);
    const res =
      mode === 'login'
        ? await loginAccount(cleanEmail, password)
        : await registerAccount(
            cleanName,
            cleanEmail,
            password,
            otpEnabled && otpStage === 'code' ? otpCode.trim() : undefined,
          );

    if (!res.ok) {
      setSubmitting(false);
      setError(res.error);
      return;
    }

    try {
      await onAuthenticated(res.data.user);
    } catch (err) {
      setSubmitting(false);
      setError(
        err instanceof Error
          ? err.message
          : 'Signed in, but loading your workspace failed. Please try again.',
      );
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-bg text-ink  ">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-accent/12 blur-3xl "
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-40 -right-24 h-[28rem] w-[28rem] rounded-full bg-warning/12 blur-3xl "
      />

      <header className="relative z-10 mx-auto flex w-full max-w-[1200px] items-center justify-between px-4 py-6 sm:px-6 lg:px-8">
        <span className="font-display text-xl font-bold tracking-tight text-ink ">
          {APP_CONFIG.name}
        </span>
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to daylight mode' : 'Switch to cinema mode'}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-black/12 bg-surface/70 px-3 text-xs font-medium text-ink-soft backdrop-blur-sm transition-colors hover:border-black/25 dark:border-white/12 dark:bg-white/5  dark:hover:border-white/25"
        >
          {theme === 'dark' ? (
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {theme === 'dark' ? 'Daylight' : 'Cinema'}
        </button>
      </header>

      <main className="relative z-10 mx-auto grid w-full max-w-[1200px] flex-1 items-center gap-10 px-4 pb-14 pt-2 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:px-8">
        <section className="max-w-xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-black/10 bg-surface/70 px-3 py-1 text-[11px] font-medium text-muted backdrop-blur-sm dark:border-white/10 dark:bg-white/5 ">
            <Lock className="h-3 w-3 text-accent" aria-hidden="true" />
            Private workspace · Sign-in required
          </div>

          <h1 className="mt-5 font-display text-4xl font-bold leading-[1.08] tracking-tight text-ink  sm:text-5xl">
            Your next favorite movie starts with a sign-in.
          </h1>
          <p className="mt-4 max-w-lg text-[15px] leading-relaxed text-muted ">
            {APP_CONFIG.name} keeps every library entry, custom list, taste profile, and review behind
            your own account. Sign in or create an account to open the catalog and live
            discovery tools.
          </p>

          <ul className="mt-8 space-y-4">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex gap-3.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-black/10 bg-surface text-accent dark:border-white/10 dark:bg-white/5">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-ink ">
                      {item.title}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-muted ">
                      {item.body}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>

          <p className="mt-8 flex items-start gap-2 text-[11px] leading-relaxed text-faint ">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
            Passwords are hashed with async scrypt and sessions use an HttpOnly, SameSite=Lax
            cookie. Every catalog, library, search, poster, and review API requires an active
            session.
          </p>
        </section>

        <section
          aria-labelledby="auth-gate-title"
          className="w-full max-w-md justify-self-center rounded-2xl border border-black/10 bg-surface p-6 shadow-2xl shadow-black/5 dark:border-white/12  dark:shadow-black/40 sm:p-8 lg:justify-self-end"
        >
          <div className="flex items-center gap-2 text-xs text-muted ">
            <Lock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            <span>Protected session · scrypt + HttpOnly cookie</span>
          </div>

          <h2
            id="auth-gate-title"
            className="mt-2 font-display text-2xl font-bold text-ink "
          >
            {mode === 'login' ? 'Welcome back' : 'Create your account'}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted ">
            {mode === 'login'
              ? 'Sign in to restore your synced library, taste profile, and reviews.'
              : 'Start a private workspace. Your library and lists begin empty and sync to your account.'}
          </p>

          {notice && (
            <p
              role="status"
              className="mt-4 rounded-lg border border-warning/35 bg-warning/10 px-3 py-2 text-xs text-warning "
            >
              {notice}
            </p>
          )}

          <div
            className={`mt-5 grid rounded-lg bg-black/[0.05] p-1 dark:bg-white/[0.06] ${FEATURES_CONFIG.registrationEnabled ? 'grid-cols-2' : 'grid-cols-1'}`}
          >
            <button
              type="button"
              disabled={submitting}
              aria-pressed={mode === 'login'}
              onClick={() => switchMode('login')}
              className={`rounded-md py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                mode === 'login'
                  ? 'bg-surface-raised text-ink shadow-sm  '
                  : 'text-muted '
              }`}
            >
              Sign In
            </button>
            {FEATURES_CONFIG.registrationEnabled && (
              <button
                type="button"
                disabled={submitting}
                aria-pressed={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`rounded-md py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
                  mode === 'register'
                    ? 'bg-surface-raised text-ink shadow-sm  '
                    : 'text-muted '
                }`}
              >
                Create Account
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-xs font-medium text-ink-soft "
                >
                  Display name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  maxLength={AUTH_CONFIG.displayNameMaxLength}
                  value={name}
                  disabled={submitting}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kenji Sato"
                  className="mt-1 h-10 w-full rounded-lg border border-black/15 bg-surface-raised px-3 text-sm text-ink disabled:opacity-60 dark:border-white/15  "
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-ink-soft "
              >
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                maxLength={EMAIL_MAX_LENGTH}
                value={email}
                disabled={submitting}
                aria-invalid={mode === 'register' && cleanEmail.length > 0 && !emailCheck.valid}
                aria-describedby={mode === 'register' ? 'auth-email-hint' : undefined}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={APP_CONFIG.emailPlaceholder}
                className="mt-1 h-10 w-full rounded-lg border border-black/15 bg-surface-raised px-3 text-sm text-ink disabled:opacity-60 dark:border-white/15  "
              />
              {mode === 'register' && (
                <p
                  id="auth-email-hint"
                  className={`mt-1 text-[11px] leading-relaxed ${
                    cleanEmail.length > 0 && !emailCheck.valid
                      ? 'text-accent-fg '
                      : 'text-faint '
                  }`}
                >
                  {cleanEmail.length > 0 && !emailCheck.valid
                    ? emailCheck.error
                    : 'Use a real, permanent email — placeholder and disposable domains are blocked.'}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-ink-soft "
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                maxLength={PASSWORD_MAX_LENGTH}
                value={password}
                disabled={submitting}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'register' ? `At least ${PASSWORD_MIN_LENGTH} characters` : 'Enter password'
                }
                className="mt-1 h-10 w-full rounded-lg border border-black/15 bg-surface-raised px-3 text-sm text-ink disabled:opacity-60 dark:border-white/15  "
              />
              {mode === 'register' && (
                <div className="mt-2 space-y-2">
                  <ul
                    aria-label="Password requirements"
                    className="grid grid-cols-1 gap-x-4 gap-y-1 text-[11px] leading-relaxed sm:grid-cols-2"
                  >
                    {pwAssessment.requirements.map((requirement) => (
                      <li
                        key={requirement.id}
                        className={`flex items-start gap-1.5 ${
                          requirement.met
                            ? 'text-success '
                            : 'text-faint '
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`mt-0.5 flex h-3 w-3 shrink-0 items-center justify-center rounded-full border ${
                            requirement.met
                              ? 'border-success bg-success text-white'
                              : 'border-black/20 dark:border-white/25'
                          }`}
                        >
                          {requirement.met && <Check className="h-2 w-2" strokeWidth={3.5} />}
                        </span>
                        <span>{requirement.label}</span>
                      </li>
                    ))}
                  </ul>
                  {password.length > 0 && (
                    <div>
                      <div className="flex h-1 gap-1">
                        {[1, 2, 3, 4].map((level) => (
                          <div
                            key={level}
                            className={`h-full flex-1 rounded-full ${
                              pwAssessment.score >= level
                                ? pwAssessment.score >= 3
                                  ? 'bg-success'
                                  : 'bg-warning'
                                : 'bg-black/10 dark:bg-white/10'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="mt-1 text-[11px] text-muted ">
                        {pwAssessment.feedback}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {mode === 'register' && otpEnabled && otpStage === 'code' && (
              <div className="rounded-lg border border-success/35 bg-success/10 px-3 py-3 ">
                <label
                  htmlFor="auth-otp"
                  className="block text-xs font-medium text-ink-soft "
                >
                  Verification code
                </label>
                <input
                  id="auth-otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  maxLength={6}
                  value={otpCode}
                  disabled={submitting || requestingOtp}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  className="mt-1 h-11 w-full rounded-lg border border-black/15 bg-surface-raised px-3 text-center font-mono text-lg tracking-[0.4em] text-ink disabled:opacity-60 dark:border-white/15  "
                />
                <p className="mt-2 text-[11px] leading-relaxed text-muted ">
                  We sent a 6-digit code to <strong>{cleanEmail}</strong>. It expires in 10 minutes.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    disabled={requestingOtp || otpCooldownSec > 0 || submitting}
                    className="font-medium text-accent hover:underline disabled:no-underline disabled:opacity-50"
                  >
                    {requestingOtp
                      ? 'Sending…'
                      : otpCooldownSec > 0
                        ? `Resend code (${otpCooldownSec}s)`
                        : 'Resend code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOtpStage('details');
                      setOtpCode('');
                      setError(null);
                    }}
                    disabled={submitting}
                    className="text-faint hover:text-ink  dark:hover:text-white"
                  >
                    Use a different email
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-accent/35 bg-accent/10 px-3 py-2 text-xs text-accent-fg "
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || requestingOtp}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent text-sm font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-60"
            >
              {requestingOtp
                ? 'Sending code…'
                : submitting
                  ? mode === 'login'
                    ? 'Signing in…'
                    : 'Creating account…'
                  : mode === 'login'
                    ? 'Sign In'
                    : otpEnabled && otpStage === 'details'
                      ? 'Send verification code'
                      : 'Create Account'}
              {!submitting && !requestingOtp && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
            </button>
          </form>

          <p className="mt-4 border-t border-black/10 pt-4 text-[11px] leading-relaxed text-faint dark:border-white/10 ">
            {mode === 'login'
              ? FEATURES_CONFIG.registrationEnabled
                ? `New to ${APP_CONFIG.name}? Switch to Create Account above to start a private workspace.`
                : `Sign in to restore your ${APP_CONFIG.name} workspace.`
              : 'Already have an account? Switch to Sign In above to restore your workspace.'}
          </p>
        </section>
      </main>

      <footer className="relative z-10 border-t border-black/8 py-5 text-center text-[11px] text-faint dark:border-white/8 ">
        {APP_CONFIG.name} · {APP_CONFIG.tagline} · {APP_CONFIG.copyrightYear}
      </footer>
    </div>
  );
}
