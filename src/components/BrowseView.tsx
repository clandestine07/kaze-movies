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
  onSelectMovie: (movie: Movie) => void;
  onQuickToggle: (movie: Movie) => void;
}

type SortOption = 'score' | 'popularity' | 'newest' | 'shortest';
type LengthFilter = 'all' | 'short' | 'standard' | 'long';

export function BrowseView({
  catalog,
  library,
  onSelectMovie,
  onQuickToggle,
}: BrowseViewProps) {
  const [query, setQuery] = useState('');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [lengthFilter, setLengthFilter] = useState<LengthFilter>('all');
  const [studio, setStudio] = useState('all');
  const [minScore, setMinScore] = useState(0);
  const [sortBy, setSortBy] = useState<SortOption>('score');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [filtersOpen, setFiltersOpen] = useState(true);

  const [useLiveApi, setUseLiveApi] = useState(false);
  const [liveResults, setLiveResults] = useState<Movie[] | null>(null);
  const [liveSource, setLiveSource] = useState<'tmdb' | 'cache' | 'curated' | null>(null);
  const [isSearchingLive, setIsSearchingLive] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);

  const activeGenreForLive = selectedGenres[0] ?? '';

  useEffect(() => {
    const trimmed = query.trim();
    if (!useLiveApi || (trimmed.length < SEARCH_CONFIG.minQueryLength && !activeGenreForLive)) {
      setLiveResults(null);
      setLiveSource(null);
      setLiveError(null);
      setIsSearchingLive(false);
      return;
    }

    let cancelled = false;
    // Show the loading state immediately so stale results from the previous
    // query are not presented as if they match the new input.
    setIsSearchingLive(true);
    setLiveError(null);
    const timer = setTimeout(async () => {
      const res = await fetchLiveMovieSearch(trimmed, activeGenreForLive);
      if (cancelled) return;
      setIsSearchingLive(false);
      if (res.ok) {
        setLiveResults(res.data.results);
        setLiveSource(res.data.source);
      } else {
        setLiveError(res.error);
        setLiveResults(null);
        setLiveSource(null);
      }
    }, SEARCH_CONFIG.debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, useLiveApi, activeGenreForLive]);

  const usingLiveResults = useLiveApi && liveResults !== null;
  const baseList = usingLiveResults && liveResults ? liveResults : catalog;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return baseList
      .filter((movie) => {
        // Local text matching applies whenever we are showing the curated
        // catalog: local search, short queries, and live-API error fallback.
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

  function toggleGenre(genre: string) {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre],
    );
  }

  function clearFilters() {
    setQuery('');
    setSelectedGenres([]);
    setLengthFilter('all');
    setStudio('all');
    setMinScore(0);
    setLiveResults(null);
    setLiveSource(null);
    setLiveError(null);
  }

  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-2 border-b border-black/10 pb-6 dark:border-white/10">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#141518] dark:text-[#f5f3ee]">
          Browse Catalog
        </h1>
        <p className="text-sm text-[#5d626b] dark:text-[#9ba1a6]">
          Search our curated editorial collection or toggle live TMDB search via our secured server proxy.
        </p>
      </div>

      {/* Search & Primary Toolbar */}
      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 min-w-0 max-w-xl">
          <label htmlFor="browse-search" className="sr-only">
            Search movie by title, production company, genre, or theme
          </label>
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#696f78] dark:text-[#868d96]"
            aria-hidden="true"
          />
          <input
            id="browse-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              useLiveApi
                ? 'Search live TMDB index (e.g. Dune, Parasite)...'
                : 'Search title, production company, director, or theme...'
            }
            className="h-11 w-full rounded-lg border border-black/12 bg-white pl-10 pr-4 text-sm text-[#141518] placeholder:text-[#7c828b] focus:border-[#e5484d] dark:border-white/12 dark:bg-[#13151b] dark:text-[#f5f3ee]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setUseLiveApi((prev) => !prev)}
            aria-pressed={useLiveApi}
            className={`inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap ${
              useLiveApi
                ? 'border-[#e5484d] bg-[#e5484d]/12 text-[#c8353a] dark:text-[#ff7b7f]'
                : 'border-black/12 bg-white text-[#474c54] hover:bg-black/5 dark:border-white/12 dark:bg-[#13151b] dark:text-[#b4b9c0]'
            }`}
          >
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            {useLiveApi ? 'Live API: On' : 'Live API search'}
          </button>

          <button
            type="button"
            onClick={() => setFiltersOpen((prev) => !prev)}
            aria-expanded={filtersOpen}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-black/12 bg-white px-3 text-xs font-medium text-[#141518] transition-colors hover:bg-black/5 dark:border-white/12 dark:bg-[#13151b] dark:text-[#f5f3ee] dark:hover:bg-white/6 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            Filters
          </button>

          <label htmlFor="browse-sort" className="sr-only">
            Sort results
          </label>
          <select
            id="browse-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="h-10 rounded-lg border border-black/12 bg-white px-3 text-xs font-medium text-[#141518] dark:border-white/12 dark:bg-[#13151b] dark:text-[#f5f3ee]"
          >
            <option value="score">Highest rated</option>
            <option value="popularity">Most popular</option>
            <option value="newest">Newest release</option>
            <option value="shortest">Shortest watch</option>
          </select>

          <div className="flex items-center rounded-lg border border-black/12 bg-white p-0.5 dark:border-white/12 dark:bg-[#13151b]">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Poster grid view"
              aria-pressed={viewMode === 'grid'}
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                viewMode === 'grid'
                  ? 'bg-[#e5484d] text-white'
                  : 'text-[#5d626b] dark:text-[#9ba1a6]'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Editorial list view"
              aria-pressed={viewMode === 'list'}
              className={`flex h-8 w-8 items-center justify-center rounded-md transition-colors ${
                viewMode === 'list'
                  ? 'bg-[#e5484d] text-white'
                  : 'text-[#5d626b] dark:text-[#9ba1a6]'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Multi-Facet Filter Bar */}
      {filtersOpen && (
        <div className="mt-4 rounded-xl border border-black/10 bg-white/80 p-5 dark:border-white/10 dark:bg-[#111318]">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div>
              <label htmlFor="filter-length" className="block text-xs font-medium text-[#5d626b] dark:text-[#9ba1a6]">
                Runtime
              </label>
              <select
                id="filter-length"
                value={lengthFilter}
                onChange={(e) => setLengthFilter(e.target.value as LengthFilter)}
                className="mt-1.5 h-10 w-full rounded-lg border border-black/12 bg-white px-3 text-xs text-[#141518] dark:border-white/12 dark:bg-[#171a22] dark:text-[#f5f3ee]"
              >
                <option value="all">Any runtime</option>
                <option value="short">Short (under 100 min)</option>
                <option value="standard">Standard (100–160 min)</option>
                <option value="long">Long-form (over 160 min)</option>
              </select>
            </div>

            <div>
              <label htmlFor="filter-studio" className="block text-xs font-medium text-[#5d626b] dark:text-[#9ba1a6]">
                Production company
              </label>
              <select
                id="filter-studio"
                value={studio}
                onChange={(e) => setStudio(e.target.value)}
                className="mt-1.5 h-10 w-full rounded-lg border border-black/12 bg-white px-3 text-xs text-[#141518] dark:border-white/12 dark:bg-[#171a22] dark:text-[#f5f3ee]"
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
              <label htmlFor="filter-score" className="flex items-center justify-between text-xs font-medium text-[#5d626b] dark:text-[#9ba1a6]">
                <span>Minimum rating</span>
                <span className="font-mono tabular-nums text-[#141518] dark:text-[#f5f3ee]">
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
                className="kaze-slider mt-4 w-full"
              />
            </div>
          </div>

          <div className="mt-5 border-t border-black/8 pt-4 dark:border-white/8">
            <p className="mb-2.5 text-xs font-medium text-[#5d626b] dark:text-[#9ba1a6]">
              Genres (match all selected)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ALL_GENRES.map((genre) => {
                const active = selectedGenres.includes(genre);
                return (
                  <button
                    key={genre}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleGenre(genre)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#e5484d] bg-[#e5484d] text-white'
                        : 'border-black/10 text-[#474c54] hover:border-black/25 dark:border-white/10 dark:text-[#b4b9c0] dark:hover:border-white/25'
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

      {/* Results Header */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[#5d626b] dark:text-[#9ba1a6]">
        <div className="flex items-center gap-2 font-mono tabular-nums">
          <span>
            {isSearchingLive ? 'Searching live catalog...' : `${filtered.length} titles`}
          </span>
          {liveSource && (
            <>
              <span aria-hidden="true">·</span>
              <span>
                Source:{' '}
                {liveSource === 'tmdb'
                  ? 'TMDB Live API'
                  : liveSource === 'cache'
                    ? 'Server cache'
                    : 'Curated fallback'}
              </span>
            </>
          )}
        </div>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center gap-1 font-medium text-[#e5484d] hover:underline"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Clear all filters
          </button>
        )}
      </div>

      {liveError && (
        <p className="mt-3 rounded-lg border border-[#e5484d]/30 bg-[#e5484d]/10 px-4 py-2.5 text-xs text-[#c8353a] dark:text-[#ff8a8e]">
          {liveError}
        </p>
      )}

      {/* Results Grid / List / Empty */}
      {isSearchingLive ? (
        <div className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="aspect-3/4 rounded-lg bg-black/10 dark:bg-white/8" />
              <div className="mt-3 h-4 w-3/4 rounded bg-black/10 dark:bg-white/8" />
              <div className="mt-2 h-3 w-1/2 rounded bg-black/8 dark:bg-white/6" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-black/15 px-6 py-16 text-center dark:border-white/15">
          <h2 className="font-display text-xl font-semibold text-[#141518] dark:text-[#f5f3ee]">
            No titles match these filters
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#5d626b] dark:text-[#9ba1a6]">
            Try broadening your genre selection, lowering the minimum rating, or toggling Live API search for obscure titles.
          </p>
          <button
            type="button"
            onClick={clearFilters}
            className="mt-6 inline-flex h-10 items-center rounded-lg bg-[#e5484d] px-4 text-xs font-semibold text-white hover:bg-[#cf393e]"
          >
            Reset all filters
          </button>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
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
        <div className="mt-6 divide-y divide-black/8 rounded-xl border border-black/10 bg-white dark:divide-white/8 dark:border-white/10 dark:bg-[#111318]">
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
                  className="h-20 w-14 shrink-0 overflow-hidden rounded-md border border-black/10 dark:border-white/10"
                >
                  <PosterArt movie={movie} variant="poster" compact />
                </button>
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(movie)}
                    className="text-left font-display text-base font-semibold text-[#141518] hover:text-[#e5484d] dark:text-[#f5f3ee] truncate block max-w-full"
                  >
                    {movie.title}
                  </button>
                  <p className="mt-0.5 text-xs text-[#5d626b] dark:text-[#9ba1a6] font-mono tabular-nums">
                    {movie.year} · {movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'} · {movie.production}
                  </p>
                  <p className="mt-1 text-xs text-[#696f78] dark:text-[#868d96] line-clamp-1">
                    {movie.genres.join(' · ')} — {movie.overview}
                  </p>
                </div>
                <div className="hidden sm:flex items-center gap-1 font-mono text-sm tabular-nums text-[#141518] dark:text-[#f5f3ee] shrink-0">
                  <Star className="h-3.5 w-3.5 fill-[#d9a441] text-[#d9a441]" aria-hidden="true" />
                  {movie.score.toFixed(1)}
                </div>
                <button
                  type="button"
                  onClick={() => onQuickToggle(movie)}
                  aria-label={isSaved ? `Remove ${movie.title}` : `Save ${movie.title}`}
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    isSaved
                      ? 'border-[#e5484d] bg-[#e5484d] text-white'
                      : 'border-black/15 text-[#474c54] hover:bg-black/5 dark:border-white/15 dark:text-[#b4b9c0] dark:hover:bg-white/6'
                  }`}
                >
                  {isSaved ? <Check className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
