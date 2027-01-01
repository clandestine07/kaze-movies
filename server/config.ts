import { APP_CONFIG } from '../src/config/app.config.ts';

/**
 * SERVER-ONLY CONFIG — edit this file to change backend behaviour.
 *
 * Deployment-specific values (PORT, DATABASE_URL, TLS flags, proxy trust)
 * still come from environment variables (`.env` locally, host dashboard in
 * production). Everything else the server needs — session lifetime, rate
 * limits, caches, upstream APIs, security headers, timeouts — is controlled
 * here so it can be changed without hunting through `server.ts`.
 */

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function parseBool(raw: string | undefined, fallback = false): boolean {
  if (raw === undefined || raw === '') return fallback;
  return !['false', '0', 'no', 'off'].includes(raw.trim().toLowerCase());
}

export const SERVER_CONFIG = {
  port: parsePositiveInt(process.env.PORT, 3000),
  host: process.env.HOST?.trim() || '0.0.0.0',
  isProd: process.env.NODE_ENV === 'production' || process.argv.includes('--prod'),
  /** Number of reverse-proxy hops to trust, or a proxy identifier string. */
  trustProxy: (() => {
    const raw = process.env.TRUST_PROXY?.trim();
    if (!raw) return 1;
    return /^\d+$/.test(raw) ? Number(raw) : raw;
  })(),
} as const;

/**
 * Whether manually-read X-Forwarded-* headers may be trusted. Express's own
 * req.ip/req.secure already honour TRUST_PROXY; app code that reads the raw
 * headers must gate on this too, or TRUST_PROXY=0 would still trust spoofed
 * values on direct exposure.
 */
export function trustsForwardedHeaders(): boolean {
  const trust = SERVER_CONFIG.trustProxy;
  return trust !== 0 && trust !== 'false';
}

export const DATABASE_POOL_CONFIG = {
  defaultMax: 10,
  minMax: 1,
  maxMax: 50,
  idleTimeoutMs: 30_000,
  connectionTimeoutMs: 5_000,
  applicationName: 'kaze-movie',
} as const;

export function getDatabaseUrl(): string | undefined {
  return process.env.DATABASE_URL?.trim() || undefined;
}

export function getDatabasePoolMax(): number {
  const parsed = parsePositiveInt(process.env.PG_POOL_MAX, DATABASE_POOL_CONFIG.defaultMax);
  return Math.min(DATABASE_POOL_CONFIG.maxMax, Math.max(DATABASE_POOL_CONFIG.minMax, parsed));
}

export function getDatabaseSsl(): false | { rejectUnauthorized: boolean } {
  const raw = process.env.DATABASE_SSL?.trim().toLowerCase();
  if (!raw) {
    // Neon endpoints require TLS: default ON for them so a missing
    // DATABASE_SSL in production never silently downgrades to plaintext.
    try {
      const url = getDatabaseUrl();
      const host = url ? new URL(url).hostname : '';
      if (host.endsWith('.neon.tech')) return { rejectUnauthorized: true };
    } catch {
      // Unparseable URL: fall through to the no-SSL default (local dev).
    }
    return false;
  }
  if (raw === 'false' || raw === '0' || raw === 'no') return false;
  const rejectRaw = process.env.DATABASE_SSL_REJECT_UNAUTHORIZED?.trim().toLowerCase();
  const rejectUnauthorized = !(rejectRaw === 'false' || rejectRaw === '0' || rejectRaw === 'no');
  return { rejectUnauthorized };
}

export const SESSION_CONFIG = {
  ttlMs: 24 * 60 * 60 * 1000,
  cookieName: 'kaze_session',
  cookiePath: '/',
  cookieSameSite: 'Lax',
  cookieSecure: parseBool(process.env.COOKIE_SECURE),
  tokenBytes: 32,
  tokenMinLength: 32,
  tokenMaxLength: 128,
} as const;

export const CRYPTO_CONFIG = {
  scryptKeyLength: 64,
  saltBytes: 16,
} as const;

export const LOGIN_SECURITY_CONFIG = {
  failureWindowMs: 15 * 60 * 1000,
  lockMs: 5 * 60 * 1000,
  maxFailuresBeforeLock: 5,
  maxTrackedFailures: 1000,
} as const;

export const RATE_LIMIT_CONFIG = {
  global: { maxRequests: 120, windowMs: 60_000 },
  auth: { maxRequests: 20, windowMs: 60_000 },
  search: { maxRequests: 30, windowMs: 60_000 },
  review: { maxRequests: 10, windowMs: 60_000 },
  /** AI generation budget per user (keyed by user id, not IP). */
  ai: { maxRequests: 10, windowMs: 60_000 },
  /** AI generation budget per IP: bounds sybil account farms sharing one IP. */
  aiIp: { maxRequests: 30, windowMs: 60_000 },
  /** Workspace sync writes per user (keyed by user id, not IP). */
  librarySync: { maxRequests: 60, windowMs: 60_000 },
} as const;

export const CACHE_CONFIG = {
  searchTtlMs: 5 * 60 * 1000,
  searchMaxEntries: 80,
  posterCacheTtlMs: 6 * 60 * 60 * 1000,
  aiTtlMs: 10 * 60 * 1000,
  aiMaxEntries: 200,
} as const;

export const SECURITY_CONFIG = {
  jsonBodyLimit: '100kb',
  apiCacheControl: 'no-store',
  hstsMaxAgeSeconds: 31_536_000,
  hstsIncludeSubDomains: true,
  contentSecurityPolicyImageSources: [
    "'self'",
    'data:',
    'https://image.tmdb.org',
  ],
} as const;

export const UPSTREAM_CONFIG = {
  tmdbBaseUrl: (process.env.TMDB_BASE_URL?.trim() || 'https://api.themoviedb.org/3').replace(/\/+$/, ''),
  tmdbImageBaseUrl: 'https://image.tmdb.org/t/p',
  tmdbSearchTimeoutMs: 5000,
  tmdbPosterTimeoutMs: 5000,
  tmdbSearchPerPage: 20,
  posterBatchMax: 50,
  posterPerPage: 50,
  userAgent: `${APP_CONFIG.name.replace(/\s+/g, '')}MovieApp/1.0`,
  healthLabel: 'api.themoviedb.org (primary) · curated catalog (fallback)',
  fallbackTmdbUrl: 'https://www.themoviedb.org',
  titleMaxLength: 120,
  genreNameMaxLength: 30,
  overviewMaxLength: 520,
  productionNameMaxLength: 60,
  certificationMaxLength: 20,
} as const;

export function getTmdbApiKey(): string | undefined {
  return process.env.TMDB_API_KEY?.trim() || process.env.TMDB_ACCESS_TOKEN?.trim() || undefined;
}

export function isTmdbConfigured(): boolean {
  return Boolean(getTmdbApiKey());
}

export const MAINTENANCE_CONFIG = {
  sessionCleanupIntervalMs: 60 * 60 * 1000,
  shutdownTimeoutMs: 10_000,
} as const;

export const EMAIL_OTP_CONFIG = {
  ttlMs: 10 * 60 * 1000,
  codeLength: 6,
  maxAttempts: 5,
  resendCooldownMs: 60_000,
  maxRequestsPerHour: 5,
} as const;

/**
 * Secure by default: signup must prove email ownership.
 * Set MAIL_OTP_REQUIRED=false explicitly ONLY for local dev without mail.
 */
export function getEmailOtpRequired(): boolean {
  return parseBool(process.env.MAIL_OTP_REQUIRED, true);
}

/** Minimum EMAIL_OTP_SECRET length: this HMAC key guards 6-digit codes. */
export const EMAIL_OTP_SECRET_MIN_LENGTH = 32;

export function getEmailOtpSecret(): string | undefined {
  const secret = process.env.EMAIL_OTP_SECRET?.trim() || undefined;
  // A short secret is treated as "not configured", which fails closed (503)
  // in the OTP paths instead of silently weakening code guessing resistance.
  return secret && secret.length >= EMAIL_OTP_SECRET_MIN_LENGTH ? secret : undefined;
}

export const MAIL_CONFIG = {
  provider: process.env.MAIL_PROVIDER?.trim().toLowerCase() || 'resend',
  baseUrl: (process.env.MAIL_BASE_URL?.trim() || 'https://api.resend.com').replace(/\/+$/, ''),
  from: process.env.MAIL_FROM?.trim() || 'Kaze <onboarding@resend.dev>',
  timeoutMs: parsePositiveInt(process.env.MAIL_TIMEOUT_MS, 10_000),
} as const;

export function getMailApiKey(): string | undefined {
  return process.env.MAIL_API_KEY?.trim() || process.env.RESEND_API_KEY?.trim() || undefined;
}

export function isMailConfigured(): boolean {
  return MAIL_CONFIG.provider === 'resend' && Boolean(getMailApiKey());
}

export type AiProvider = 'gemini' | 'openai-compatible';

function normalizeAiProvider(raw: string | undefined): AiProvider {
  const value = raw?.trim().toLowerCase();
  return value === 'groq' || value === 'openai' || value === 'openai-compatible'
    ? 'openai-compatible'
    : 'gemini';
}

const aiProvider = normalizeAiProvider(process.env.AI_PROVIDER);
const aiDefaultBaseUrl =
  aiProvider === 'gemini'
    ? 'https://generativelanguage.googleapis.com/v1beta'
    : 'https://api.groq.com/openai/v1';
const aiDefaultModel =
  aiProvider === 'gemini' ? 'gemini-3.5-flash-lite' : 'openai/gpt-oss-20b';

export const AI_CONFIG = {
  provider: aiProvider,
  model: process.env.AI_MODEL?.trim() || aiDefaultModel,
  baseUrl: (process.env.AI_BASE_URL?.trim() || aiDefaultBaseUrl).replace(/\/+$/, ''),
  timeoutMs: parsePositiveInt(process.env.AI_TIMEOUT_MS, 15_000),
  maxOutputTokens: parsePositiveInt(process.env.AI_MAX_OUTPUT_TOKENS, 900),
  /** Retries when the provider returns unparsable JSON (one repair retry max). */
  maxRetries: 1,
  candidatePoolSize: 24,
  temperatures: { plan: 0.5, tasteDna: 0.7, briefing: 0.3 },
} as const;

export function getAiApiKey(): string | undefined {
  return process.env.AI_API_KEY?.trim() || undefined;
}

export function isAiConfigured(): boolean {
  return Boolean(getAiApiKey());
}
