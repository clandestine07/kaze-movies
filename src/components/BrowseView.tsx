import { Bookmark, Check, Globe, LayoutGrid, List, Search, SlidersHorizontal, Star, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SEARCH_CONFIG } from '../config/app.config';
import { ALL_GENRES, ALL_PRODUCTION_COMPANIES } from '../data/catalog';
import type { Movie, LibraryEntry } from '../types/movie';
import { fetchLiveMovieSearch } from '../utils/api';
import { MovieCard } from './MovieCard';
import { PosterArt } from './PosterArt';

interface BrowseViewProps {
  catalog: Movie[];
  library: Record<string, LibraryEntry>;
  isSignedIn: boolean;
  initialQuery: string;
  onQueryChange: (query: string) => void;
  onSelectMovie: (movie: Movie) => void;
  onQuickToggle: (movie: Movie) => void;
  onRequireAuth: () => void;
}

type SortOption = 'score' | 'popularity' | 'newest' | 'shortest';
type LengthFilter = 'all' | 'short' | 'standard' | 'long';

export function BrowseView({
  catalog,
  library,
  isSignedIn,
  initialQuery,
  onQueryChange,
  onSelectMovie,
  onQuickToggle,
  onRequireAuth,
}: BrowseViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [lengthFilter, setLengthFilter] = useState<LengthFilter>('all');
  const [studio, setStudio] = useState('all');
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState<SortOption>('score');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [filtersOpen, setFiltersOpen] = useState(true);

  const [useLiveApi, setUseLiveApi] = useState(false);
  const [liveResults, setLiveResults] = useState<Movie[] | null>(null);
  const [isSearchingLive, setIsSearchingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  // Keep the input in step with the address bar (deep links, back/forward).
  useEffect(() => {
    setQuery((prev) => (prev === initialQuery ? prev : initialQuery));
  }, [initialQuery]);

  const activeGenreForLive = selectedGenres[0] ?? '';

  useEffect(() => {
    const trimmed = query.trim();
    if (
      !useLiveApi ||
      !isSignedIn ||
      (trimmed.length < SEARCH_CONFIG.minQueryLength && !activeGenreForLive)
    ) {
      setLiveResults(null);
      setLiveError(null);
      setIsSearchingLive(false);
      return;
    }

    let cancelled = false;
    // Show the loading state right away so stale results from the previous
    // query are not presented as if they match the new input.
    setIsSearchingLive(true);
    setLiveError(null);
    const timer = setTimeout(async () => {
      const res = await fetchLiveMovieSearch(trimmed, activeGenreForLive);
      if (cancelled) return;
      setIsSearchingLive(false);
      if (res.ok) {
        setLiveResults(res.data.results);
      } else {
        setLiveError(res.error);
        setLiveResults(null);
      }
    }, SEARCH_CONFIG.debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, useLiveApi, isSignedIn, activeGenreForLive]);

  const usingLiveResults = useLiveApi && isSignedIn && liveResults !== null;
  const baseList = usingLiveResults && liveResults ? liveResults : catalog;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return baseList
      .filter((movie) => {
        // Local text matching applies whenever we are showing the curated
        // catalog: local search, short queries, and web-search error fallback.
        if (!usingLiveResults && q) {
          const hay = [
            movie.title,
            movie.originalTitle,
            movie.production,
            movie.director,
            ...movie.genres,
            ...movie.themes,
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        if (
          selectedGenres.length > 0 &&
          !selectedGenres.every((g) =>
            movie.genres.some((ag) => ag.toLowerCase() === g.toLowerCase()),
          )
        ) {
          return false;
        }
        if (studio !== 'all') {
          const candidateStudio = movie.production.toLowerCase();
          const studioParts = studio.split(' / ').map((part) => part.toLowerCase());
          if (!studioParts.some((part) => candidateStudio.includes(part))) return false;
        }
        if (movie.score < minScore) return false;
        if (lengthFilter === 'short' && (movie.runtimeMin <= 0 || movie.runtimeMin >= 100)) return false;
        if (lengthFilter === 'standard' && (movie.runtimeMin < 100 || movie.runtimeMin > 160)) return false;
        if (lengthFilter === 'long' && movie.runtimeMin <= 160) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'popularity') return b.votes - a.votes;
        if (sortBy === 'newest') return b.year - a.year || b.score - a.score;
        if (sortBy === 'shortest') return (a.runtimeMin || 9999) - (b.runtimeMin || 9999) || b.score - a.score;
        return b.score - a.score;
      });
  }, [
    baseList,
    query,
    selectedGenres,
    studio,
    minScore,
    lengthFilter,
    sortBy,
    usingLiveResults,
  ]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedGenres.length > 0 ||
    lengthFilter !== 'all' ||
    studio !== 'all' ||
    minScore > 0;

  function handleQueryChange(value: string) {
    setQuery(value);
    onQueryChange(value);
  }

  function toggleGenre(genre: string) {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre],
    );
  }

  function toggleLiveSearch() {
    if (!useLiveApi && !isSignedIn) {
      onRequireAuth();
      return;
    }
    setUseLiveApi((prev) => !prev);
  }

  function clearFilters() {
    setQuery('');
    onQueryChange('');
    setSelectedGenres([]);
    setLengthFilter('all');
    setStudio('all');
    setMinScore(0);
    setLiveResults(null);
    setLiveError(null);
  }

  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2 border-b border-black/10 pb-6 dark:border-white/10">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">Browse</h1>
        <p className="max-w-2xl text-sm leading-relaxed text-muted">
          Search the Kaze shelf by title, director, mood, or genre. Turn on web search to look
          beyond the collection.
        </p>
      </div>

      {/* Search & toolbar */}
      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative min-w-0 flex-1 lg:max-w-xl">
          <label htmlFor="browse-search" className="sr-only">
            Search films by title, director, studio, genre, or mood
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <input
            id="browse-search"
            type="search"
            value={query}
            maxLength={SEARCH_CONFIG.queryMaxLength}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder={
              useLiveApi
                ? 'Search films beyond the Kaze shelf...'
                : 'Search title, director, studio, genre, or mood...'
            }
            className="h-11 w-full rounded-lg border border-black/12 bg-surface pl-10 pr-4 text-sm text-ink placeholder:text-faint focus:border-accent dark:border-white/12"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleLiveSearch}
            aria-pressed={useLiveApi}
            title={
              !isSignedIn && !useLiveApi ? 'Sign in to search beyond the Kaze shelf' : undefined
            }
            className={`inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 text-xs font-medium transition-colors ${
              useLiveApi
                ? 'border-accent-strong bg-accent/12 text-accent-fg'
                : 'border-black/12 bg-surface text-ink-soft hover:bg-black/5 dark:border-white/12 dark:hover:bg-white/6'
            }`}
          >
            <Globe className="h-4 w-4" aria-hidden="true" />
            {useLiveApi ? 'Searching beyond Kaze' : 'Search beyond Kaze'}
          </button>

          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            aria-controls="browse-filters"
            className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-lg border border-black/12 bg-surface px-3.5 text-xs font-medium text-ink transition-colors hover:bg-black/5 dark:border-white/12 dark:hover:bg-white/6"
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filters
          </button>

          <label htmlFor="browse-sort" className="sr-only">
            Sort results
          </label>
          <select
            id="browse-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="h-11 rounded-lg border border-black/12 bg-surface px-3 text-xs font-medium text-ink dark:border-white/12"
          >
            <option value="score">Highest rated</option>
            <option value="popularity">Most popular</option>
            <option value="newest">Newest release</option>
            <option value="shortest">Shortest watch</option>
          </select>

          <div className="flex items-center rounded-lg border border-black/12 bg-surface p-0.5 dark:border-white/12">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Poster grid view"
              aria-pressed={viewMode === 'grid'}
              className={`flex h-11 w-11 items-center justify-center rounded-md transition-colors ${
                viewMode === 'grid' ? 'bg-accent-strong text-white' : 'text-muted hover:text-ink'
              }`}
            >
              <LayoutGrid className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              className={`flex h-11 w-11 items-center justify-center rounded-md transition-colors ${
                viewMode === 'list' ? 'bg-accent-strong text-white' : 'text-muted hover:text-ink'
              }`}
            >
              <List className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible filter bar */}
      {filtersOpen && (
        <div
          id="browse-filters"
          className="mt-4 rounded-xl border border-black/10 bg-surface p-5 dark:border-white/10"
        >
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div>
              <label htmlFor="filter-length" className="block text-xs font-medium text-muted">
                Runtime
              </label>
              <select
                id="filter-length"
                value={lengthFilter}
                onChange={(e) => setLengthFilter(e.target.value as LengthFilter)}
                className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-xs text-ink dark:border-white/12"
              >
                <option value="all">Any runtime</option>
                <option value="short">Short (under 100 min)</option>
                <option value="standard">Standard (100 to 160 min)</option>
                <option value="long">Long (over 160 min)</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-studio" className="block text-xs font-medium text-muted">
                Production company
              </label>
              <select
                id="filter-studio"
                value={studio}
                onChange={(e) => setStudio(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-xs text-ink dark:border-white/12"
              >
                <option value="all">All production companies</option>
                {ALL_PRODUCTION_COMPANIES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="filter-score"
                className="flex items-center justify-between text-xs font-medium text-muted"
              >
                <span>Minimum rating</span>
                <span className="tabular-nums text-ink">
                  {minScore === 0 ? 'Any' : `${minScore.toFixed(1)}+`}
                </span>
              </label>
              <input
                id="filter-score"
                type="range"
                min={0}
                max={9.2}
                step={0.1}
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="kaze-slider mt-2 w-full"
              />
            </div>
          </div>

          <div className="mt-5 border-t border-black/8 pt-4 dark:border-white/8">
            <p className="mb-2 text-xs font-medium text-muted">Genres (matches all selected)</p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_GENRES.map((genre) => {
                const active = selectedGenres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleGenre(genre)}
                    className={`min-h-11 whitespace-nowrap rounded-md border px-3 text-xs font-medium transition-colors ${
                      active
                        ? 'border-accent-strong bg-accent-strong text-white'
                        : 'border-black/10 text-ink-soft hover:border-black/25 dark:border-white/10 dark:hover:border-white/25'
                    }`}
                  >
                    {genre}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Results header */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
        <p role="status" aria-live="polite" className="tabular-nums">
          {isSearchingLive
            ? 'Searching across the web...'
            : usingLiveResults
              ? `${filtered.length} ${filtered.length === 1 ? 'title' : 'titles'} found across the web`
              : `${filtered.length} ${filtered.length === 1 ? 'title' : 'titles'}`}
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex min-h-11 items-center gap-1 font-medium text-accent-fg hover:underline"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            Clear all filters
          </button>
        )}
      </div>

      {liveError && (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-accent/30 bg-accent/10 px-4 py-2.5 text-xs text-accent-fg"
        >
          {liveError}
        </p>
      )}

      {/* Results */}
      {isSearchingLive ? (
        <p className="mt-10 text-sm text-muted">Looking beyond the Kaze shelf...</p>
      ) : filtered.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-black/15 px-6 py-16 text-center dark:border-white/15">
          <h2 className="font-display text-xl font-semibold text-ink">No titles match these filters</h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            Try fewer genres, a lower minimum rating, or turn on web search to look beyond the
            Kaze shelf.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-6 inline-flex h-11 items-center rounded-lg bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
          >
            Reset all filters
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
          {filtered.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              libraryEntry={library[movie.id]}
              onSelect={onSelectMovie}
              onQuickToggle={onQuickToggle}
            />
          ))}
        </div>
      ) : (
        <div className="mt-6 divide-y divide-black/8 rounded-xl border border-black/10 bg-surface dark:divide-white/8 dark:border-white/10">
          {filtered.map((movie) => {
            const isSaved = Boolean(library[movie.id]);
            return (
              <div
                key={movie.id}
                className="flex items-center gap-4 p-4 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
              >
                <button
                  type="button"
                  onClick={() => onSelectMovie(movie)}
                  aria-label={`View details for ${movie.title}`}
                  className="aspect-[2/3] w-14 shrink-0 overflow-hidden rounded-md border border-black/10 dark:border-white/10"
                >
                  <PosterArt movie={movie} variant="poster" compact />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(movie)}
                    className="block min-h-11 max-w-full truncate text-left font-display text-base font-semibold text-ink transition-colors hover:text-accent-hover"
                  >
                    {movie.title}
                  </button>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span className="tabular-nums">{movie.year}</span>
                    <span>{movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'}</span>
                    <span>{movie.production}</span>
                  </div>
                  <p className="mt-1 line-clamp-1 text-xs text-faint">
                    {movie.genres.join(', ')}: {movie.overview}
                  </p>
                </div>
                <div className="hidden shrink-0 items-center gap-1 text-sm tabular-nums text-ink sm:flex">
                  <Star className="h-3.5 w-3.5 fill-accent text-accent" aria-hidden="true" />
                  <span className="sr-only">Catalog score</span>
                  {movie.score.toFixed(1)}
                </div>
                <button
                  type="button"
                  onClick={() => onQuickToggle(movie)}
                  aria-pressed={isSaved}
                  aria-label={isSaved ? `Remove ${movie.title}` : `Save ${movie.title}`}
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    isSaved
                      ? 'border-accent-strong bg-accent-strong text-white'
                      : 'border-black/15 text-ink-soft hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/6'
                  }`}
                >
                  {isSaved ? (
                    <Check className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
