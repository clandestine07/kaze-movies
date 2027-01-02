/**
 * URL routing for Kaze. The app uses the native History API so every page has
 * a real, shareable address without pulling in a client router dependency.
 *
 * Canonical routes:
 *   /                 Discover
 *   /browse?q=        Browse (optional search query)
 *   /compare          Public taste compare create flow
 *   /compare/:ids     Shared taste compare invite (comma-separated film ids)
 *   /for-you          Personal picks, blend, calibrate, surprise
 *   /library          Saved titles and lists
 *   /taste-dna        Taste DNA insights
 *   /signin?next=     Sign in / create account
 *   /film/:id         Film detail sheet (opened over the current page)
 */

import { COMPARE_CONFIG } from '../config/app.config';

export type Route =
  | { view: 'discover' }
  | { view: 'browse'; q: string }
  | { view: 'compare'; ids: string[]; you: string[]; save: boolean }
  | { view: 'forYou' }
  | { view: 'library' }
  | { view: 'tasteDna' }
  | { view: 'signin'; next: string | null }
  | { view: 'film'; filmId: string };

const MAX_NEXT_LENGTH = 512;
const COMPARE_ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i;
const COMPARE_ID_MAX_LENGTH = 64;

/**
 * Sanitizes a post-sign-in destination. Only same-origin absolute paths are
 * allowed, so an attacker-supplied `next` can never become an open redirect.
 */
export function safeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (value.length === 0 || value.length > MAX_NEXT_LENGTH) return null;
  if (!value.startsWith('/') || value.startsWith('//')) return null;
  if (value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return null;
  if (value === '/signin' || value.startsWith('/signin?') || value.startsWith('/signin/')) {
    return null;
  }
  return value;
}

function safeDecode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

function isCompareId(value: string): boolean {
  return (
    value.length > 0 &&
    value.length <= COMPARE_ID_MAX_LENGTH &&
    COMPARE_ID_PATTERN.test(value)
  );
}

function parseCompareIds(raw: string, strict: boolean): string[] | null {
  if (raw.length === 0) return [];
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const token of raw.split(',')) {
    if (!isCompareId(token)) {
      if (strict) return null;
      continue;
    }
    if (seen.has(token)) continue;
    seen.add(token);
    if (ids.length < COMPARE_CONFIG.maxFavorites) ids.push(token);
  }
  return ids;
}

function compareQueryState(params: URLSearchParams): { you: string[]; save: boolean } {
  return {
    you: parseCompareIds(params.get('you') ?? '', false) ?? [],
    save: params.get('save') === '1',
  };
}

export function parseRoute(pathname: string, search: string): Route {
  const trimmed = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (trimmed === '/browse') {
    return { view: 'browse', q: (params.get('q') ?? '').trim() };
  }
  if (trimmed === '/compare') {
    return { view: 'compare', ids: [], ...compareQueryState(params) };
  }
  if (trimmed.startsWith('/compare/')) {
    const segment = trimmed.slice('/compare/'.length);
    if (segment.length > 0 && !segment.includes('/')) {
      const decoded = safeDecode(segment);
      if (decoded !== null) {
        const ids = parseCompareIds(decoded, true);
        if (ids && ids.length > 0) {
          return { view: 'compare', ids, ...compareQueryState(params) };
        }
      }
    }
  }
  if (trimmed === '/for-you' || trimmed === '/matcher') {
    return { view: 'forYou' };
  }
  if (trimmed === '/library') {
    return { view: 'library' };
  }
  if (trimmed === '/taste-dna' || trimmed === '/insights') {
    return { view: 'tasteDna' };
  }
  if (trimmed === '/signin') {
    return { view: 'signin', next: safeNextPath(params.get('next')) };
  }
  if (trimmed.startsWith('/film/')) {
    const segment = trimmed.slice('/film/'.length);
    if (segment.length > 0 && !segment.includes('/')) {
      const filmId = safeDecode(segment);
      if (filmId) return { view: 'film', filmId };
    }
  }
  return { view: 'discover' };
}

/** Parses a path such as `/browse?q=dune` into a Route (used for `next` redirects). */
export function routeFromPath(path: string): Route {
  const url = new URL(path, 'https://kaze.local');
  return parseRoute(url.pathname, url.search);
}

export function routeToPath(route: Route): string {
  switch (route.view) {
    case 'browse': {
      const q = route.q.trim();
      return q ? `/browse?q=${encodeURIComponent(q)}` : '/browse';
    }
    case 'compare': {
      const base = route.ids.length > 0 ? `/compare/${route.ids.join(',')}` : '/compare';
      const query: string[] = [];
      if (route.you.length > 0) query.push(`you=${route.you.join(',')}`);
      if (route.save) query.push('save=1');
      return query.length > 0 ? `${base}?${query.join('&')}` : base;
    }
    case 'forYou':
      return '/for-you';
    case 'library':
      return '/library';
    case 'tasteDna':
      return '/taste-dna';
    case 'signin':
      return route.next ? `/signin?next=${encodeURIComponent(route.next)}` : '/signin';
    case 'film':
      return `/film/${encodeURIComponent(route.filmId)}`;
    case 'discover':
    default:
      return '/';
  }
}

/** Returns the nav destination that should be highlighted for a route. */
export function routeNavView(
  route: Route,
): 'discover' | 'browse' | 'forYou' | 'library' | 'tasteDna' | null {
  switch (route.view) {
    case 'discover':
    case 'film':
      return 'discover';
    case 'browse':
      return 'browse';
    case 'forYou':
      return 'forYou';
    case 'library':
      return 'library';
    case 'tasteDna':
      return 'tasteDna';
    case 'compare':
    case 'signin':
      return null;
  }
}
