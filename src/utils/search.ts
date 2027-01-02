import { MOODS } from '../data/collections';
import type { Movie } from '../types/movie';

const MOOD_BY_KEY = new Map(MOODS.map((mood) => [mood.key, mood]));

function moodSearchTerms(movie: Movie): string[] {
  return movie.moods.flatMap((key) => {
    const mood = MOOD_BY_KEY.get(key);
    const keyText = key.replace(/_/g, ' ');
    return mood
      ? [keyText, mood.label, mood.shortLabel, mood.description]
      : [keyText];
  });
}

/**
 * Local catalog search matches titles, people, studios, genres, themes, and
 * mood metadata (labels + normalized keys such as "cozy fantasy").
 */
export function matchesCatalogQuery(movie: Movie, rawQuery: string): boolean {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  const haystack = [
    movie.title,
    movie.originalTitle,
    movie.production,
    movie.director,
    ...movie.genres,
    ...movie.themes,
    ...moodSearchTerms(movie),
  ]
    .join(' ')
    .toLowerCase();
  return haystack.includes(query);
}
