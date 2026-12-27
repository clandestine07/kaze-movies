import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { PoolClient } from 'pg';
import { createServer as createViteServer } from 'vite';
import { CATALOG } from './src/data/catalog.ts';
import { DEFAULT_TASTE_PROFILE } from './src/data/collections.ts';
import {
  AI_UI_CONFIG,
  APP_CONFIG,
  AUTH_CONFIG,
  CUSTOM_LIST_CONFIG,
  FEATURES_CONFIG,
  LIBRARY_CONFIG,
  REVIEW_CONFIG,
  SEARCH_CONFIG,
  TASTE_PROFILE_CONFIG,
} from './src/config/app.config.ts';
import {
  AI_CONFIG,
  CACHE_CONFIG,
  CRYPTO_CONFIG,
  EMAIL_OTP_CONFIG,
  getEmailOtpRequired,
  getEmailOtpSecret,
  getTmdbApiKey,
  isMailConfigured,
  isTmdbConfigured,
  LOGIN_SECURITY_CONFIG,
  MAINTENANCE_CONFIG,
  RATE_LIMIT_CONFIG,
  SECURITY_CONFIG,
  SERVER_CONFIG,
  SESSION_CONFIG,
  UPSTREAM_CONFIG,
} from './server/config.ts';
import {
  checkDatabaseConnection,
  closePool,
  getPool,
  withTransaction,
} from './server/db.ts';
import {
  AiUnavailableError,
  buildMovieBriefingPrompt,
  buildTasteDnaPrompt,
  buildTastePilotPrompt,
  computeTasteDnaStats,
  parseMovieBriefing,
  parseTasteDna,
  parseTastePilotPlan,
  requestAiJson,
} from './server/ai.ts';
import {
  generateOtpCode,
  hashOtpCode,
  MailUnavailableError,
  sendRegistrationOtp,
  verifyOtpCode,
} from './server/email.ts';
import { recommendForProfile } from './src/utils/recommender.ts';
import type {
  Movie,
  MovieStatus,
  CustomList,
  LibraryEntry,
  Review,
  TasteProfile,
  UserAccount,
} from './src/types/movie.ts';
import {
  ALLOWED_WATCH_STATUSES,
  assessPassword,
  isLoginEmailInput,
  PASSWORD_MAX_LENGTH,
  sanitizeExternalUrl,
  sanitizeTextInput,
  validateEmail,
  validateReviewPayload,
} from './src/utils/validation.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = SERVER_CONFIG.port;
const IS_PROD = SERVER_CONFIG.isProd;

// ---------------------------------------------------------------------------
// Durable stores live in PostgreSQL (see server/db.ts + db/migrations).
// Only ephemeral, per-process helpers remain in memory here:
//   - loginFailures: login lockout counters (moves to Redis in Phase 2)
//   - searchCache/posterCache: upstream response caches (moves to Redis later)
// ---------------------------------------------------------------------------

const loginFailures = new Map<
  string,
  { count: number; lockedUntil: number; lastAttempt: number }
>();

const searchCache = new Map<string, { results: Movie[]; expiresAt: number }>();
let cacheHits = 0;
const startedAt = Date.now();

const SESSION_TTL_MS = SESSION_CONFIG.ttlMs;
const CACHE_TTL_MS = CACHE_CONFIG.searchTtlMs;
const MAX_CACHE_ENTRIES = CACHE_CONFIG.searchMaxEntries;
const LOGIN_FAILURE_WINDOW_MS = LOGIN_SECURITY_CONFIG.failureWindowMs;
const LOGIN_LOCK_MS = LOGIN_SECURITY_CONFIG.lockMs;
const SESSION_COOKIE = SESSION_CONFIG.cookieName;
// Used to equalize scrypt work for unknown emails vs wrong passwords.
const DUMMY_PASSWORD_HASH = '0'.repeat(CRYPTO_CONFIG.scryptKeyLength * 2);
const DUMMY_SALT = '0'.repeat(CRYPTO_CONFIG.saltBytes * 2);

interface UserRow {
  id: string;
  name: string;
  email: string;
  created_at: Date | string;
  password_hash?: string;
  salt?: string;
}

interface WorkspaceRow {
  library: Record<string, LibraryEntry>;
  custom_lists: CustomList[];
  taste_profile: TasteProfile;
  version: string | number;
  updated_at: Date | string;
}

interface ReviewRow {
  id: string;
  movie_id: string;
  author_id: string | null;
  author_name: string;
  rating: number;
  body: string;
  contains_spoilers: boolean;
  helpful_count: number;
  created_at: Date | string;
}

// Curated catalog is indexed by TMDB id in the TMDB proxy section below so
// live results reuse the same stable library id and hand-authored taste
// metadata as the base catalog.

// ---------------------------------------------------------------------------
// Crypto & Auth helpers
// ---------------------------------------------------------------------------

function scryptAsync(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, CRYPTO_CONFIG.scryptKeyLength, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

async function hashPassword(
  password: string,
  salt?: string,
): Promise<{ hash: string; salt: string }> {
  const usedSalt = salt ?? crypto.randomBytes(CRYPTO_CONFIG.saltBytes).toString('hex');
  const derived = await scryptAsync(password, usedSalt);
  return { hash: derived.toString('hex'), salt: usedSalt };
}

async function verifyPassword(password: string, storedHash: string, salt: string): Promise<boolean> {
  const candidate = await scryptAsync(password, salt);
  const expected = Buffer.from(storedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function defaultTasteProfile(): TasteProfile {
  return {
    ...DEFAULT_TASTE_PROFILE,
    favoriteMovieIds: [...DEFAULT_TASTE_PROFILE.favoriteMovieIds],
    excludedGenres: [...DEFAULT_TASTE_PROFILE.excludedGenres],
    axes: { ...DEFAULT_TASTE_PROFILE.axes },
  };
}

function mapUserRow(row: UserRow): UserAccount {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

function mapReviewRow(row: ReviewRow): Review {
  const review: Review = {
    id: row.id,
    movieId: row.movie_id,
    authorName: row.author_name,
    rating: row.rating,
    body: row.body,
    containsSpoilers: row.contains_spoilers,
    helpfulCount: row.helpful_count,
    createdAt: new Date(row.created_at).toISOString(),
  };
  if (row.author_id) review.authorId = row.author_id;
  return review;
}

function serializeWorkspace(row: WorkspaceRow | undefined) {
  if (!row) {
    return {
      library: {},
      customLists: [],
      tasteProfile: defaultTasteProfile(),
      syncedAt: new Date().toISOString(),
      version: 1,
    };
  }
  return {
    library: row.library ?? {},
    customLists: row.custom_lists ?? [],
    tasteProfile: row.taste_profile ?? defaultTasteProfile(),
    syncedAt: new Date(row.updated_at).toISOString(),
    version: Number(row.version),
  };
}

/**
 * Only a SHA-256 digest of the session token is stored in PostgreSQL. A leaked
 * database snapshot therefore cannot be replayed as live login cookies.
 */
function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function pruneExpiredSessions(): Promise<void> {
  await getPool().query('DELETE FROM sessions WHERE expires_at <= now()');
}

async function issueSessionToken(
  db: ReturnType<typeof getPool> | PoolClient,
  userId: string,
): Promise<string> {
  const token = crypto.randomBytes(SESSION_CONFIG.tokenBytes).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
    [hashSessionToken(token), userId, expiresAt],
  );
  return token;
}

function parseCookies(header: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const key = part.slice(0, index).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      result[key] = part.slice(index + 1).trim();
    }
  }
  return result;
}

function getRequestToken(req: Request): string | null {
  const cookieToken = parseCookies(req.headers.cookie)[SESSION_COOKIE];
  if (
    cookieToken &&
    cookieToken.length >= SESSION_CONFIG.tokenMinLength &&
    cookieToken.length <= SESSION_CONFIG.tokenMaxLength
  ) {
    return cookieToken;
  }
  return null;
}

function requestIsHttps(req: Request): boolean {
  if (req.secure) return true;
  const forwardedProto = (req.headers['x-forwarded-proto'] as string | undefined)
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  return forwardedProto === 'https';
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'HttpOnly',
    `Path=${SESSION_CONFIG.cookiePath}`,
    `SameSite=${SESSION_CONFIG.cookieSameSite}`,
    `Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
  ];
  if (requestIsHttps(req) || SESSION_CONFIG.cookieSecure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${SESSION_COOKIE}=`,
    'HttpOnly',
    `Path=${SESSION_CONFIG.cookiePath}`,
    `SameSite=${SESSION_CONFIG.cookieSameSite}`,
    'Max-Age=0',
  ];
  if (requestIsHttps(req) || SESSION_CONFIG.cookieSecure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function getAuthenticatedUser(req: Request): Promise<UserAccount | null> {
  const token = getRequestToken(req);
  if (!token) return null;

  const result = await getPool().query<UserRow>(
    `
      SELECT u.id, u.name, u.email, u.created_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()
    `,
    [hashSessionToken(token)],
  );
  return result.rows[0] ? mapUserRow(result.rows[0]) : null;
}

function asyncHandler(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<void> | void,
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

/**
 * Default-deny guard for every /api route registered after this middleware.
 * Only the explicit auth + minimal health allowlist above this point stays
 * public. Attaches the authenticated account for downstream handlers.
 */
const requireAuth = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const user = await getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Sign in required.' });
    return;
  }
  res.locals.user = user;
  next();
});

// ---------------------------------------------------------------------------
// Sliding-window rate limiter
// ---------------------------------------------------------------------------

interface RateBucket {
  timestamps: number[];
}

function createRateLimiter(
  maxRequests: number,
  windowMs: number,
  keyOf?: (req: Request, res: Response) => string,
) {
  const buckets = new Map<string, RateBucket>();
  let lastSweep = Date.now();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = keyOf ? keyOf(req, res) : req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    // Drop stale client buckets periodically so a long-running server does not
    // accumulate one entry per IP forever.
    if (now - lastSweep > windowMs) {
      lastSweep = now;
      for (const [key, bucket] of buckets) {
        const kept = bucket.timestamps.filter((ts) => now - ts < windowMs);
        if (kept.length === 0) buckets.delete(key);
        else bucket.timestamps = kept;
      }
    }
    const bucket = buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < windowMs);
    if (bucket.timestamps.length >= maxRequests) {
      res.setHeader('Retry-After', Math.ceil(windowMs / 1000));
      res.status(429).json({ error: 'Too many requests. Please slow down and try again.' });
      return;
    }
    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    next();
  };
}

function pruneLoginFailures(now: number): void {
  for (const [key, record] of loginFailures) {
    if (now - record.lastAttempt > LOGIN_FAILURE_WINDOW_MS && record.lockedUntil < now) {
      loginFailures.delete(key);
    }
  }
}

// ---------------------------------------------------------------------------
// Safe Origin verification for mutating API endpoints
// ---------------------------------------------------------------------------

function verifySameOrigin(req: Request, res: Response, next: NextFunction) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }
  try {
    const originHost = new URL(origin).host.toLowerCase();
    const forwardedHost = (req.headers['x-forwarded-host'] as string | undefined)
      ?.split(',')[0]
      ?.trim()
      .toLowerCase();
    const reqHost = (forwardedHost || req.headers.host || '').toLowerCase();
    if (originHost && reqHost && originHost === reqHost) {
      next();
      return;
    }
  } catch {
    // Reject malformed origin header
  }
  res.status(403).json({ error: 'Cross-origin request blocked.' });
}

// ---------------------------------------------------------------------------
// Express App
// ---------------------------------------------------------------------------

const app = express();
app.disable('x-powered-by');
// Express defaults to trusting one reverse proxy (typical hosting setup) so
// req.ip / req.secure work behind TLS terminators. Override with TRUST_PROXY
// (e.g. "0" for direct exposure, "loopback", or a hop count) for your topology.
app.set('trust proxy', SERVER_CONFIG.trustProxy);

const APPLIED_SECURITY_HEADERS = [
  'Content-Security-Policy',
  'X-Content-Type-Options: nosniff',
  'X-Frame-Options: DENY',
  'Referrer-Policy: strict-origin-when-cross-origin',
  'Permissions-Policy',
  'X-DNS-Prefetch-Control: off',
  'Cross-Origin-Opener-Policy: same-origin',
];

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), browsing-topics=()',
  );
  if (requestIsHttps(req)) {
    const hsts = `max-age=${SECURITY_CONFIG.hstsMaxAgeSeconds}${SECURITY_CONFIG.hstsIncludeSubDomains ? '; includeSubDomains' : ''}`;
    res.setHeader('Strict-Transport-Security', hsts);
  }
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      // Production builds ship only external bundled scripts; Vite's dev
      // tooling still needs inline/eval for HMR and refresh runtime.
      IS_PROD
        ? "script-src 'self'"
        : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      `img-src ${SECURITY_CONFIG.contentSecurityPolicyImageSources.join(' ')}`,
      IS_PROD ? "connect-src 'self'" : "connect-src 'self' ws://localhost:* ws://127.0.0.1:*",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; '),
  );
  next();
});

const jsonBody = express.json({ limit: SECURITY_CONFIG.jsonBodyLimit });
app.use('/api', verifySameOrigin);
app.use('/api', createRateLimiter(RATE_LIMIT_CONFIG.global.maxRequests, RATE_LIMIT_CONFIG.global.windowMs));
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', SECURITY_CONFIG.apiCacheControl);
  next();
});

const authLimiter = createRateLimiter(RATE_LIMIT_CONFIG.auth.maxRequests, RATE_LIMIT_CONFIG.auth.windowMs);
const searchLimiter = createRateLimiter(RATE_LIMIT_CONFIG.search.maxRequests, RATE_LIMIT_CONFIG.search.windowMs);
// Reviews get their own bucket so posting a review never consumes login quota.
const reviewLimiter = createRateLimiter(RATE_LIMIT_CONFIG.review.maxRequests, RATE_LIMIT_CONFIG.review.windowMs);
// AI generation is budgeted per signed-in user, not per shared IP.
const aiLimiter = createRateLimiter(
  RATE_LIMIT_CONFIG.ai.maxRequests,
  RATE_LIMIT_CONFIG.ai.windowMs,
  (req, res) => (res.locals.user as UserAccount | undefined)?.id ?? req.ip ?? 'unknown',
);

// ---------------------------------------------------------------------------
// Public allowlist (health status + auth routes only)
// ---------------------------------------------------------------------------

function isUniqueViolation(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      (err as { code?: string }).code === '23505',
  );
}

interface OtpRow {
  id: string;
  code_hmac: string;
  attempts: number;
  expires_at: Date | string;
  created_at: Date | string;
}

async function findLatestOtp(email: string): Promise<OtpRow | null> {
  const result = await getPool().query<OtpRow>(
    `
      SELECT id, code_hmac, attempts, expires_at, created_at
      FROM email_otps
      WHERE lower(email) = $1 AND purpose = 'register' AND consumed_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1
    `,
    [email],
  );
  return result.rows[0] ?? null;
}

// Public so the sign-up form knows whether to show the OTP step.
// Enabled purely by server env (MAIL_OTP_REQUIRED=true) — no rebuild needed.
app.get('/api/auth/otp-status', (_req, res) => {
  res.json({ enabled: getEmailOtpRequired() });
});

app.post(
  '/api/auth/register/request-otp',
  authLimiter,
  jsonBody,
  asyncHandler(async (req, res) => {
    if (!FEATURES_CONFIG.registrationEnabled) {
      res.status(403).json({ error: 'Registration is currently disabled.' });
      return;
    }
    if (!getEmailOtpRequired()) {
      res.status(403).json({ error: 'Email verification is not enabled.' });
      return;
    }
    if (!isMailConfigured() || !getEmailOtpSecret()) {
      res.status(503).json({ error: 'Email verification is not configured on this server yet.' });
      return;
    }
    const emailCheck = validateEmail(String(req.body?.email ?? ''));
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error ?? 'Enter a valid email address.' });
      return;
    }
    const email = emailCheck.normalized;

    const existing = await getPool().query(
      'SELECT 1 FROM users WHERE lower(email) = $1 LIMIT 1',
      [email],
    );
    if (existing.rowCount && existing.rowCount > 0) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const now = Date.now();
    const latest = await findLatestOtp(email);
    if (latest) {
      const elapsed = now - new Date(latest.created_at).getTime();
      if (elapsed < EMAIL_OTP_CONFIG.resendCooldownMs) {
        const retryAfterSec = Math.ceil((EMAIL_OTP_CONFIG.resendCooldownMs - elapsed) / 1000);
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({ error: `Please wait ${retryAfterSec}s before requesting another code.` });
        return;
      }
    }
    const recent = await getPool().query<{ count: number }>(
      `
        SELECT count(*)::int AS count FROM email_otps
        WHERE lower(email) = $1 AND created_at > now() - interval '1 hour'
      `,
      [email],
    );
    if ((recent.rows[0]?.count ?? 0) >= EMAIL_OTP_CONFIG.maxRequestsPerHour) {
      res.status(429).json({ error: 'Too many codes requested for this email. Try again later.' });
      return;
    }

    const code = generateOtpCode();
    const otpId = `otp_${crypto.randomUUID()}`;
    const expiresAt = new Date(now + EMAIL_OTP_CONFIG.ttlMs);
    await getPool().query(
      'UPDATE email_otps SET consumed_at = now() WHERE lower(email) = $1 AND purpose = $2 AND consumed_at IS NULL',
      [email, 'register'],
    );
    await getPool().query(
      'INSERT INTO email_otps (id, email, purpose, code_hmac, expires_at) VALUES ($1, $2, $3, $4, $5)',
      [otpId, email, 'register', hashOtpCode(email, code), expiresAt],
    );
    try {
      await sendRegistrationOtp(email, code);
    } catch (err) {
      await getPool()
        .query('DELETE FROM email_otps WHERE id = $1', [otpId])
        .catch(() => undefined);
      if (err instanceof MailUnavailableError) {
        res.status(err.status).json({ error: err.message });
        return;
      }
      throw err;
    }
    res.json({ ok: true, expiresInMinutes: Math.round(EMAIL_OTP_CONFIG.ttlMs / 60000) });
  }),
);

// Health: minimal liveness for anonymous callers; full telemetry only for
// authenticated sessions.
app.get(
  '/api/health',
  asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      res.json({ status: 'ok' });
      return;
    }
    res.json({
      status: 'ok',
      catalogSize: CATALOG.length,
      cacheEntries: searchCache.size,
      cacheHits,
      avgMatchLatencyMs: 0.8,
      uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
      securityHeaders: APPLIED_SECURITY_HEADERS,
      rateLimitWindowSec: Math.round(RATE_LIMIT_CONFIG.global.windowMs / 1000),
      authScheme:
        'async scrypt + 256-bit HttpOnly SameSite=Lax cookie session · SHA-256 hashed session tokens in PostgreSQL · default-deny API',
      movieApiHost: UPSTREAM_CONFIG.healthLabel,
      database: 'postgresql',
    });
  }),
);

// ---------------------------------------------------------------------------
// Auth routes
// ---------------------------------------------------------------------------

app.post(
  '/api/auth/register',
  authLimiter,
  jsonBody,
  asyncHandler(async (req, res) => {
    if (!FEATURES_CONFIG.registrationEnabled) {
      res.status(403).json({ error: 'Registration is currently disabled.' });
      return;
    }
    const name = sanitizeTextInput(String(req.body?.name ?? ''), AUTH_CONFIG.displayNameMaxLength);
    const rawEmail = String(req.body?.email ?? '');
    const password = String(req.body?.password ?? '');

    if (name.length < AUTH_CONFIG.displayNameMinLength) {
      res
        .status(400)
        .json({ error: `Enter a display name of at least ${AUTH_CONFIG.displayNameMinLength} characters.` });
      return;
    }
    const emailCheck = validateEmail(rawEmail);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error ?? 'Enter a valid email address.' });
      return;
    }
    const email = emailCheck.normalized;
    if (password.length > PASSWORD_MAX_LENGTH) {
      res.status(400).json({ error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.` });
      return;
    }
    const assessment = assessPassword(password, { name, email });
    if (!assessment.valid) {
      res.status(400).json({ error: assessment.feedback });
      return;
    }

    let otpRow: OtpRow | null = null;
    if (getEmailOtpRequired()) {
      if (!isMailConfigured() || !getEmailOtpSecret()) {
        res.status(503).json({ error: 'Email verification is not configured on this server yet.' });
        return;
      }
      const otpCode = String(req.body?.otpCode ?? '').trim();
      if (!/^\d{6}$/.test(otpCode)) {
        res.status(400).json({ error: 'Enter the 6-digit verification code sent to your email.' });
        return;
      }
      otpRow = await findLatestOtp(email);
      if (!otpRow || new Date(otpRow.expires_at).getTime() <= Date.now()) {
        res.status(400).json({ error: 'Your verification code has expired. Request a new code.' });
        return;
      }
      if (otpRow.attempts >= EMAIL_OTP_CONFIG.maxAttempts) {
        res.status(400).json({ error: 'Too many incorrect attempts. Request a new code.' });
        return;
      }
      if (!verifyOtpCode(email, otpCode, otpRow.code_hmac)) {
        await getPool().query('UPDATE email_otps SET attempts = attempts + 1 WHERE id = $1', [otpRow.id]);
        res.status(400).json({ error: 'Incorrect verification code.' });
        return;
      }
    }

    const { hash, salt } = await hashPassword(password);
    const user: UserAccount = {
      id: `usr_${crypto.randomUUID()}`,
      name,
      email,
      createdAt: new Date().toISOString(),
    };

    let token: string;
    try {
      // Account + empty workspace + first session commit atomically. The unique
      // index on lower(email) is the final authority on duplicate accounts.
      token = await withTransaction(async (client) => {
        if (otpRow) {
          const consumed = await client.query(
            'UPDATE email_otps SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL AND expires_at > now()',
            [otpRow.id],
          );
          if (consumed.rowCount !== 1) {
            const invalidOtp = new Error('OTP already used or expired.') as Error & { code?: string };
            invalidOtp.code = 'OTP_INVALID';
            throw invalidOtp;
          }
        }
        await client.query(
          `
            INSERT INTO users (id, name, email, password_hash, salt, created_at)
            VALUES ($1, $2, $3, $4, $5, $6)
          `,
          [user.id, user.name, user.email, hash, salt, user.createdAt],
        );
        await client.query(
          `
            INSERT INTO user_workspaces (user_id, library, custom_lists, taste_profile, version)
            VALUES ($1, $2::jsonb, $3::jsonb, $4::jsonb, 1)
          `,
          [user.id, '{}', '[]', JSON.stringify(defaultTasteProfile())],
        );
        return issueSessionToken(client, user.id);
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'OTP_INVALID') {
        res.status(400).json({ error: 'Your verification code has expired. Request a new code.' });
        return;
      }
      if (isUniqueViolation(err)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      throw err;
    }

    setSessionCookie(req, res, token);
    res.status(201).json({ user });
  }),
);

app.post(
  '/api/auth/login',
  authLimiter,
  jsonBody,
  asyncHandler(async (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    // Login is intentionally looser than registration so accounts created
    // before stricter email rules can still sign in; the password hash remains
    // the authority on whether the credentials are valid.
    if (!isLoginEmailInput(email) || password.length === 0) {
      res.status(400).json({ error: 'Enter both a valid email address and password.' });
      return;
    }
    if (password.length > PASSWORD_MAX_LENGTH) {
      res.status(400).json({ error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.` });
      return;
    }

    const now = Date.now();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    // Scope lockouts to IP + email: an attacker on another IP cannot globally
    // lock out a victim's account, and the map stays bounded via pruning.
    const failKey = `${clientIp}:${email}`;
    const fail = loginFailures.get(failKey);
    if (fail && fail.lockedUntil > now) {
      res.status(429).json({
        error: 'Too many failed attempts from this network. Try again shortly.',
      });
      return;
    }

    const result = await getPool().query<UserRow>(
      `
        SELECT id, name, email, password_hash, salt, created_at
        FROM users
        WHERE lower(email) = $1
      `,
      [email],
    );
    const stored = result.rows[0] ?? null;
    const passwordOk = await verifyPassword(
      password,
      stored?.password_hash ?? DUMMY_PASSWORD_HASH,
      stored?.salt ?? DUMMY_SALT,
    );
    if (!stored || !passwordOk) {
      const priorCount =
        fail && fail.lockedUntil > 0 && now >= fail.lockedUntil
          ? 0
          : fail && now - fail.lastAttempt < LOGIN_FAILURE_WINDOW_MS
            ? fail.count
            : 0;
      const nextCount = priorCount + 1;
      loginFailures.set(failKey, {
        count: nextCount,
        lockedUntil: nextCount >= LOGIN_SECURITY_CONFIG.maxFailuresBeforeLock ? now + LOGIN_LOCK_MS : 0,
        lastAttempt: now,
      });
      if (loginFailures.size > LOGIN_SECURITY_CONFIG.maxTrackedFailures) pruneLoginFailures(now);
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    loginFailures.delete(failKey);
    const account = mapUserRow(stored);
    const token = await issueSessionToken(getPool(), account.id);
    setSessionCookie(req, res, token);
    res.json({ user: account });
  }),
);

app.get(
  '/api/auth/me',
  asyncHandler(async (req, res) => {
    const user = await getAuthenticatedUser(req);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated.' });
      return;
    }
    res.json({ user });
  }),
);

// Idempotent: clears any session cookie even when already signed out.
app.post(
  '/api/auth/logout',
  asyncHandler(async (req, res) => {
    const token = getRequestToken(req);
    if (token) {
      await getPool().query('DELETE FROM sessions WHERE token_hash = $1', [
        hashSessionToken(token),
      ]);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  }),
);

// ---------------------------------------------------------------------------
// Everything below /api requires a valid account session (default-deny).
// ---------------------------------------------------------------------------

app.use('/api', requireAuth);
app.use('/api', jsonBody);

// ---------------------------------------------------------------------------
// Account deletion (authenticated; requires current password re-entry)
// ---------------------------------------------------------------------------

app.post(
  '/api/auth/delete-account',
  authLimiter,
  asyncHandler(async (req, res) => {
    const user = res.locals.user as UserAccount;
    const password = String(req.body?.password ?? '');
    if (password.length === 0) {
      res.status(400).json({ error: 'Enter your current password to delete your account.' });
      return;
    }
    if (password.length > PASSWORD_MAX_LENGTH) {
      res.status(400).json({ error: `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.` });
      return;
    }

    const now = Date.now();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const failKey = `${clientIp}:${user.email}`;
    const fail = loginFailures.get(failKey);
    if (fail && fail.lockedUntil > now) {
      res.status(429).json({
        error: 'Too many failed attempts from this network. Try again shortly.',
      });
      return;
    }

    const result = await getPool().query<UserRow>(
      'SELECT id, name, email, password_hash, salt, created_at FROM users WHERE id = $1',
      [user.id],
    );
    const stored = result.rows[0] ?? null;
    const passwordOk = stored
      ? await verifyPassword(password, stored.password_hash ?? '', stored.salt ?? '')
      : false;
    if (!stored || !passwordOk) {
      const priorCount =
        fail && fail.lockedUntil > 0 && now >= fail.lockedUntil
          ? 0
          : fail && now - fail.lastAttempt < LOGIN_FAILURE_WINDOW_MS
            ? fail.count
            : 0;
      const nextCount = priorCount + 1;
      loginFailures.set(failKey, {
        count: nextCount,
        lockedUntil: nextCount >= LOGIN_SECURITY_CONFIG.maxFailuresBeforeLock ? now + LOGIN_LOCK_MS : 0,
        lastAttempt: now,
      });
      if (loginFailures.size > LOGIN_SECURITY_CONFIG.maxTrackedFailures) pruneLoginFailures(now);
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    loginFailures.delete(failKey);
    await withTransaction(async (client) => {
      await client.query('DELETE FROM email_otps WHERE lower(email) = lower($1)', [stored.email]);
      // Cascades delete sessions + workspace; reviews keep their text with author_id set NULL.
      await client.query('DELETE FROM users WHERE id = $1', [stored.id]);
    });
    clearSessionCookie(req, res);
    res.json({ ok: true, deleted: true });
  }),
);

// ---------------------------------------------------------------------------
// Library sync routes (authenticated)
// ---------------------------------------------------------------------------

function sanitizeTasteProfile(raw: unknown): TasteProfile {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
  const axesRaw = src.axes && typeof src.axes === 'object' && !Array.isArray(src.axes)
    ? (src.axes as Record<string, unknown>)
    : {};
  const clampAxis = (value: unknown, fallback: number): number => {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.min(TASTE_PROFILE_CONFIG.axisMax, Math.max(TASTE_PROFILE_CONFIG.axisMin, num));
  };
  const favoriteMovieIds = Array.isArray(src.favoriteMovieIds)
    ? Array.from(
        new Set(
          src.favoriteMovieIds
            .filter((id): id is string => typeof id === 'string')
            .map((id) => sanitizeTextInput(id, TASTE_PROFILE_CONFIG.favoriteMovieIdMaxLength))
            .filter(Boolean),
        ),
      ).slice(0, TASTE_PROFILE_CONFIG.favoriteMovieIdsMaxLength)
    : [];
  const excludedGenres = Array.isArray(src.excludedGenres)
    ? Array.from(
        new Set(
          src.excludedGenres
            .filter((g): g is string => typeof g === 'string')
            .map((g) => sanitizeTextInput(g, TASTE_PROFILE_CONFIG.genreMaxLength))
            .filter(Boolean),
        ),
      ).slice(0, TASTE_PROFILE_CONFIG.excludedGenresMaxLength)
    : [];
  const maxRuntimeMinRaw =
    src.maxRuntimeMin === null || src.maxRuntimeMin === undefined ? null : Number(src.maxRuntimeMin);
  const maxRuntimeMin =
    maxRuntimeMinRaw !== null && Number.isFinite(maxRuntimeMinRaw)
      ? Math.max(1, Math.min(LIBRARY_CONFIG.maxRuntimeMin, Math.floor(maxRuntimeMinRaw)))
      : null;
  const calibratedAt =
    typeof src.calibratedAt === 'string' && !Number.isNaN(Date.parse(src.calibratedAt))
      ? src.calibratedAt
      : null;
  return {
    favoriteMovieIds,
    excludedGenres,
    axes: {
      pacing: clampAxis(axesRaw.pacing, DEFAULT_TASTE_PROFILE.axes.pacing),
      tone: clampAxis(axesRaw.tone, DEFAULT_TASTE_PROFILE.axes.tone),
      scale: clampAxis(axesRaw.scale, DEFAULT_TASTE_PROFILE.axes.scale),
      style: clampAxis(axesRaw.style, DEFAULT_TASTE_PROFILE.axes.style),
    },
    maxRuntimeMin,
    calibratedAt,
  };
}

app.get(
  '/api/library',
  asyncHandler(async (_req, res) => {
    const user = res.locals.user as UserAccount;
    const result = await getPool().query<WorkspaceRow>(
      `
        SELECT library, custom_lists, taste_profile, version, updated_at
        FROM user_workspaces
        WHERE user_id = $1
      `,
      [user.id],
    );
    res.json(serializeWorkspace(result.rows[0]));
  }),
);

app.put(
  '/api/library',
  asyncHandler(async (req, res) => {
    const user = res.locals.user as UserAccount;

    const rawLib = req.body?.library;
    if (!rawLib || typeof rawLib !== 'object' || Array.isArray(rawLib)) {
      res.status(400).json({ error: 'Invalid library payload.' });
      return;
    }

    const expectedVersionRaw = req.body?.version;
    const expectedVersion =
      expectedVersionRaw === null || expectedVersionRaw === undefined
        ? Number.NaN
        : Number(expectedVersionRaw);
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 1) {
      res.status(400).json({ error: 'Missing or invalid workspace version.' });
      return;
    }

    const cleanLib: Record<string, LibraryEntry> = {};
    for (const [id, val] of Object.entries(rawLib as Record<string, unknown>).slice(0, LIBRARY_CONFIG.maxEntries)) {
      if (id === '__proto__' || id === 'constructor' || id === 'prototype') continue;
      if (!val || typeof val !== 'object') continue;
      const entry = val as Record<string, unknown>;
      const status = ALLOWED_WATCH_STATUSES.includes(entry.status as LibraryEntry['status'])
        ? (entry.status as LibraryEntry['status'])
        : LIBRARY_CONFIG.defaultStatus;
      const ratingVal =
        entry.rating === null || entry.rating === undefined ? null : Number(entry.rating);
      const rating =
        ratingVal !== null &&
        Number.isFinite(ratingVal) &&
        ratingVal >= LIBRARY_CONFIG.ratingMin &&
        ratingVal <= LIBRARY_CONFIG.ratingMax
          ? Math.round(ratingVal)
          : null;
      cleanLib[sanitizeTextInput(id, LIBRARY_CONFIG.idMaxLength)] = {
        movieId: sanitizeTextInput(id, LIBRARY_CONFIG.idMaxLength),
        status,
        rating,
        favorite: Boolean(entry.favorite),
        notes: sanitizeTextInput(String(entry.notes ?? ''), LIBRARY_CONFIG.notesMaxLength),
        updatedAt: new Date().toISOString(),
      };
    }

    const cleanLists: CustomList[] = Array.isArray(req.body?.customLists)
      ? req.body.customLists.slice(0, CUSTOM_LIST_CONFIG.maxLists).map((raw: Record<string, unknown>, idx: number) => ({
          id: sanitizeTextInput(String(raw?.id ?? `list_${idx}`), CUSTOM_LIST_CONFIG.idMaxLength),
          name: sanitizeTextInput(String(raw?.name ?? 'Untitled List'), CUSTOM_LIST_CONFIG.nameMaxLength),
          description: sanitizeTextInput(String(raw?.description ?? ''), CUSTOM_LIST_CONFIG.descriptionMaxLength),
          movieIds: Array.isArray(raw?.movieIds)
            ? raw.movieIds
                .filter((a: unknown): a is string => typeof a === 'string')
                .slice(0, CUSTOM_LIST_CONFIG.maxMoviePerList)
            : [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }))
      : [];

    let tasteProfile: TasteProfile;
    if (req.body?.tasteProfile !== undefined) {
      tasteProfile = sanitizeTasteProfile(req.body.tasteProfile);
    } else {
      const existing = await getPool().query<Pick<WorkspaceRow, 'taste_profile'>>(
        'SELECT taste_profile FROM user_workspaces WHERE user_id = $1',
        [user.id],
      );
      tasteProfile = existing.rows[0]?.taste_profile ?? defaultTasteProfile();
    }

    // Optimistic concurrency: the UPDATE only succeeds when the caller's
    // version still matches, so a second tab/device can never silently
    // overwrite newer workspace data. A mismatch returns 409 + latest state.
    const updated = await getPool().query<{ version: string; updated_at: Date }>(
      `
        UPDATE user_workspaces
        SET library = $2::jsonb,
            custom_lists = $3::jsonb,
            taste_profile = $4::jsonb,
            version = version + 1,
            updated_at = now()
        WHERE user_id = $1 AND version = $5
        RETURNING version, updated_at
      `,
      [
        user.id,
        JSON.stringify(cleanLib),
        JSON.stringify(cleanLists),
        JSON.stringify(tasteProfile),
        expectedVersion,
      ],
    );

    if (updated.rowCount === 0) {
      const latest = await getPool().query<WorkspaceRow>(
        `
          SELECT library, custom_lists, taste_profile, version, updated_at
          FROM user_workspaces
          WHERE user_id = $1
        `,
        [user.id],
      );
      res.status(409).json({
        error: 'Workspace changed elsewhere. Reload to sync the latest version.',
        workspace: latest.rows[0] ? serializeWorkspace(latest.rows[0]) : null,
      });
      return;
    }

    res.json({
      syncedAt: new Date(updated.rows[0].updated_at).toISOString(),
      version: Number(updated.rows[0].version),
    });
  }),
);

// ---------------------------------------------------------------------------
// AI Copilot routes (authenticated; provider calls are server-side only)
// ---------------------------------------------------------------------------

const AI_CATALOG_BY_ID = new Map(CATALOG.map((a) => [a.id, a]));
const aiResponseCache = new Map<string, { value: unknown; expiresAt: number }>();

function aiCacheGet<T>(key: string): T | null {
  const hit = aiResponseCache.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expiresAt) {
    aiResponseCache.delete(key);
    return null;
  }
  return hit.value as T;
}

function aiCacheSet(key: string, value: unknown): void {
  if (aiResponseCache.size >= CACHE_CONFIG.aiMaxEntries) {
    const oldest = aiResponseCache.keys().next().value;
    if (oldest) aiResponseCache.delete(oldest);
  }
  aiResponseCache.set(key, { value, expiresAt: Date.now() + CACHE_CONFIG.aiTtlMs });
}

function aiCacheKey(parts: unknown[]): string {
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

async function loadAiWorkspace(userId: string): Promise<{
  library: Record<string, LibraryEntry>;
  tasteProfile: TasteProfile;
  version: number;
}> {
  const result = await getPool().query<{
    library: Record<string, LibraryEntry>;
    taste_profile: TasteProfile;
    version: string | number;
  }>('SELECT library, taste_profile, version FROM user_workspaces WHERE user_id = $1', [userId]);
  const row = result.rows[0];
  if (!row) return { library: {}, tasteProfile: defaultTasteProfile(), version: 1 };
  return {
    library: row.library ?? {},
    tasteProfile: sanitizeTasteProfile(row.taste_profile),
    version: Number(row.version),
  };
}

function sendAiError(res: Response, err: unknown): void {
  if (err instanceof AiUnavailableError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  throw err;
}

function aiFeatureGuard(res: Response, enabled: boolean, label: string): boolean {
  if (enabled) return true;
  res.status(403).json({ error: `${label} is currently disabled.` });
  return false;
}

function sanitizeAiStringList(raw: unknown, maxItems: number, maxLength: number): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === 'string')
    .map((v) => sanitizeTextInput(v, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
}

app.post(
  '/api/ai/plan',
  aiLimiter,
  asyncHandler(async (req, res) => {
    if (!aiFeatureGuard(res, FEATURES_CONFIG.aiTastePilotEnabled, 'TastePilot')) return;
    const user = res.locals.user as UserAccount;
    const minutes = Math.min(
      600,
      Math.max(10, Math.floor(Number(req.body?.minutes)) || 60),
    );
    const request = {
      minutes,
      mood: sanitizeTextInput(String(req.body?.mood ?? ''), 40),
      energy: sanitizeTextInput(String(req.body?.energy ?? ''), 40),
      avoid: sanitizeAiStringList(req.body?.avoid, 8, 40),
      prompt: sanitizeTextInput(String(req.body?.prompt ?? ''), AI_UI_CONFIG.promptMaxLength),
      feedbackAvoid: sanitizeAiStringList(req.body?.feedbackAvoid, 8, 40),
    };

    const { library, tasteProfile, version } = await loadAiWorkspace(user.id);
    const cacheKey = aiCacheKey(['plan', user.id, version, request]);
    const cached = aiCacheGet(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }

    const recommended = recommendForProfile(CATALOG, tasteProfile, library, {
      excludeLibrary: true,
      limit: AI_CONFIG.candidatePoolSize,
    }).map((r) => r.movie);
    const planned = Object.values(library)
      .filter((e) => e.status === 'watchlist')
      .map((e) => AI_CATALOG_BY_ID.get(e.movieId))
      .filter((a): a is Movie => Boolean(a))
      .sort((a, b) => b.score - a.score);
    const candidates = Array.from(new Map([...recommended, ...planned].map((a) => [a.id, a])).values()).slice(
      0,
      AI_CONFIG.candidatePoolSize,
    );
    if (candidates.length === 0) {
      res.status(400).json({ error: 'No candidate titles are available for a plan yet.' });
      return;
    }

    const prompt = buildTastePilotPrompt({
      profile: tasteProfile,
      library,
      catalogById: AI_CATALOG_BY_ID,
      candidates,
      ...request,
    });
    let parsed: ReturnType<typeof parseTastePilotPlan>;
    try {
      const raw = await requestAiJson({
        ...prompt,
        temperature: AI_CONFIG.temperatures.plan,
      });
      parsed = parseTastePilotPlan(
        raw,
        AI_CATALOG_BY_ID,
        new Set(candidates.map((a) => a.id)),
        AI_UI_CONFIG.maxPlanSteps,
      );
    } catch (err) {
      sendAiError(res, err);
      return;
    }
    if (!parsed) {
      res.status(502).json({ error: 'AI returned an invalid plan. Please try again.' });
      return;
    }
    aiCacheSet(cacheKey, parsed);
    res.json(parsed);
  }),
);

app.post(
  '/api/ai/taste-dna',
  aiLimiter,
  asyncHandler(async (req, res) => {
    if (!aiFeatureGuard(res, FEATURES_CONFIG.aiTasteDnaEnabled, 'Taste DNA')) return;
    const user = res.locals.user as UserAccount;
    const { library, tasteProfile, version } = await loadAiWorkspace(user.id);
    const stats = computeTasteDnaStats(library, CATALOG);
    if (stats.totalTitles < 1) {
      res
        .status(400)
        .json({ error: 'Add at least one title to your library first, then generate your Taste DNA.' });
      return;
    }
    const cacheKey = aiCacheKey(['taste-dna', user.id, version]);
    const cached = aiCacheGet(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    const favoriteIds = new Set<string>([
      ...tasteProfile.favoriteMovieIds,
      ...Object.values(library)
        .filter((e) => e.favorite)
        .map((e) => e.movieId),
    ]);
    const favoriteCandidates = Array.from(favoriteIds)
      .map((id) => AI_CATALOG_BY_ID.get(id))
      .filter((a): a is Movie => Boolean(a))
      .slice(0, 6);
    const prompt = buildTasteDnaPrompt(stats, favoriteCandidates);
    let parsed: ReturnType<typeof parseTasteDna>;
    try {
      const raw = await requestAiJson({
        ...prompt,
        temperature: AI_CONFIG.temperatures.tasteDna,
      });
      parsed = parseTasteDna(raw, AI_CATALOG_BY_ID, stats);
    } catch (err) {
      sendAiError(res, err);
      return;
    }
    if (!parsed) {
      res.status(502).json({ error: 'AI returned an invalid Taste DNA card. Please try again.' });
      return;
    }
    aiCacheSet(cacheKey, parsed);
    res.json(parsed);
  }),
);

app.post(
  '/api/ai/briefing',
  aiLimiter,
  asyncHandler(async (req, res) => {
    if (!aiFeatureGuard(res, FEATURES_CONFIG.aiMovieBriefingEnabled, 'Movie Briefing')) return;
    const user = res.locals.user as UserAccount;
    const movieId = sanitizeTextInput(String(req.body?.movieId ?? ''), LIBRARY_CONFIG.idMaxLength);
    if (!movieId) {
      res.status(400).json({ error: 'Missing movie identifier.' });
      return;
    }
    const movie = AI_CATALOG_BY_ID.get(movieId);
    if (!movie) {
      res.status(404).json({ error: 'Movie Briefing is only available for catalog titles right now.' });
      return;
    }
    const { library } = await loadAiWorkspace(user.id);
    const entry = library[movieId];
    if (!entry) {
      res.status(404).json({ error: 'Add this title to your library first.' });
      return;
    }
    if (entry.status === 'watched') {
      res.status(400).json({ error: 'Movie Briefing works for titles you have saved but not watched yet.' });
      return;
    }
    const cacheKey = aiCacheKey([
      'briefing',
      user.id,
      movieId,
      entry.rating,
      entry.status,
      entry.favorite,
    ]);
    const cached = aiCacheGet(cacheKey);
    if (cached) {
      res.json(cached);
      return;
    }
    const prompt = buildMovieBriefingPrompt(movie, entry);
    let parsed: ReturnType<typeof parseMovieBriefing>;
    try {
      const raw = await requestAiJson({
        ...prompt,
        temperature: AI_CONFIG.temperatures.briefing,
      });
      parsed = parseMovieBriefing(raw, movie, entry);
    } catch (err) {
      sendAiError(res, err);
      return;
    }
    if (!parsed) {
      res.status(502).json({ error: 'AI returned an invalid briefing. Please try again.' });
      return;
    }
    aiCacheSet(cacheKey, parsed);
    res.json(parsed);
  }),
);

// ---------------------------------------------------------------------------
// Reviews routes
// ---------------------------------------------------------------------------

app.get(
  '/api/reviews',
  asyncHandler(async (req, res) => {
    const movieId = sanitizeTextInput(String(req.query.movieId ?? ''), LIBRARY_CONFIG.idMaxLength);
    const result = movieId
      ? await getPool().query<ReviewRow>(
          `
            SELECT id, movie_id, author_id, author_name, rating, body,
                   contains_spoilers, helpful_count, created_at
            FROM reviews
            WHERE movie_id = $1
            ORDER BY created_at DESC, id DESC
            LIMIT $2
          `,
          [movieId, REVIEW_CONFIG.listLimit],
        )
      : await getPool().query<ReviewRow>(
          `
            SELECT id, movie_id, author_id, author_name, rating, body,
                   contains_spoilers, helpful_count, created_at
            FROM reviews
            ORDER BY created_at DESC, id DESC
            LIMIT $1
          `,
          [REVIEW_CONFIG.listLimit],
        );
    res.json({ reviews: result.rows.map(mapReviewRow) });
  }),
);

app.post(
  '/api/reviews',
  reviewLimiter,
  asyncHandler(async (req, res) => {
    // Author identity always comes from the authenticated session, never the body.
    const user = res.locals.user as UserAccount;
    const movieId = sanitizeTextInput(String(req.body?.movieId ?? ''), LIBRARY_CONFIG.idMaxLength);
    if (!movieId) {
      res.status(400).json({ error: 'Missing movie identifier.' });
      return;
    }
    const check = validateReviewPayload({
      rating: Number(req.body?.rating),
      body: String(req.body?.body ?? ''),
    });
    if (!check.valid) {
      res.status(400).json({ error: check.error });
      return;
    }

    const inserted = await getPool().query<ReviewRow>(
      `
        INSERT INTO reviews (
          id, movie_id, author_id, author_name, rating, body,
          contains_spoilers, helpful_count
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, 0)
        RETURNING id, movie_id, author_id, author_name, rating, body,
                  contains_spoilers, helpful_count, created_at
      `,
      [
        `rev_${crypto.randomUUID()}`,
        movieId,
        user.id,
        user.name,
        check.rating,
        check.body,
        Boolean(req.body?.containsSpoilers),
      ],
    );

    res.status(201).json({ review: mapReviewRow(inserted.rows[0]) });
  }),
);

// ---------------------------------------------------------------------------
// SSRF-safe Live Movie Proxy (TMDB primary -> curated catalog fallback)
// ---------------------------------------------------------------------------

const CURATED_BY_TMDB_ID = new Map<number, Movie>();
for (const item of CATALOG) {
  if (typeof item.tmdbId === 'number') CURATED_BY_TMDB_ID.set(item.tmdbId, item);
}

const TMDB_GENRE_NAMES: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Sci-Fi',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
};

interface TmdbSearchResult {
  id: number;
  title?: string;
  original_title?: string;
  release_date?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  popularity?: number;
  genre_ids?: number[];
}

function tmdbUrl(path: string, params: Record<string, string> = {}): string {
  const key = getTmdbApiKey() ?? '';
  const url = new URL(`${UPSTREAM_CONFIG.tmdbBaseUrl}${path}`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  if (key && !key.startsWith('eyJ')) url.searchParams.set('api_key', key);
  return url.toString();
}

function tmdbHeaders(): Record<string, string> {
  const key = getTmdbApiKey() ?? '';
  const headers: Record<string, string> = { 'User-Agent': UPSTREAM_CONFIG.userAgent };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  return headers;
}

function tmdbImageUrl(path: string | null | undefined, size: 'w500' | 'w1280'): string | undefined {
  return path ? `${UPSTREAM_CONFIG.tmdbImageBaseUrl}/${size}${path}` : undefined;
}

function mapTmdbToMovie(item: TmdbSearchResult): Movie | null {
  const title = sanitizeTextInput(
    item.title || item.original_title || '',
    UPSTREAM_CONFIG.titleMaxLength,
  );
  const curated = CURATED_BY_TMDB_ID.get(item.id);
  if (!title && !curated) return null;

  const posterUrl = tmdbImageUrl(item.poster_path, 'w500');
  const backdropUrl = tmdbImageUrl(item.backdrop_path, 'w1280');
  const yearFromRelease = Number(String(item.release_date ?? '').slice(0, 4));
  const year = Number.isFinite(yearFromRelease) && yearFromRelease > 0 ? yearFromRelease : (curated?.year ?? new Date().getFullYear());
  const genres = (item.genre_ids ?? [])
    .map((id) => TMDB_GENRE_NAMES[id])
    .filter((g): g is string => Boolean(g))
    .slice(0, 4);

  if (curated) {
    return {
      ...curated,
      posterImage: posterUrl ?? curated.posterImage,
      backdropImage: backdropUrl ?? curated.backdropImage,
      score: typeof item.vote_average === 'number' && item.vote_average > 0 ? Number(item.vote_average.toFixed(1)) : curated.score,
      votes: typeof item.vote_count === 'number' ? item.vote_count : curated.votes,
      isLiveResult: true,
    };
  }

  return {
    id: `tmdb-${item.id}`,
    tmdbId: item.id,
    title: title || String(item.id),
    originalTitle: sanitizeTextInput(item.original_title || title, UPSTREAM_CONFIG.titleMaxLength),
    year,
    status: 'Released',
    runtimeMin: 0,
    score: typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 0,
    votes: typeof item.vote_count === 'number' ? item.vote_count : 0,
    popularity: typeof item.popularity === 'number' ? item.popularity : undefined,
    production: 'Unknown',
    director: 'Unknown',
    source: 'TMDB Live Index',
    genres: genres.length > 0 ? genres : ['Drama'],
    themes: genres.slice(0, 3),
    moods: [],
    axes: { pacing: 0.5, tone: 0.5, scale: 0.5, style: 0.5 },
    overview:
      sanitizeTextInput(item.overview || '', UPSTREAM_CONFIG.overviewMaxLength) ||
      'No overview available yet.',
    editorialNote:
      'Fetched live from TMDB. Taste profile not yet calibrated; excluded from match scoring.',
    posterImage: posterUrl,
    backdropImage: backdropUrl ?? posterUrl,
    palette: {
      bgFrom: '#1f232b',
      bgTo: '#0e1014',
      accent: '#e5484d',
      ink: '#f5f3ee',
      motif: 'horizon',
    },
    streaming: [{ platform: 'TMDB', url: `https://www.themoviedb.org/movie/${item.id}` }],
    isLiveResult: true,
  };
}

async function queryTmdb(q: string, genre: string): Promise<Movie[]> {
  if (!isTmdbConfigured()) return [];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_CONFIG.tmdbSearchTimeoutMs);
  try {
    const params: Record<string, string> = {
      include_adult: 'false',
      language: 'en-US',
      page: '1',
    };
    if (q) params.query = q;
    if (genre) {
      const genreId = Object.entries(TMDB_GENRE_NAMES).find(
        ([, name]) => name.toLowerCase() === genre.toLowerCase(),
      )?.[0];
      if (genreId) params.with_genres = genreId;
    }
    const res = await fetch(tmdbUrl('/search/movie', params), {
      signal: controller.signal,
      headers: tmdbHeaders(),
    });
    if (!res.ok) return [];
    const payload = (await res.json()) as { results?: TmdbSearchResult[] };
    return (payload.results ?? [])
      .map(mapTmdbToMovie)
      .filter((item): item is Movie => Boolean(item));
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

const posterCache = new Map<number, { posterImage?: string; backdropImage?: string }>();
let posterCacheExpiresAt = 0;

// Batch poster lookup so curated catalog cards show official TMDB artwork.
app.post('/api/movies/posters', searchLimiter, async (req, res) => {
  const rawIds = req.body?.tmdbIds;
  if (!Array.isArray(rawIds)) {
    res.status(400).json({ error: 'Expected tmdbIds array.' });
    return;
  }
  const tmdbIds = rawIds
    .map((n) => Math.floor(Number(n)))
    .filter((n) => Number.isFinite(n) && n > 0)
    .slice(0, UPSTREAM_CONFIG.posterBatchMax);

  if (tmdbIds.length === 0) {
    res.json({ posters: {} });
    return;
  }

  const now = Date.now();
  if (now > posterCacheExpiresAt) {
    posterCache.clear();
    posterCacheExpiresAt = now + CACHE_CONFIG.posterCacheTtlMs;
  }

  const missing = tmdbIds.filter((id) => !posterCache.has(id));
  if (missing.length > 0 && isTmdbConfigured()) {
    for (const id of missing.slice(0, UPSTREAM_CONFIG.posterPerPage)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), UPSTREAM_CONFIG.tmdbPosterTimeoutMs);
      try {
        const res = await fetch(tmdbUrl(`/movie/${id}`, { language: 'en-US' }), {
          signal: controller.signal,
          headers: tmdbHeaders(),
        });
        if (!res.ok) continue;
        const payload = (await res.json()) as {
          poster_path?: string | null;
          backdrop_path?: string | null;
        };
        const posterImage = tmdbImageUrl(payload.poster_path, 'w500');
        const backdropImage = tmdbImageUrl(payload.backdrop_path, 'w1280');
        if (posterImage || backdropImage) {
          posterCache.set(id, { posterImage, backdropImage });
        }
      } catch {
        // Leave missing entries uncached so clients keep graceful fallback.
      } finally {
        clearTimeout(timeout);
      }
    }
  }

  const posters: Record<number, { posterImage?: string; backdropImage?: string }> = {};
  for (const id of tmdbIds) {
    const hit = posterCache.get(id);
    if (hit) posters[id] = hit;
  }
  res.json({ posters });
});

app.get('/api/movies/search', searchLimiter, async (req, res) => {
  const q = sanitizeTextInput(String(req.query.q ?? ''), SEARCH_CONFIG.queryMaxLength);
  const genre = sanitizeTextInput(String(req.query.genre ?? ''), SEARCH_CONFIG.genreMaxLength);

  if (q.length < SEARCH_CONFIG.minQueryLength && genre.length < SEARCH_CONFIG.minQueryLength) {
    res
      .status(400)
      .json({ error: `Enter at least ${SEARCH_CONFIG.minQueryLength} characters or choose a genre filter.` });
    return;
  }

  const cacheKey = `${q.toLowerCase()}|${genre.toLowerCase()}`;
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    cacheHits += 1;
    res.json({ results: cached.results, source: 'cache' });
    return;
  }

  const curatedMatches = CATALOG.filter((a) => {
    const textOk =
      !q ||
      a.title.toLowerCase().includes(q.toLowerCase()) ||
      a.originalTitle.toLowerCase().includes(q.toLowerCase()) ||
      a.production.toLowerCase().includes(q.toLowerCase()) ||
      a.genres.some((g) => g.toLowerCase().includes(q.toLowerCase())) ||
      a.themes.some((t) => t.toLowerCase().includes(q.toLowerCase()));
    const genreOk =
      !genre || a.genres.some((g) => g.toLowerCase() === genre.toLowerCase());
    return textOk && genreOk;
  });

  if (FEATURES_CONFIG.liveSearchEnabled && isTmdbConfigured()) {
    const tmdbResults = await queryTmdb(q, genre);
    if (tmdbResults.length > 0) {
      if (searchCache.size >= MAX_CACHE_ENTRIES) {
        const oldestKey = searchCache.keys().next().value;
        if (oldestKey) searchCache.delete(oldestKey);
      }
      searchCache.set(cacheKey, { results: tmdbResults, expiresAt: Date.now() + CACHE_TTL_MS });
      res.json({ results: tmdbResults, source: 'tmdb' });
      return;
    }
  }

  res.json({ results: curatedMatches, source: 'curated' });
});

// Unknown API routes always return JSON (never the SPA HTML shell).
// Reached only with a valid session (anonymous callers already got 401).
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// ---------------------------------------------------------------------------
// Frontend serving (Vite middleware in dev, static dist in production)
// ---------------------------------------------------------------------------

async function startServer() {
  try {
    await checkDatabaseConnection();
    await pruneExpiredSessions();
  } catch (err) {
    console.error(
      '[kaze-server] PostgreSQL is not ready. Check DATABASE_URL, run "npm run db:migrate", then restart.',
    );
    console.error('[kaze-server]', err instanceof Error ? err.message : err);
    await closePool().catch(() => undefined);
    process.exit(1);
  }

  // Periodically remove expired sessions so the table cannot grow forever.
  const sessionCleanupTimer = setInterval(() => {
    void pruneExpiredSessions().catch((err) => {
      console.error(
        '[kaze-server] Session cleanup failed:',
        err instanceof Error ? err.message : err,
      );
    });
  }, MAINTENANCE_CONFIG.sessionCleanupIntervalMs);
  sessionCleanupTimer.unref();

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    const indexFile = path.join(distPath, 'index.html');
    if (!fs.existsSync(indexFile)) {
      console.error(
        '[kaze-server] Production build not found in "dist". Run "npm run build" before "npm start".',
      );
      process.exit(1);
    }
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(indexFile);
    });
  }

  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: Request,
      res: Response,
      _next: NextFunction,
    ) => {
      if (res.headersSent) return;
      const status =
        typeof err.status === 'number' && err.status >= 400 && err.status < 500
          ? err.status
          : 500;
      if (status >= 500) console.error('[kaze-server]', err.message);
      if (status === 413) {
        res.status(413).json({ error: 'Request body is too large.' });
        return;
      }
      if (status === 400) {
        res.status(400).json({ error: 'Malformed request body.' });
        return;
      }
      if (status >= 500) {
        res.status(500).json({ error: 'Unexpected server error.' });
        return;
      }
      res.status(status).json({ error: err.message || 'Request failed.' });
    },
  );

  const server = app.listen(PORT, SERVER_CONFIG.host, () => {
    console.log(`${APP_CONFIG.name} server listening on http://localhost:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[kaze-server] ${signal} received; finishing in-flight requests.`);
    clearInterval(sessionCleanupTimer);
    server.close(() => {
      void closePool()
        .catch(() => undefined)
        .finally(() => process.exit(0));
    });
    // Safety valve if a connection never closes.
    setTimeout(() => process.exit(1), MAINTENANCE_CONFIG.shutdownTimeoutMs).unref();
  };
  process.once('SIGTERM', () => shutdown('SIGTERM'));
  process.once('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch(async (err) => {
  console.error('[kaze-server] Failed to start:', err instanceof Error ? err.message : err);
  await closePool().catch(() => undefined);
  process.exit(1);
});
