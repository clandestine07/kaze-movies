import { Globe, Search, X } from 'lucide-react';
import { useState } from 'react';
import { SEARCH_CONFIG } from '../config/app.config';
import { ALL_GENRES, ALL_PRODUCTION_COMPANIES } from '../data/catalog';
import { OverlayDialog } from './OverlayDialog';

export type LengthFilter = 'all' | 'short' | 'standard' | 'long';

export interface BrowseFilterValues {
  query: string;
  genres: string[];
  length: LengthFilter;
  studio: string;
  minScore: number;
  useLiveApi: boolean;
}

interface BrowseFilterDialogProps {
  initial: BrowseFilterValues;
  isSignedIn: boolean;
  onClose: () => void;
  onApply: (values: BrowseFilterValues) => void;
  onRequireAuth: () => void;
}

export function BrowseFilterDialog({
  initial,
  isSignedIn,
  onClose,
  onApply,
  onRequireAuth,
}: BrowseFilterDialogProps) {
  const [query, setQuery] = useState(initial.query);
  const [genres, setGenres] = useState<string[]>(initial.genres);
  const [length, setLength] = useState<LengthFilter>(initial.length);
  const [studio, setStudio] = useState(initial.studio);
  const [minScore, setMinScore] = useState(initial.minScore);
  const [useLiveApi, setUseLiveApi] = useState(initial.useLiveApi);

  function toggleGenre(genre: string) {
    setGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre],
    );
  }

  function toggleLiveSearch() {
    if (!useLiveApi && !isSignedIn) {
      onRequireAuth();
      return;
    }
    const next = !useLiveApi;
    setUseLiveApi(next);
    if (next) {
      // Runtime and studio data are not available for live TMDB matches.
      setLength('all');
      setStudio('all');
    }
  }

  function resetDraft() {
    setQuery('');
    setGenres([]);
    setLength('all');
    setStudio('all');
    setMinScore(0);
    setUseLiveApi(false);
  }

  function applyDraft() {
    onApply({
      query,
      genres,
      length: useLiveApi ? 'all' : length,
      studio: useLiveApi ? 'all' : studio,
      minScore,
      useLiveApi,
    });
  }

  return (
    <OverlayDialog
      titleId="browse-filter-title"
      title="Search & filter"
      description="Find something specific. Results update when you apply."
      onClose={onClose}
      initialFocusSelector="#browse-search"
      footer={
        <>
          <button
            type="button"
            onClick={resetDraft}
            className="mr-auto inline-flex h-11 items-center rounded-lg px-2 text-xs font-medium text-muted underline-offset-4 transition-colors hover:text-ink hover:underline"
          >
            Reset
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center rounded-lg border border-black/12 bg-surface px-4 text-xs font-medium text-ink transition-colors hover:bg-black/5 dark:border-white/12 dark:hover:bg-white/6"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={applyDraft}
            className="inline-flex h-11 items-center rounded-lg bg-accent-strong px-5 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
          >
            Apply filters
          </button>
        </>
      }
    >
      <div>
        <label htmlFor="browse-search" className="sr-only">
          Search films by title, director, studio, genre, or mood
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
            aria-hidden="true"
          />
          <input
            id="browse-search"
            type="search"
            value={query}
            maxLength={SEARCH_CONFIG.queryMaxLength}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyDraft();
              }
            }}
            placeholder={
              useLiveApi
                ? 'Search TMDB by title, genre, or mood...'
                : 'Search title, director, studio, genre, or mood...'
            }
            className="h-11 w-full rounded-lg border border-black/12 bg-surface pl-10 pr-12 text-sm text-ink placeholder:text-faint focus:border-accent dark:border-white/12"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-lg text-muted transition-colors hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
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
          <p className="text-xs text-muted">
            {useLiveApi
              ? 'Mood and genre words browse TMDB by genre; other text searches titles and keywords. Blank finds popular titles. Runtime and studio filters are hidden for live results.'
              : 'Off searches the hand-picked Kaze collection by title, director, genre, or mood.'}
          </p>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
        {!useLiveApi && (
          <>
            <div>
              <label htmlFor="filter-length" className="block text-xs font-medium text-muted">
                Runtime
              </label>
              <select
                id="filter-length"
                value={length}
                onChange={(e) => setLength(e.target.value as LengthFilter)}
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
          </>
        )}

        <div className="sm:col-span-2">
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
        <p className="text-xs font-medium text-muted">Genres (matches all selected)</p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {ALL_GENRES.map((genre) => {
            const active = genres.includes(genre);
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
    </OverlayDialog>
  );
}
