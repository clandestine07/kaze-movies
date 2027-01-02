import { MOODS } from '../data/collections';
import type { MoodKey } from '../types/movie';

export const TMDB_GENRE_NAMES: Record<number, string> = {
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

const MOOD_TMDB_GENRES: Record<MoodKey, number[]> = {
  melancholic: [18, 10749],
  thriller: [53, 80, 9648],
  warm_slice: [35, 10749, 10718],
  philosophical_scifi: [878, 9648],
  kinetic_action: [28, 12, 53],
  cozy_fantasy: [14, 16, 10718],
};

export type LiveSearchPlan =
  | { kind: 'unknown-genre'; genre: string }
  | {
      kind: 'discover';
      genreIds: number[];
      genreMode: 'all' | 'any';
      postFilterGenres: string[];
    }
  | { kind: 'search'; query: string; postFilterGenres: string[] };

function normalizeTerm(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeQuery(value: string): string {
  return normalizeTerm(value).replace(/\s+(movies?|films?)$/, '');
}

const GENRE_ID_BY_NORMALIZED = new Map<string, number>(
  Object.entries(TMDB_GENRE_NAMES).map(([id, name]) => [normalizeTerm(name), Number(id)]),
);

const MOOD_ALIASES = new Map<string, MoodKey>();
function registerMoodAlias(alias: string, key: MoodKey): void {
  const normalized = normalizeTerm(alias);
  if (normalized) MOOD_ALIASES.set(normalized, key);
}

for (const mood of MOODS) {
  registerMoodAlias(mood.key.replace(/_/g, ' '), mood.key);
  registerMoodAlias(mood.label, mood.key);
  registerMoodAlias(mood.shortLabel, mood.key);
}

const MOOD_EXTRA_ALIASES: Array<[string, MoodKey]> = [
  ['cozy', 'warm_slice'],
  ['warm', 'warm_slice'],
  ['comfort', 'warm_slice'],
  ['feel good', 'warm_slice'],
  ['cozy slice', 'warm_slice'],
  ['quiet', 'melancholic'],
  ['melancholy', 'melancholic'],
  ['contemplative', 'melancholic'],
  ['philosophical', 'philosophical_scifi'],
  ['philosophical sci fi', 'philosophical_scifi'],
  ['philosophical scifi', 'philosophical_scifi'],
  ['scifi ideas', 'philosophical_scifi'],
  ['kinetic', 'kinetic_action'],
  ['action packed', 'kinetic_action'],
  ['kinetic action', 'kinetic_action'],
  ['cozy fantasy', 'cozy_fantasy'],
  ['wondrous', 'cozy_fantasy'],
  ['wondrous worlds', 'cozy_fantasy'],
  ['high stakes', 'thriller'],
  ['high stakes thriller', 'thriller'],
  ['suspense', 'thriller'],
];
for (const [alias, key] of MOOD_EXTRA_ALIASES) registerMoodAlias(alias, key);

/**
 * Decides how a "Search beyond Kaze" request should hit TMDB.
 *
 * Mood words (for example "cozy") are not titles, so treating them as literal
 * search keywords surfaces junk matches or nothing at all. They resolve to a
 * discover query over TMDB's matching genre group instead. Genre names browse
 * by genre, and everything else stays a normal TMDB title/keyword search with
 * selected genres post-filtered (TMDB's /search/movie ignores with_genres).
 */
export function resolveLiveSearchPlan(
  query: string,
  selectedGenres: string[],
): LiveSearchPlan {
  const selectedIds: number[] = [];
  for (const genre of selectedGenres) {
    const id = GENRE_ID_BY_NORMALIZED.get(normalizeTerm(genre));
    if (id === undefined) return { kind: 'unknown-genre', genre };
    selectedIds.push(id);
  }

  const normalizedQuery = normalizeQuery(query);
  const queryGenreId = normalizedQuery
    ? GENRE_ID_BY_NORMALIZED.get(normalizedQuery)
    : undefined;
  const moodKey =
    normalizedQuery && queryGenreId === undefined
      ? MOOD_ALIASES.get(normalizedQuery)
      : undefined;

  if (queryGenreId !== undefined) {
    const genreIds = [queryGenreId, ...selectedIds.filter((id) => id !== queryGenreId)];
    return { kind: 'discover', genreIds, genreMode: 'all', postFilterGenres: [] };
  }

  if (moodKey) {
    return {
      kind: 'discover',
      genreIds: [...MOOD_TMDB_GENRES[moodKey]],
      genreMode: 'any',
      postFilterGenres: [...selectedGenres],
    };
  }

  if (!normalizedQuery) {
    return {
      kind: 'discover',
      genreIds: selectedIds,
      genreMode: 'all',
      postFilterGenres: [],
    };
  }

  return {
    kind: 'search',
    query: query.trim(),
    postFilterGenres: [...selectedGenres],
  };
}
