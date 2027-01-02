import type { WatchStatus } from '../types/movie';

/**
 * FRONTEND + SHARED CONFIG — edit this file to change app behaviour everywhere.
 *
 * This is the single source of truth for every safe, browser-visible setting:
 * branding, auth/password policy, validation limits, library/review limits,
 * search debounce, storage keys, and feature toggles. The server imports the
 * same values, so one change updates the UI, API validation, and storage.
 *
 * Secrets (DATABASE_URL, passwords, PORT, ...) do NOT belong here — they live
 * in `.env` locally and in the host dashboard in production (see
 * `server/config.ts`).
 */

export const APP_CONFIG = {
  name: 'Kaze',
  tagline: 'Movie night, sorted by someone who gets your taste',
  title: 'Movie discovery for film lovers',
  description:
    'Hand-picked films, plain-English taste matching, and a library that remembers what you loved.',
  emailPlaceholder: 'you@gmail.com',
} as const;

export const FEATURES_CONFIG = {
  /** Server rejects registration and the UI hides the tab when false. */
  registrationEnabled: true,
  /** Server skips TMDB and returns curated results when false. */
  liveSearchEnabled: true,
  /** TastePilot AI watch-plan panel + POST /api/ai/plan. */
  aiTastePilotEnabled: true,
  /** AI Taste DNA card + POST /api/ai/taste-dna. */
  aiTasteDnaEnabled: true,
  /** Movie Briefing panel + POST /api/ai/briefing. */
  aiMovieBriefingEnabled: true,
} as const;

export const AI_UI_CONFIG = {
  promptMaxLength: 500,
  /** TastePilot time-bucket presets in minutes. */
  timeOptionsMinutes: [25, 60, 120, 300],
  maxPlanSteps: 3,
} as const;

export const ALLOWED_WATCH_STATUSES: WatchStatus[] = [
  'watching',
  'watchlist',
  'watched',
  'paused',
  'dropped',
];

export const AUTH_CONFIG = {
  displayNameMinLength: 2,
  displayNameMaxLength: 60,
  emailMaxLength: 254,
  emailLocalMaxLength: 64,
  emailDomainMaxLength: 253,
} as const;

export const EMAIL_CONFIG = {
  maxLength: AUTH_CONFIG.emailMaxLength,
  localMaxLength: AUTH_CONFIG.emailLocalMaxLength,
  domainMaxLength: AUTH_CONFIG.emailDomainMaxLength,
  reservedDomains: ['example.com', 'example.edu', 'example.net', 'example.org', 'localhost'],
  reservedSuffixes: ['.example', '.invalid', '.local', '.localhost', '.test'],
  // Common throwaway inbox providers. Registrations using these are rejected.
  disposableDomains: [
    '10minutemail.com',
    '20minutemail.com',
    'burnermail.io',
    'discard.email',
    'dispostable.com',
    'emailondeck.com',
    'fakeinbox.com',
    'getairmail.com',
    'getnada.com',
    'guerrillamail.com',
    'guerrillamail.net',
    'mail.tm',
    'mailcatch.com',
    'maildrop.cc',
    'mailinator.com',
    'mailnesia.com',
    'mintemail.com',
    'mohmal.com',
    'mytrashmail.com',
    'sharklasers.com',
    'spamgourmet.com',
    'temp-mail.org',
    'tempmail.com',
    'tempr.email',
    'throwawaymail.com',
    'trashmail.com',
    'yopmail.com',
  ],
} as const;

export const PASSWORD_CONFIG = {
  minLength: 10,
  maxLength: 200,
  /** Length at which a valid password is labelled "Very strong" instead of "Strong". */
  strongLength: 14,
  /** Name/email fragments shorter than this are ignored by the personal-info check. */
  personalTokenMinLength: 3,
  /** Same consecutive character this many times is treated as repetitive. */
  repetitiveRunLength: 4,
  requireUppercaseAndLowercase: true,
  requireNumber: true,
  requireSymbol: true,
  allowSpaces: false,
  blockCommonPasswords: true,
  blockPersonalInfo: true,
  commonPatterns: [
    'password',
    'passw0rd',
    'qwerty',
    'asdfgh',
    'zxcvbn',
    'letmein',
    'welcome',
    'admin',
    'iloveyou',
    'monkey',
    'dragon',
    'football',
    'baseball',
    'sunshine',
    'princess',
    'abc123',
    '123456',
    '654321',
    '000000',
    '111111',
    'access',
    'master',
    'shadow',
    'superman',
    'batman',
    'trustno1',
    'whatever',
  ],
} as const;

export const LIBRARY_CONFIG = {
  maxEntries: 200,
  idMaxLength: 64,
  /** Longest accepted movie runtime in minutes (profile runtime caps clamp to this). */
  maxRuntimeMin: 400,
  ratingMin: 1,
  ratingMax: 10,
  notesMaxLength: 600,
  defaultStatus: 'watchlist' as WatchStatus,
} as const;

export const CUSTOM_LIST_CONFIG = {
  maxLists: 25,
  maxMoviePerList: 100,
  nameMinLength: 2,
  nameMaxLength: 60,
  descriptionMaxLength: 200,
  idMaxLength: 48,
} as const;

export const TASTE_PROFILE_CONFIG = {
  favoriteMovieIdsMaxLength: 6,
  favoriteMovieIdMaxLength: 64,
  excludedGenresMaxLength: 30,
  genreMaxLength: 32,
  axisMin: 0,
  axisMax: 1,
} as const;

export const REVIEW_CONFIG = {
  ratingMin: 1,
  ratingMax: 10,
  bodyMinLength: 10,
  bodyMaxLength: 1200,
  authorNameMaxLength: 60,
  /** Reviews returned per movie by GET /api/reviews. */
  listLimit: 40,
} as const;

export const IMPORT_CONFIG = {
  maxFileSizeBytes: 512_000,
} as const;

export const SEARCH_CONFIG = {
  queryMaxLength: 80,
  genreMaxLength: 32,
  minQueryLength: 2,
  debounceMs: 380,
} as const;

export const COMPARE_CONFIG = {
  minFavorites: 3,
  maxFavorites: 5,
  bothLoveLimit: 4,
} as const;

export const RECOMMENDATION_CONFIG = {
  defaultLimit: 10,
  discoverLimit: 5,
  matcherLimit: 8,
  surpriseLimit: 5,
} as const;

export const STORAGE_CONFIG = {
  // Changing themeKey / version / prefix orphans previously saved browser data.
  themeKey: 'kaze_theme_v1',
  version: 'v1',
  userKeyPrefix: 'kaze_user',
  scopeMaxLength: 80,
  defaultTheme: 'dark',
} as const;

export const UI_CONFIG = {
  /** Delay before workspace changes sync to the server. */
  syncDebounceMs: 900,
  toastDurationMs: 3200,
} as const;
