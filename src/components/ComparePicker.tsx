import { Search, X } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { COMPARE_CONFIG } from '../config/app.config';
import type { Movie } from '../types/movie';
import { matchesCatalogQuery } from '../utils/search';
import { PosterArt } from './PosterArt';

interface ComparePickerProps {
  catalog: Movie[];
  selectedIds: string[];
  onToggle: (movieId: string) => void;
}

export function ComparePicker({ catalog, selectedIds, onToggle }: ComparePickerProps) {
  const searchId = useId();
  const [query, setQuery] = useState('');

  const visibleMovies = useMemo(
    () => catalog.filter((movie) => matchesCatalogQuery(movie, query)),
    [catalog, query],
  );

  const selectedMovies = useMemo(() => {
    const byId = new Map(catalog.map((movie) => [movie.id, movie]));
    return selectedIds
      .map((id) => byId.get(id))
      .filter((movie): movie is Movie => Boolean(movie));
  }, [catalog, selectedIds]);

  const max = COMPARE_CONFIG.maxFavorites;
  const count = selectedIds.length;
  const atMax = count >= max;

  const status =
    count === 0
      ? 'Pick 3–5 films you love.'
      : atMax
        ? `${max} of ${max} picked — remove one to swap.`
        : `${count} of ${max} picked`;

  return (
    <div>
      <div className="relative">
        <label htmlFor={searchId} className="sr-only">
          Search films to pick
        </label>
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
          aria-hidden="true"
        />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search films by title, director, or mood..."
          className="h-11 w-full rounded-lg border border-black/12 bg-surface pl-10 pr-3 text-sm text-ink placeholder:text-faint dark:border-white/12"
        />
      </div>

      <p aria-live="polite" className="mt-3 text-sm font-medium text-ink-soft">
        {status}
      </p>

      {selectedMovies.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2" aria-label="Your selected films">
          {selectedMovies.map((movie) => (
            <button
              key={movie.id}
              type="button"
              onClick={() => onToggle(movie.id)}
              aria-label={`Remove ${movie.title}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-accent/40 bg-accent/10 px-3 text-sm font-medium text-ink transition-colors hover:border-accent"
            >
              <span>{movie.title}</span>
              <X className="h-4 w-4 text-muted" aria-hidden="true" />
            </button>
          ))}
        </div>
      )}

      {visibleMovies.length === 0 ? (
        <p className="mt-6 rounded-lg border border-dashed border-black/15 px-4 py-8 text-center text-sm text-muted dark:border-white/15">
          No films match that search.
        </p>
      ) : (
        <ul className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
          {visibleMovies.map((movie) => {
            const pickIndex = selectedIds.indexOf(movie.id);
            const selected = pickIndex >= 0;
            const disabled = !selected && atMax;
            return (
              <li key={movie.id}>
                <button
                  type="button"
                  onClick={() => onToggle(movie.id)}
                  disabled={disabled}
                  aria-pressed={selected}
                  aria-label={`${selected ? 'Remove' : 'Pick'} ${movie.title} (${movie.year})`}
                  className="group flex w-full flex-col text-left disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span
                    className={`relative block aspect-[2/3] w-full overflow-hidden rounded-lg border bg-surface transition-colors ${
                      selected
                        ? 'border-accent-strong ring-2 ring-accent-strong'
                        : 'border-black/10 dark:border-white/10'
                    }`}
                  >
                    <PosterArt movie={movie} variant="poster" compact />
                    {selected && (
                      <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-accent-strong text-xs font-semibold tabular-nums text-white">
                        {pickIndex + 1}
                      </span>
                    )}
                  </span>
                  <span className="mt-2 block font-display text-sm font-semibold leading-snug text-ink line-clamp-1">
                    {movie.title}
                  </span>
                  <span className="block text-xs tabular-nums text-muted">{movie.year}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
