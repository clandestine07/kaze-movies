/**
 * URL routing for Kaze. The app uses the native History API so every page has
 * a real, shareable address without pulling in a client router dependency.
 *
 * Canonical routes:
 *   /                 Discover
 *   /browse?q=        Browse (optional search query)
 *   /for-you          Personal picks, blend, calibrate, surprise
 *   /library          Saved titles and lists
 *   /taste-dna        Taste DNA insights
 *   /signin?next=     Sign in / create account
 *   /film/:id         Film detail sheet (opened over the current page)
 */

export type Route =
  | { view: 'discover' }
  | { view: 'browse'; q: string }
  | { view: 'forYou' }
  | { view: 'library' }
  | { view: 'tasteDna' }
  | { view: 'signin'; next: string | null }
  | { view: 'film'; filmId: string };

const MAX_NEXT_LENGTH = 512;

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

export function parseRoute(pathname: string, search: string): Route {
  const trimmed = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);

  if (trimmed === '/browse') {
    return { view: 'browse', q: (params.get('q') ?? '').trim() };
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
    case 'signin':
      return null;
  }
}
