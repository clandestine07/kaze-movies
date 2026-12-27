import type { CustomList, LibraryEntry, Review, TasteProfile, WatchStatus } from '../types/movie';
import {
  CUSTOM_LIST_CONFIG,
  LIBRARY_CONFIG,
  REVIEW_CONFIG,
  STORAGE_CONFIG,
  TASTE_PROFILE_CONFIG,
} from '../config/app.config';
import { SEEDED_LIBRARY, SEEDED_LISTS, SEEDED_REVIEWS } from '../data/catalog';
import { DEFAULT_TASTE_PROFILE } from '../data/collections';
import { ALLOWED_WATCH_STATUSES, sanitizeTextInput } from './validation';

const THEME_KEY = STORAGE_CONFIG.themeKey;
const STORAGE_VERSION = STORAGE_CONFIG.version;

/**
 * Workspace data is scoped per signed-in account so signing into account B on
 * a shared browser can never read or upload account A's library, lists,
 * profile, or review cache. App sets the scope from the session account before
 * hydrating or mounting the workspace.
 */
let activeScope = '';

function normalizeScope(scope: string): string {
  const clean = scope.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, STORAGE_CONFIG.scopeMaxLength);
  return clean || 'unauthenticated';
}

export function setStorageScope(scope: string): void {
  activeScope = normalizeScope(scope);
}

export function getStorageScope(): string {
  return activeScope;
}

function scopedKey(name: string): string {
  return `${STORAGE_CONFIG.userKeyPrefix}_${normalizeScope(activeScope)}_${name}_${STORAGE_VERSION}`;
}

function readRaw(name: string): unknown {
  try {
    const raw = window.localStorage.getItem(scopedKey(name));
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota/storage errors in private browsing
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function numberInRange(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function normalizeLibraryEntry(key: string, raw: unknown): LibraryEntry | null {
  if (!isRecord(raw)) return null;
  const status = ALLOWED_WATCH_STATUSES.includes(raw.status as WatchStatus)
    ? (raw.status as WatchStatus)
    : LIBRARY_CONFIG.defaultStatus;
  const ratingRaw = raw.rating === null || raw.rating === undefined ? null : Number(raw.rating);
  const rating =
    ratingRaw !== null &&
    Number.isFinite(ratingRaw) &&
    ratingRaw >= LIBRARY_CONFIG.ratingMin &&
    ratingRaw <= LIBRARY_CONFIG.ratingMax
      ? Math.round(ratingRaw)
      : null;
  return {
    movieId: key,
    status,
    rating,
    favorite: Boolean(raw.favorite),
    notes: typeof raw.notes === 'string' ? sanitizeTextInput(raw.notes, LIBRARY_CONFIG.notesMaxLength) : '',
    updatedAt:
      typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))
        ? raw.updatedAt
        : new Date().toISOString(),
  };
}

export function loadLibrary(): Record<string, LibraryEntry> {
  const data = readRaw('library');
  if (!isRecord(data)) return { ...SEEDED_LIBRARY };
  const library: Record<string, LibraryEntry> = {};
  for (const [key, value] of Object.entries(data)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    const entry = normalizeLibraryEntry(key, value);
    if (entry) library[key] = entry;
  }
  return library;
}

export function saveLibrary(library: Record<string, LibraryEntry>): void {
  safeWrite(scopedKey('library'), library);
}

function normalizeList(raw: unknown, index: number): CustomList | null {
  if (!isRecord(raw)) return null;
  const name = typeof raw.name === 'string' ? sanitizeTextInput(raw.name, CUSTOM_LIST_CONFIG.nameMaxLength) : '';
  if (!name) return null;
  const id =
    typeof raw.id === 'string' && raw.id.trim()
      ? sanitizeTextInput(raw.id, CUSTOM_LIST_CONFIG.idMaxLength)
      : `list_${index + 1}`;
  const now = new Date().toISOString();
  return {
    id,
    name,
    description: typeof raw.description === 'string' ? sanitizeTextInput(raw.description, CUSTOM_LIST_CONFIG.descriptionMaxLength) : '',
    movieIds: Array.isArray(raw.movieIds)
      ? Array.from(
          new Set(
            raw.movieIds
              .filter((id): id is string => typeof id === 'string')
              .slice(0, CUSTOM_LIST_CONFIG.maxMoviePerList),
          ),
        )
      : [],
    createdAt:
      typeof raw.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt))
        ? raw.createdAt
        : now,
    updatedAt:
      typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))
        ? raw.updatedAt
        : now,
  };
}

export function loadCustomLists(): CustomList[] {
  const data = readRaw('custom_lists');
  if (!Array.isArray(data)) return [...SEEDED_LISTS];
  return data
    .map((item, index) => normalizeList(item, index))
    .filter((item): item is CustomList => Boolean(item));
}

export function saveCustomLists(lists: CustomList[]): void {
  safeWrite(scopedKey('custom_lists'), lists);
}

export function loadTasteProfile(): TasteProfile {
  const data = readRaw('taste_profile');
  if (!isRecord(data) || !isRecord(data.axes)) return DEFAULT_TASTE_PROFILE;
  const axes = data.axes as Record<string, unknown>;
  return {
    favoriteMovieIds: Array.isArray(data.favoriteMovieIds)
      ? data.favoriteMovieIds
          .filter((id): id is string => typeof id === 'string')
          .slice(0, TASTE_PROFILE_CONFIG.favoriteMovieIdsMaxLength)
      : [],
    excludedGenres: Array.isArray(data.excludedGenres)
      ? data.excludedGenres
          .filter((g): g is string => typeof g === 'string')
          .slice(0, TASTE_PROFILE_CONFIG.excludedGenresMaxLength)
      : [],
    axes: {
      pacing: numberInRange(axes.pacing, TASTE_PROFILE_CONFIG.axisMin, TASTE_PROFILE_CONFIG.axisMax, DEFAULT_TASTE_PROFILE.axes.pacing),
      tone: numberInRange(axes.tone, TASTE_PROFILE_CONFIG.axisMin, TASTE_PROFILE_CONFIG.axisMax, DEFAULT_TASTE_PROFILE.axes.tone),
      scale: numberInRange(axes.scale, TASTE_PROFILE_CONFIG.axisMin, TASTE_PROFILE_CONFIG.axisMax, DEFAULT_TASTE_PROFILE.axes.scale),
      style: numberInRange(axes.style, TASTE_PROFILE_CONFIG.axisMin, TASTE_PROFILE_CONFIG.axisMax, DEFAULT_TASTE_PROFILE.axes.style),
    },
    maxRuntimeMin:
      typeof data.maxRuntimeMin === 'number' && Number.isFinite(data.maxRuntimeMin)
        ? Math.max(1, Math.min(LIBRARY_CONFIG.maxRuntimeMin, Math.floor(data.maxRuntimeMin)))
        : null,
    calibratedAt: typeof data.calibratedAt === 'string' ? data.calibratedAt : null,
  };
}

export function saveTasteProfile(profile: TasteProfile): void {
  safeWrite(scopedKey('taste_profile'), profile);
}

function normalizeReview(raw: unknown): Review | null {
  if (!isRecord(raw)) return null;
  if (
    typeof raw.id !== 'string' ||
    typeof raw.movieId !== 'string' ||
    typeof raw.body !== 'string'
  ) {
    return null;
  }
  const rating = Math.round(Number(raw.rating));
  return {
    id: raw.id,
    movieId: raw.movieId,
    authorName: typeof raw.authorName === 'string' ? raw.authorName.slice(0, REVIEW_CONFIG.authorNameMaxLength) : 'Viewer',
    authorId: typeof raw.authorId === 'string' ? raw.authorId : undefined,
    rating: Number.isFinite(rating)
      ? Math.min(REVIEW_CONFIG.ratingMax, Math.max(REVIEW_CONFIG.ratingMin, rating))
      : REVIEW_CONFIG.ratingMin,
    body: raw.body.slice(0, REVIEW_CONFIG.bodyMaxLength),
    containsSpoilers: Boolean(raw.containsSpoilers),
    helpfulCount: Number.isFinite(Number(raw.helpfulCount)) ? Math.max(0, Number(raw.helpfulCount)) : 0,
    createdAt:
      typeof raw.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt))
        ? raw.createdAt
        : new Date().toISOString(),
  };
}

export function loadLocalReviews(): Review[] {
  const data = readRaw('reviews');
  if (!Array.isArray(data)) return [...SEEDED_REVIEWS];
  return data.map(normalizeReview).filter((item): item is Review => Boolean(item));
}

export function saveLocalReviews(reviews: Review[]): void {
  safeWrite(scopedKey('reviews'), reviews);
}

export function loadTheme(): 'dark' | 'light' {
  try {
    const val = window.localStorage.getItem(THEME_KEY);
    return val === 'light' ? 'light' : STORAGE_CONFIG.defaultTheme;
  } catch {
    return STORAGE_CONFIG.defaultTheme;
  }
}

export function saveTheme(theme: 'dark' | 'light'): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

/**
 * Clears local workspace data for the active signed-in account scope.
 * Theme preference is intentionally global and preserved.
 */
export function clearAllLocalData(): void {
  try {
    const names = ['library', 'custom_lists', 'taste_profile', 'reviews'];
    for (const name of names) {
      window.localStorage.removeItem(scopedKey(name));
    }
  } catch {
    // Ignore
  }
}
