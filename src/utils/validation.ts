import type { CustomList, LibraryEntry, WatchStatus } from '../types/movie';
import {
  ALLOWED_WATCH_STATUSES,
  CUSTOM_LIST_CONFIG,
  EMAIL_CONFIG,
  IMPORT_CONFIG,
  LIBRARY_CONFIG,
  PASSWORD_CONFIG,
  REVIEW_CONFIG,
} from '../config/app.config';

export { ALLOWED_WATCH_STATUSES };

export const EMAIL_MAX_LENGTH = EMAIL_CONFIG.maxLength;
export const EMAIL_LOCAL_MAX_LENGTH = EMAIL_CONFIG.localMaxLength;
export const PASSWORD_MIN_LENGTH = PASSWORD_CONFIG.minLength;
export const PASSWORD_MAX_LENGTH = PASSWORD_CONFIG.maxLength;

const EMAIL_LOCAL_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const DOMAIN_TLD_REGEX = /^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;

const RESERVED_EMAIL_DOMAINS = new Set<string>(EMAIL_CONFIG.reservedDomains);
const RESERVED_EMAIL_SUFFIXES: readonly string[] = EMAIL_CONFIG.reservedSuffixes;

// Common throwaway inbox providers. Registrations using these are rejected so
// accounts are tied to a durable address.
const DISPOSABLE_EMAIL_DOMAINS = new Set<string>(EMAIL_CONFIG.disposableDomains);

export interface EmailValidationResult {
  valid: boolean;
  normalized: string;
  error: string | null;
}

function matchesDomain(domain: string, target: string): boolean {
  return domain === target || domain.endsWith(`.${target}`);
}

/**
 * Strict registration-time email validation: practical RFC 5322 syntax,
 * bounded lengths, valid domain labels/TLD, and rejection of placeholder
 * (example.com, .test, .invalid) plus disposable inbox domains.
 */
export function validateEmail(rawEmail: string): EmailValidationResult {
  const trimmed = rawEmail.trim();
  const normalized = trimmed.toLowerCase();
  const fail = (error: string): EmailValidationResult => ({
    valid: false,
    normalized,
    error,
  });

  if (!trimmed) return fail('Enter an email address.');
  if (trimmed.length > EMAIL_MAX_LENGTH) {
    return fail(`Email address must be ${EMAIL_MAX_LENGTH} characters or fewer.`);
  }
  if (/\s/.test(trimmed)) {
    return fail('Email address cannot contain spaces.');
  }

  const parts = normalized.split('@');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return fail('Enter a valid email address (e.g. name@domain.com).');
  }
  const [localPart, domain] = parts;

  if (localPart.length > EMAIL_LOCAL_MAX_LENGTH) {
    return fail(`Email name before @ must be ${EMAIL_LOCAL_MAX_LENGTH} characters or fewer.`);
  }
  if (
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    !EMAIL_LOCAL_REGEX.test(localPart) ||
    !/[a-z0-9]/.test(localPart)
  ) {
    return fail('Enter a valid email address (e.g. name@domain.com).');
  }

  if (domain.length > EMAIL_CONFIG.domainMaxLength) {
    return fail('Email domain is too long.');
  }
  const labels = domain.split('.');
  if (
    labels.length < 2 ||
    domain.startsWith('.') ||
    domain.endsWith('.') ||
    domain.includes('..') ||
    labels.some((label) => !DOMAIN_LABEL_REGEX.test(label))
  ) {
    return fail('Enter a valid email domain (e.g. gmail.com).');
  }
  const tld = labels[labels.length - 1];
  if (!DOMAIN_TLD_REGEX.test(tld)) {
    return fail('Enter a valid email domain (e.g. gmail.com).');
  }

  for (const reserved of RESERVED_EMAIL_DOMAINS) {
    if (matchesDomain(domain, reserved)) {
      return fail('Use a real email domain. Placeholder domains like example.com are not allowed.');
    }
  }
  if (RESERVED_EMAIL_SUFFIXES.some((suffix) => domain.endsWith(suffix))) {
    return fail('Use a real email domain. Placeholder and reserved domains are not allowed.');
  }
  for (const disposable of DISPOSABLE_EMAIL_DOMAINS) {
    if (matchesDomain(domain, disposable)) {
      return fail('Disposable email addresses are not allowed. Use a permanent email address.');
    }
  }

  return { valid: true, normalized, error: null };
}

export function isValidEmail(email: string): boolean {
  return validateEmail(email).valid;
}

/**
 * Sign-in uses a deliberately looser check than registration so accounts
 * created before stricter rules (or with placeholder domains) can still access
 * their data. The password is still verified against the stored hash.
 */
export function isLoginEmailInput(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length > 0 && trimmed.length <= EMAIL_MAX_LENGTH && trimmed.includes('@');
}

export interface PasswordContext {
  name?: string;
  email?: string;
}

export interface PasswordRequirement {
  id: 'length' | 'case' | 'number' | 'symbol' | 'characters' | 'common' | 'personal';
  label: string;
  met: boolean;
}

export interface PasswordAssessment {
  valid: boolean;
  score: number; // 0..4
  label: 'Too short' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  feedback: string;
  requirements: PasswordRequirement[];
}

const PRINTABLE_ASCII_NO_SPACE = /^[\x21-\x7E]+$/;
const PRINTABLE_ASCII_WITH_SPACE = /^[\x20-\x7E]+$/;
const COMMON_PASSWORD_PATTERNS: readonly string[] = PASSWORD_CONFIG.commonPatterns;

function normalizeForCommonCheck(password: string): string {
  return password
    .toLowerCase()
    .replace(/[4@]/g, 'a')
    .replace(/3/g, 'e')
    .replace(/[1!|]/g, 'i')
    .replace(/0/g, 'o')
    .replace(/[$5]/g, 's')
    .replace(/7/g, 't')
    .replace(/[^a-z0-9]/g, '');
}

function personalTokens(context: PasswordContext): string[] {
  const tokens = new Set<string>();
  const add = (value: string) => {
    const normalized = value.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normalized.length >= PASSWORD_CONFIG.personalTokenMinLength) tokens.add(normalized);
  };

  if (context.email) {
    const localPart = context.email.split('@')[0] ?? '';
    add(localPart);
    for (const part of localPart.split(/[^a-zA-Z0-9]+/)) add(part);
  }
  if (context.name) {
    for (const part of context.name.split(/[^a-zA-Z0-9]+/)) add(part);
  }
  return [...tokens];
}

export function assessPassword(password: string, context: PasswordContext = {}): PasswordAssessment {
  const lengthMet = password.length >= PASSWORD_MIN_LENGTH && password.length <= PASSWORD_MAX_LENGTH;
  const hasLower = /[a-z]/.test(password);
  const hasUpper = /[A-Z]/.test(password);
  const caseMet =
    !PASSWORD_CONFIG.requireUppercaseAndLowercase || (hasLower && hasUpper);
  const numberMet = !PASSWORD_CONFIG.requireNumber || /\d/.test(password);
  const symbolMet = !PASSWORD_CONFIG.requireSymbol || /[^A-Za-z0-9\s]/.test(password);
  const charactersMet = PASSWORD_CONFIG.allowSpaces
    ? PRINTABLE_ASCII_WITH_SPACE.test(password)
    : PRINTABLE_ASCII_NO_SPACE.test(password);

  const normalizedForCommon = normalizeForCommonCheck(password);
  const simpleNormalized = password.toLowerCase().replace(/[^a-z0-9]/g, '');
  const commonPattern = PASSWORD_CONFIG.blockCommonPasswords
    ? COMMON_PASSWORD_PATTERNS.find(
        (pattern) => normalizedForCommon.includes(pattern) || password.toLowerCase().includes(pattern),
      )
    : undefined;
  const repetitivePattern = new RegExp(`(.)\\1{${PASSWORD_CONFIG.repetitiveRunLength - 1},}`);
  const repetitive = PASSWORD_CONFIG.blockCommonPasswords && repetitivePattern.test(password);
  const commonMet = !commonPattern && !repetitive;

  const tokens = personalTokens(context);
  const personalMet =
    !PASSWORD_CONFIG.blockPersonalInfo ||
    !tokens.some((token) => normalizedForCommon.includes(token) || simpleNormalized.includes(token));

  const requirements: PasswordRequirement[] = [
    {
      id: 'length',
      label: `${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} characters`,
      met: lengthMet,
    },
    { id: 'case', label: 'Uppercase and lowercase letters', met: caseMet },
    { id: 'number', label: 'At least one number', met: numberMet },
    { id: 'symbol', label: 'At least one symbol (!@#$…)', met: symbolMet },
    {
      id: 'characters',
      label: 'No spaces (letters, numbers & symbols only)',
      met: charactersMet,
    },
    { id: 'common', label: 'Not a common or repetitive password', met: commonMet },
    { id: 'personal', label: "Doesn't include your name or email", met: personalMet },
  ];
  const valid = requirements.every((requirement) => requirement.met);

  let feedback: string;
  if (password.length < PASSWORD_MIN_LENGTH) {
    feedback = `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  } else if (password.length > PASSWORD_MAX_LENGTH) {
    feedback = `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`;
  } else if (!caseMet) {
    feedback = 'Include both uppercase and lowercase letters.';
  } else if (!numberMet) {
    feedback = 'Include at least one number.';
  } else if (!symbolMet) {
    feedback = 'Include at least one symbol (e.g. ! @ # $).';
  } else if (!charactersMet) {
    feedback = PASSWORD_CONFIG.allowSpaces
      ? 'Use only standard letters, numbers, and symbols.'
      : 'Use only standard letters, numbers, and symbols — no spaces.';
  } else if (repetitive) {
    feedback = `Avoid repeating the same character ${PASSWORD_CONFIG.repetitiveRunLength} or more times.`;
  } else if (commonPattern) {
    feedback = 'Avoid common words or sequences like "password" or "123456".';
  } else if (!personalMet) {
    feedback = "Password can't include your name or email address.";
  } else {
    feedback =
      password.length >= PASSWORD_CONFIG.strongLength
        ? 'Very strong password — meets all requirements.'
        : 'Strong password — meets all requirements.';
  }

  const categoryCount = [lengthMet, caseMet, numberMet, symbolMet].filter(Boolean).length;
  let label: PasswordAssessment['label'];
  let score: number;
  if (password.length < PASSWORD_MIN_LENGTH) {
    label = 'Too short';
    score = 0;
  } else if (valid) {
    label = password.length >= PASSWORD_CONFIG.strongLength ? 'Very strong' : 'Strong';
    score = password.length >= PASSWORD_CONFIG.strongLength ? 4 : 3;
  } else {
    label = categoryCount >= 4 ? 'Fair' : 'Weak';
    score = Math.max(1, Math.min(2, categoryCount - 1));
  }

  return { valid, score, label, feedback, requirements };
}

/**
 * Validates external URLs strictly to http/https to prevent javascript:/data: XSS.
 */
export function sanitizeExternalUrl(raw: string | undefined | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Allow relative generated asset paths for local images
  if (trimmed.startsWith('/src/assets/')) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeTextInput(raw: string, maxLength: number): string {
  // WARNING: strips control chars + truncates ONLY. This is NOT an HTML
  // sanitizer — `<>"'` survive untouched. Safety for user/AI text in the UI
  // rests on React text-node escaping + CSP, never on this function alone.
  // Remove ASCII control characters (except newlines and tabs) and trim
  const cleaned = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim();
  return cleaned.slice(0, maxLength);
}

// Characters that spreadsheet apps may treat as the start of a formula.
const CSV_FORMULA_PREFIX = /^[\s\u00A0\uFEFF]*[=+\-@\t\r]/;

/**
 * Neutralizes CSV spreadsheet formula injection (=, +, -, @, tab, CR),
 * including values hidden behind leading whitespace.
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '""';
  let str = String(value);
  if (CSV_FORMULA_PREFIX.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Many curated catalog links point at a streaming service homepage. Turn those
 * into title-specific search links so "Where to Watch" is actually actionable.
 */
export function resolveWatchUrl(rawUrl: string, title: string): string | null {
  const safe = sanitizeExternalUrl(rawUrl);
  if (!safe) return null;
  try {
    const parsed = new URL(safe);
    const isRoot = parsed.pathname === '/' || parsed.pathname === '';
    if (!isRoot || !title.trim()) return safe;
    const query = encodeURIComponent(title.trim());
    const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
    if (host === 'crunchyroll.com') return `https://www.crunchyroll.com/search?q=${query}`;
    if (host === 'netflix.com') return `https://www.netflix.com/search?q=${query}`;
    if (host === 'hidive.com') return `https://www.hidive.com/search?q=${query}`;
    return safe;
  } catch {
    return null;
  }
}

export function validateReviewPayload(input: {
  rating: number;
  body: string;
}): { valid: true; rating: number; body: string } | { valid: false; error: string } {
  const rating = Math.round(Number(input.rating));
  if (!Number.isFinite(rating) || rating < REVIEW_CONFIG.ratingMin || rating > REVIEW_CONFIG.ratingMax) {
    return {
      valid: false,
      error: `Choose a rating between ${REVIEW_CONFIG.ratingMin} and ${REVIEW_CONFIG.ratingMax}.`,
    };
  }
  const body = sanitizeTextInput(String(input.body ?? ''), REVIEW_CONFIG.bodyMaxLength);
  if (body.length < REVIEW_CONFIG.bodyMinLength) {
    return { valid: false, error: `Write at least ${REVIEW_CONFIG.bodyMinLength} characters for your review.` };
  }
  return { valid: true, rating, body };
}

export interface LibraryImportResult {
  valid: true;
  library: Record<string, LibraryEntry>;
  customLists: CustomList[];
  importedCount: number;
}

export function validateLibraryImport(
  rawJson: string,
  knownMovieIds: Set<string>,
): LibraryImportResult | { valid: false; error: string } {
  if (rawJson.length > IMPORT_CONFIG.maxFileSizeBytes) {
    return {
      valid: false,
      error: `Import file is too large (max ${Math.floor(IMPORT_CONFIG.maxFileSizeBytes / 1000)} KB).`,
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, error: 'File is not valid JSON.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { valid: false, error: 'Expected a JSON object with a library field.' };
  }
  const obj = parsed as Record<string, unknown>;
  const rawLib = obj.library;
  if (!rawLib || typeof rawLib !== 'object' || Array.isArray(rawLib)) {
    return { valid: false, error: 'Missing valid "library" map in import file.' };
  }

  const library: Record<string, LibraryEntry> = {};
  let importedCount = 0;

  for (const [key, val] of Object.entries(rawLib as Record<string, unknown>)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    if (!knownMovieIds.has(key)) continue;
    if (!val || typeof val !== 'object') continue;
    const entry = val as Record<string, unknown>;
    const status = ALLOWED_WATCH_STATUSES.includes(entry.status as WatchStatus)
      ? (entry.status as WatchStatus)
      : LIBRARY_CONFIG.defaultStatus;
    const ratingRaw = entry.rating === null || entry.rating === undefined ? null : Number(entry.rating);
    const rating =
      ratingRaw !== null &&
      Number.isFinite(ratingRaw) &&
      ratingRaw >= LIBRARY_CONFIG.ratingMin &&
      ratingRaw <= LIBRARY_CONFIG.ratingMax
        ? Math.round(ratingRaw)
        : null;
    library[key] = {
      movieId: key,
      status,
      rating,
      favorite: Boolean(entry.favorite),
      notes: sanitizeTextInput(String(entry.notes ?? ''), LIBRARY_CONFIG.notesMaxLength),
      updatedAt:
        typeof entry.updatedAt === 'string' && !Number.isNaN(Date.parse(entry.updatedAt))
          ? entry.updatedAt
          : new Date().toISOString(),
    };
    importedCount += 1;
  }

  const customLists: CustomList[] = [];
  if (Array.isArray(obj.customLists)) {
    const usedListIds = new Set<string>();
    for (const rawList of obj.customLists.slice(0, CUSTOM_LIST_CONFIG.maxLists)) {
      if (!rawList || typeof rawList !== 'object') continue;
      const list = rawList as Record<string, unknown>;
      const name = sanitizeTextInput(String(list.name ?? ''), CUSTOM_LIST_CONFIG.nameMaxLength);
      if (!name) continue;
      const movieIds = Array.isArray(list.movieIds)
        ? list.movieIds
            .filter((id): id is string => typeof id === 'string' && knownMovieIds.has(id))
            .slice(0, CUSTOM_LIST_CONFIG.maxMoviePerList)
        : [];
      const now = new Date().toISOString();
      let id = sanitizeTextInput(String(list.id ?? ''), CUSTOM_LIST_CONFIG.idMaxLength);
      if (!id) id = `list_${customLists.length + 1}`;
      if (usedListIds.has(id)) {
        let suffix = 2;
        while (usedListIds.has(`${id}_${suffix}`)) suffix += 1;
        id = `${id}_${suffix}`;
      }
      usedListIds.add(id);
      customLists.push({
        id,
        name,
        description: sanitizeTextInput(String(list.description ?? ''), CUSTOM_LIST_CONFIG.descriptionMaxLength),
        movieIds: Array.from(new Set(movieIds)),
        createdAt: typeof list.createdAt === 'string' ? list.createdAt : now,
        updatedAt: typeof list.updatedAt === 'string' ? list.updatedAt : now,
      });
    }
  }

  if (importedCount === 0 && customLists.length === 0) {
    return {
      valid: false,
      error: 'No matching movie entries were found in the imported file.',
    };
  }

  return { valid: true, library, customLists, importedCount };
}
