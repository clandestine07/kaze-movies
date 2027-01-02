import { Bookmark, Check, Globe, LayoutGrid, List, SlidersHorizontal, Star, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SEARCH_CONFIG } from '../config/app.config';
import { ALL_GENRES } from '../data/catalog';
import type { Movie, LibraryEntry } from '../types/movie';
import { fetchLiveMovieSearch } from '../utils/api';
import { matchesCatalogQuery } from '../utils/search';
import {
  BrowseFilterDialog,
  type BrowseFilterValues,
  type LengthFilter,
} from './BrowseFilterDialog';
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

const RUNTIME_LABELS: Record<LengthFilter, string> = {
  all: '',
  short: 'Under 100 min',
  standard: '100-160 min',
  long: 'Over 160 min',
};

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
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [useLiveApi, setUseLiveApi] = useState(false);
  const [liveResults, setLiveResults] = useState<{ key: string; results: Movie[] } | null>(null);
  const [isSearchingLive, setIsSearchingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveRetry, setLiveRetry] = useState(0);

  // Keep the input in step with the address bar (deep links, back/forward).
  useEffect(() => {
    setQuery((prev) => (prev === initialQuery ? prev : initialQuery));
  }, [initialQuery]);

  const trimmedQuery = query.trim();
  const genreKey = selectedGenres.join('|');
  const liveKey = `${trimmedQuery.toLowerCase()}|${genreKey}`;
  const shortLiveQuery =
    trimmedQuery.length > 0 &&
    trimmedQuery.length < SEARCH_CONFIG.minQueryLength &&
    selectedGenres.length === 0;

  useEffect(() => {
    if (!useLiveApi || !isSignedIn) {
      setLiveResults(null);
      setLiveError(null);
      setIsSearchingLive(false);
      return;
    }
    if (shortLiveQuery) {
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
    const requestKey = liveKey;
    const timer = setTimeout(async () => {
      const res = await fetchLiveMovieSearch(trimmedQuery, selectedGenres);
      if (cancelled) return;
      setIsSearchingLive(false);
      if (res.ok) {
        setLiveResults({ key: requestKey, results: res.data.results });
      } else {
        setLiveError(res.error);
        setLiveResults(null);
      }
    }, SEARCH_CONFIG.debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedQuery, genreKey, liveKey, useLiveApi, isSignedIn, shortLiveQuery, liveRetry]);

  const activeLiveResults =
    liveResults && liveResults.key === liveKey ? liveResults.results : null;
  const usingLiveResults = useLiveApi && isSignedIn && activeLiveResults !== null;
  const baseList = usingLiveResults && activeLiveResults ? activeLiveResults : catalog;
  const awaitingLive =
    useLiveApi &&
    isSignedIn &&
    !shortLiveQuery &&
    !liveError &&
    activeLiveResults === null;
  const showLiveLoading = !shortLiveQuery && (isSearchingLive || awaitingLive);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return baseList
      .filter((movie) => {
        // Local text matching applies whenever we are showing the curated
        // catalog: local search, short queries, and web-search error fallback.
        if (!usingLiveResults && q && !matchesCatalogQuery(movie, q)) {
          return false;
        }
        if (
          selectedGenres.length > 0 &&
          !selectedGenres.every((g) =>
            movie.genres.some((ag) => ag.toLowerCase() === g.toLowerCase()),
          )
        ) {
          return false;
        }
        // Studio and runtime are only known for Kaze shelf titles.
        if (!usingLiveResults && studio !== 'all') {
          const candidateStudio = movie.production.toLowerCase();
          const studioParts = studio.split(' / ').map((part) => part.toLowerCase());
          if (!studioParts.some((part) => candidateStudio.includes(part))) return false;
        }
        if (movie.score < minScore) return false;
        if (!usingLiveResults) {
          if (lengthFilter === 'short' && (movie.runtimeMin <= 0 || movie.runtimeMin >= 100)) return false;
          if (lengthFilter === 'standard' && (movie.runtimeMin < 100 || movie.runtimeMin > 160)) return false;
          if (lengthFilter === 'long' && movie.runtimeMin <= 160) return false;
        }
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

  function handleQueryChange(value: string) {
    setQuery(value);
    onQueryChange(value);
  }

  function clearFilters() {
    setQuery('');
    onQueryChange('');
    setSelectedGenres([]);
    setLengthFilter('all');
    setStudio('all');
    setMinScore(0);
    setUseLiveApi(false);
    setLiveResults(null);
    setLiveError(null);
  }

  function turnOffLiveSearch() {
    setUseLiveApi(false);
    setLiveResults(null);
    setLiveError(null);
  }

  function enableLiveSearch() {
    if (!isSignedIn) {
      onRequireAuth();
      return;
    }
    setUseLiveApi(true);
  }

  function applyFilters(values: BrowseFilterValues) {
    setQuery(values.query);
    if (values.query !== query) onQueryChange(values.query);
    setSelectedGenres(values.genres);
    setLengthFilter(values.useLiveApi ? 'all' : values.length);
    setStudio(values.useLiveApi ? 'all' : values.studio);
    setMinScore(values.minScore);
    setUseLiveApi(values.useLiveApi);
    setFiltersOpen(false);
  }

  const filterChips: {
    key: string;
    label: string;
    ariaLabel: string;
    onRemove: () => void;
  }[] = [];

  if (query.trim()) {
    filterChips.push({
      key: 'query',
      label: `"${query.trim()}"`,
      ariaLabel: `Remove search ${query.trim()}`,
      onRemove: () => handleQueryChange(''),
    });
  }
  for (const genre of selectedGenres) {
    filterChips.push({
      key: `genre-${genre}`,
      label: genre,
      ariaLabel: `Remove genre ${genre}`,
      onRemove: () => setSelectedGenres((prev) => prev.filter((g) => g !== genre)),
    });
  }
  if (lengthFilter !== 'all') {
    filterChips.push({
      key: 'length',
      label: RUNTIME_LABELS[lengthFilter],
      ariaLabel: `Remove runtime filter ${RUNTIME_LABELS[lengthFilter]}`,
      onRemove: () => setLengthFilter('all'),
    });
  }
  if (studio !== 'all') {
    filterChips.push({
      key: 'studio',
      label: studio,
      ariaLabel: `Remove studio filter ${studio}`,
      onRemove: () => setStudio('all'),
    });
  }
  if (minScore > 0) {
    filterChips.push({
      key: 'score',
      label: `Rating ${minScore.toFixed(1)}+`,
      ariaLabel: `Remove minimum rating ${minScore.toFixed(1)}`,
      onRemove: () => setMinScore(0),
    });
  }
  if (useLiveApi) {
    filterChips.push({
      key: 'live',
      label: 'Beyond Kaze',
      ariaLabel: 'Turn off web search',
      onRemove: turnOffLiveSearch,
    });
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

      {/* Toolbar */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setFiltersOpen(true)}
          aria-haspopup="dialog"
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          Search &amp; filter
          {filterChips.length > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1.5 text-[11px] font-bold tabular-nums text-accent-strong">
              {filterChips.length}
            </span>
          )}
        </button>

        <div className="flex flex-wrap items-center gap-2">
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

      {filterChips.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {filterChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              onClick={chip.onRemove}
              aria-label={chip.ariaLabel}
              className="inline-flex h-11 max-w-full items-center gap-1.5 rounded-full border border-black/12 bg-surface px-3 text-xs font-medium text-ink-soft transition-colors hover:border-black/25 hover:text-ink dark:border-white/12 dark:hover:border-white/25"
            >
              <span className="max-w-[200px] truncate">{chip.label}</span>
              <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
          ))}
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex min-h-11 items-center px-2 text-xs font-medium text-accent-fg hover:underline"
          >
            Clear all
          </button>
        </div>
      )}

      {/* Results header */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
        <p role="status" aria-live="polite" className="tabular-nums">
          {showLiveLoading
            ? 'Searching across the web...'
            : usingLiveResults
              ? `${filtered.length} ${filtered.length === 1 ? 'title' : 'titles'} found across the web`
              : useLiveApi && shortLiveQuery && !liveError
                ? `Type at least ${SEARCH_CONFIG.minQueryLength} characters or pick a genre to search the web`
                : `${filtered.length} ${filtered.length === 1 ? 'title' : 'titles'}`}
        </p>
      </div>

      {liveError && (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/30 bg-accent/10 px-4 py-2.5 text-xs text-accent-fg"
        >
          <span>{liveError}</span>
          <button
            type="button"
            onClick={() => setLiveRetry((count) => count + 1)}
            className="inline-flex min-h-11 items-center rounded-md border border-accent/30 px-3 font-medium transition-colors hover:bg-accent/10"
          >
            Try web search again
          </button>
        </div>
      )}

      {/* Results */}
      {showLiveLoading ? (
        <p className="mt-10 text-sm text-muted">Looking beyond the Kaze shelf...</p>
      ) : filtered.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-black/15 px-6 py-16 text-center dark:border-white/15">
          <h2 className="font-display text-xl font-semibold text-ink">
            {usingLiveResults ? 'No web titles match these filters' : 'No titles match these filters'}
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">
            {usingLiveResults
              ? 'TMDB returned no titles for this search and filter combination. Try a different search term, fewer genres, or a lower minimum rating.'
              : useLiveApi
                ? liveError
                  ? 'Live web search could not be reached right now. Kaze can still search the shelf by title, director, mood, or genre.'
                  : shortLiveQuery
                    ? `Web search needs at least ${SEARCH_CONFIG.minQueryLength} characters. Keep typing, or reset to browse the Kaze shelf.`
                    : 'Try a different title, director, mood, or genre, or lower the minimum rating.'
                : 'Try a different title, director, mood, or genre, or turn on web search to look beyond the Kaze shelf.'}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            {usingLiveResults ? (
              <button
                type="button"
                onClick={turnOffLiveSearch}
                className="inline-flex h-11 items-center rounded-lg bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
              >
                Search the Kaze shelf instead
              </button>
            ) : !useLiveApi ? (
              <button
                type="button"
                onClick={enableLiveSearch}
                className="inline-flex h-11 items-center rounded-lg bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
              >
                Search beyond Kaze
              </button>
            ) : null}
            <button
              type="button"
              onClick={clearFilters}
              className={`inline-flex h-11 items-center rounded-lg px-4 text-xs font-semibold transition-colors ${
                usingLiveResults || !useLiveApi
                  ? 'border border-black/12 bg-surface text-ink hover:bg-black/5 dark:border-white/12 dark:hover:bg-white/6'
                  : 'bg-accent-strong text-white hover:bg-accent-strong-hover'
              }`}
            >
              Reset all filters
            </button>
          </div>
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

      {filtersOpen && (
        <BrowseFilterDialog
          initial={{
            query,
            genres: selectedGenres,
            length: lengthFilter,
            studio,
            minScore,
            useLiveApi,
          }}
          isSignedIn={isSignedIn}
          onClose={() => setFiltersOpen(false)}
          onApply={applyFilters}
          onRequireAuth={onRequireAuth}
        />
      )}
    </div>
  );
}
