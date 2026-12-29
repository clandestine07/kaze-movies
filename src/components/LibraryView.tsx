import { Download, FolderPlus, Heart, Plus, Sparkles, Star, Trash2, Upload } from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import type {
  Movie,
  AppView,
  CustomList,
  LibraryEntry,
  WatchStatus,
} from '../types/movie';
import { CUSTOM_LIST_CONFIG, FEATURES_CONFIG, LIBRARY_CONFIG } from '../config/app.config';
import { MovieBriefingPanel } from './MovieBriefingPanel';
import { escapeCsvCell, sanitizeTextInput, validateLibraryImport } from '../utils/validation';
import { PosterArt } from './PosterArt';

interface LibraryViewProps {
  catalog: Movie[];
  library: Record<string, LibraryEntry>;
  customLists: CustomList[];
  onSelectMovie: (movie: Movie) => void;
  onUpdateEntry: (movieId: string, patch: Partial<LibraryEntry>) => void;
  onRemoveEntry: (movieId: string) => void;
  onCreateList: (name: string, description: string) => void;
  onDeleteList: (listId: string) => void;
  onRemoveFromList: (listId: string, movieId: string) => void;
  onImportData: (library: Record<string, LibraryEntry>, lists: CustomList[]) => void;
  onNavigate: (view: AppView) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
}

type LibraryTab = WatchStatus | 'favorites' | 'lists';

const STATUS_LABELS: Record<WatchStatus, string> = {
  watching: 'Watching',
  watchlist: 'Watchlist',
  watched: 'Watched',
  paused: 'Paused',
  dropped: 'Dropped',
};

export function LibraryView({
  catalog,
  library,
  customLists,
  onSelectMovie,
  onUpdateEntry,
  onRemoveEntry,
  onCreateList,
  onDeleteList,
  onRemoveFromList,
  onImportData,
  onNavigate,
  onNotify,
}: LibraryViewProps) {
  const [activeTab, setActiveTab] = useState<LibraryTab>('watching');
  const [newListName, setNewListName] = useState('');
  const [newListDesc, setNewListDesc] = useState('');
  const [listError, setListError] = useState<string | null>(null);
  const [briefingMovie, setBriefingMovie] = useState<Movie | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const byId = useMemo(() => new Map(catalog.map((a) => [a.id, a])), [catalog]);

  const counts = useMemo(() => {
    const entries = Object.values(library);
    return {
      watching: entries.filter((e) => e.status === 'watching').length,
      watchlist: entries.filter((e) => e.status === 'watchlist').length,
      watched: entries.filter((e) => e.status === 'watched').length,
      paused: entries.filter((e) => e.status === 'paused').length,
      dropped: entries.filter((e) => e.status === 'dropped').length,
      favorites: entries.filter((e) => e.favorite).length,
      lists: customLists.length,
    };
  }, [library, customLists]);

  const visibleEntries = useMemo(() => {
    const entries = Object.values(library);
    if (activeTab === 'lists') return [];
    if (activeTab === 'favorites') {
      return entries
        .filter((e) => e.favorite)
        .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    }
    return entries
      .filter((e) => e.status === activeTab)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [library, activeTab]);

  function handleExportJson() {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        schemaVersion: 1,
        library,
        customLists,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kaze-library-backup.json';
    link.click();
    URL.revokeObjectURL(url);
    onNotify('Library exported as JSON backup.', 'success');
  }

  function handleExportCsv() {
    const header = ['Title', 'Year', 'Production', 'Status', 'Runtime (min)', 'Rating', 'Favorite', 'Notes'];
    const rows = Object.values(library).map((entry) => {
      const movie = byId.get(entry.movieId);
      return [
        escapeCsvCell(movie?.title ?? entry.movieId),
        escapeCsvCell(movie?.year ?? ''),
        escapeCsvCell(movie?.production ?? ''),
        escapeCsvCell(STATUS_LABELS[entry.status]),
        escapeCsvCell(movie?.runtimeMin ?? ''),
        escapeCsvCell(entry.rating ?? ''),
        escapeCsvCell(entry.favorite ? 'Yes' : 'No'),
        escapeCsvCell(entry.notes),
      ].join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    // UTF-8 BOM keeps accented titles intact when opened in Excel.
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kaze-library.csv';
    link.click();
    URL.revokeObjectURL(url);
    onNotify('Library exported as formula-safe CSV.', 'success');
  }

  async function handleImportFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (file.size > 512_000) {
      onNotify('Import file is too large (max 500 KB).', 'error');
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      onNotify('Could not read the selected file.', 'error');
      return;
    }
    const res = validateLibraryImport(text, new Set(catalog.map((a) => a.id)));
    if (!res.valid) {
      onNotify(res.error, 'error');
      return;
    }
    onImportData(res.library, res.customLists);
    onNotify(`Imported ${res.importedCount} validated library entries.`, 'success');
  }

  function handleCreateListSubmit(e: FormEvent) {
    e.preventDefault();
    const name = sanitizeTextInput(newListName, CUSTOM_LIST_CONFIG.nameMaxLength);
    if (name.length < CUSTOM_LIST_CONFIG.nameMinLength) {
      setListError(`List name must be at least ${CUSTOM_LIST_CONFIG.nameMinLength} characters.`);
      return;
    }
    setListError(null);
    onCreateList(name, sanitizeTextInput(newListDesc, 180));
    setNewListName('');
    setNewListDesc('');
  }

  const tabs: { id: LibraryTab; label: string; count: number }[] = [
    { id: 'watching', label: 'Watching', count: counts.watching },
    { id: 'watchlist', label: 'Watchlist', count: counts.watchlist },
    { id: 'watched', label: 'Watched', count: counts.watched },
    { id: 'favorites', label: 'Favorites', count: counts.favorites },
    { id: 'paused', label: 'Paused', count: counts.paused },
    { id: 'dropped', label: 'Dropped', count: counts.dropped },
    { id: 'lists', label: 'Custom Lists', count: counts.lists },
  ];

  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-black/10 pb-6 dark:border-white/10 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink ">
            My Library
          </h1>
          <p className="mt-1 text-sm text-muted ">
            Track watched movies, rate titles, curate themed lists, and back up your data securely.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-black/12 bg-surface px-3 text-xs font-medium text-ink hover:bg-black/5 dark:border-white/12   dark:hover:bg-white/6 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-black/12 bg-surface px-3 text-xs font-medium text-ink hover:bg-black/5 dark:border-white/12   dark:hover:bg-white/6 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-black/12 bg-surface px-3 text-xs font-medium text-ink hover:bg-black/5 dark:border-white/12   dark:hover:bg-white/6 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="sr-only"
            aria-label="Import library JSON file"
          />
        </div>
      </div>

      {/* Status Tabs */}
      <div
        className="rail-scroll mt-6 flex items-center gap-1 overflow-x-auto border-b border-black/10 pb-2 dark:border-white/10"
        role="tablist"
        aria-label="Library sections"
      >
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-accent text-white'
                  : 'text-muted hover:text-ink '
              }`}
            >
              {tab.label} <span className="ml-1 font-mono tabular-nums opacity-80">{tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* Custom Lists Tab */}
      {activeTab === 'lists' ? (
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <form
            onSubmit={handleCreateListSubmit}
            className="rounded-xl border border-black/10 bg-surface p-6 dark:border-white/10  lg:col-span-4 self-start"
          >
            <div className="flex items-center gap-2">
              <FolderPlus className="h-4 w-4 text-accent" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-ink ">
                Create Custom List
              </h2>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label htmlFor="new-list-name" className="block text-xs font-medium text-muted ">
                  List title
                </label>
                <input
                  id="new-list-name"
                  type="text"
                  maxLength={CUSTOM_LIST_CONFIG.nameMaxLength}
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="e.g. Cozy Sunday Watches"
                  className="mt-1 h-10 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-sm text-ink dark:border-white/12  "
                />
              </div>
              <div>
                <label htmlFor="new-list-desc" className="block text-xs font-medium text-muted ">
                  Short description
                </label>
                <textarea
                  id="new-list-desc"
                  rows={2}
                  maxLength={CUSTOM_LIST_CONFIG.descriptionMaxLength}
                  value={newListDesc}
                  onChange={(e) => setNewListDesc(e.target.value)}
                  placeholder="Optional theme or curation note"
                  className="mt-1 w-full rounded-lg border border-black/12 bg-surface-raised px-3 py-2 text-sm text-ink dark:border-white/12  "
                />
              </div>
              {listError && <p className="text-xs text-accent">{listError}</p>}
              <button
                type="submit"
                className="inline-flex h-10 w-full items-center justify-center rounded-lg bg-accent text-xs font-semibold text-white hover:bg-accent-hover"
              >
                Create list
              </button>
            </div>
          </form>

          <div className="space-y-4 lg:col-span-8">
            {customLists.length === 0 ? (
              <div className="rounded-xl border border-dashed border-black/15 p-12 text-center dark:border-white/15">
                <p className="font-display text-lg font-semibold text-ink ">
                  No custom lists yet
                </p>
                <p className="mt-1 text-sm text-muted ">
                  Create a themed list on the left and add titles from any movie detail page.
                </p>
              </div>
            ) : (
              customLists.map((list) => (
                <div
                  key={list.id}
                  className="rounded-xl border border-black/10 bg-surface p-5 dark:border-white/10 "
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="font-display text-xl font-bold text-ink ">
                        {list.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-muted ">
                        {list.description || 'Curated personal shelf'} ·{' '}
                        <span className="font-mono tabular-nums">{list.movieIds.length} titles</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteList(list.id)}
                      aria-label={`Delete list ${list.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-md text-faint hover:bg-accent/10 hover:text-accent"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {list.movieIds.length > 0 ? (
                    <div className="mt-4 flex flex-wrap gap-2">
                      {list.movieIds.map((id) => {
                        const movie = byId.get(id);
                        if (!movie) return null;
                        return (
                          <div
                            key={id}
                            className="inline-flex items-center gap-2 rounded-lg border border-black/10 px-3 py-1.5 text-xs dark:border-white/10"
                          >
                            <button
                              type="button"
                              onClick={() => onSelectMovie(movie)}
                              className="font-medium text-ink hover:text-accent "
                            >
                              {movie.title}
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveFromList(list.id, id)}
                              aria-label={`Remove ${movie.title} from ${list.name}`}
                              className="text-faint hover:text-accent"
                            >
                              ×
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-faint ">
                      Open any movie detail modal to add titles to this list.
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="mt-10 rounded-xl border border-dashed border-black/15 px-6 py-16 text-center dark:border-white/15">
          <h2 className="font-display text-xl font-semibold text-ink ">
            Nothing here yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted ">
            Discover recommendations tuned to your taste or browse the catalog to start tracking titles here.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="mt-6 inline-flex h-10 items-center rounded-lg bg-accent px-4 text-xs font-semibold text-white hover:bg-accent-hover"
          >
            Discover titles
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {visibleEntries.map((entry) => {
            const movie = byId.get(entry.movieId);
            if (!movie) return null;

            return (
              <div
                key={entry.movieId}
                className="flex flex-col gap-4 rounded-xl border border-black/10 bg-surface p-4 dark:border-white/10  sm:flex-row sm:items-center"
              >
                <div className="flex flex-1 items-center gap-4 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(movie)}
                    aria-label={`Open ${movie.title}`}
                    className="h-20 w-14 shrink-0 overflow-hidden rounded-md border border-black/10 dark:border-white/10"
                  >
                    <PosterArt movie={movie} variant="poster" compact />
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectMovie(movie)}
                      className="text-left font-display text-base font-bold text-ink hover:text-accent  truncate block max-w-full"
                    >
                      {movie.title}
                    </button>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-muted ">
                      {movie.year} · {movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'} · {movie.production} · ★ {movie.score.toFixed(1)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  <label className="sr-only" htmlFor={`status-${entry.movieId}`}>
                    Status for {movie.title}
                  </label>
                  <select
                    id={`status-${entry.movieId}`}
                    value={entry.status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as WatchStatus;
                      onUpdateEntry(entry.movieId, {
                        status: nextStatus,
                      });
                    }}
                    className="h-9 rounded-md border border-black/12 bg-surface-raised px-2.5 text-xs text-ink dark:border-white/12  "
                  >
                    {Object.entries(STATUS_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>

                  <label className="sr-only" htmlFor={`rating-${entry.movieId}`}>
                    Rating for {movie.title}
                  </label>
                  <div className="inline-flex h-9 items-center gap-1 rounded-md border border-black/12 px-2 dark:border-white/12">
                    <Star className="h-3 w-3 fill-accent text-accent" aria-hidden="true" />
                    <select
                      id={`rating-${entry.movieId}`}
                      value={entry.rating ?? ''}
                      onChange={(e) =>
                        onUpdateEntry(entry.movieId, {
                          rating: e.target.value ? Number(e.target.value) : null,
                        })
                      }
                      className="bg-transparent font-mono text-xs tabular-nums text-ink "
                    >
                      <option value="">Rate</option>
                      {Array.from(
                        { length: LIBRARY_CONFIG.ratingMax - LIBRARY_CONFIG.ratingMin + 1 },
                        (_, i) => LIBRARY_CONFIG.ratingMax - i,
                      ).map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>

                  {FEATURES_CONFIG.aiMovieBriefingEnabled && entry.status !== 'watched' && (
                    <button
                      type="button"
                      onClick={() => setBriefingMovie(movie)}
                      aria-label={`Movie briefing for ${movie.title}`}
                      className="inline-flex h-9 items-center gap-1 rounded-md border border-black/12 px-2.5 text-xs font-medium text-ink-soft hover:border-accent hover:text-accent dark:border-white/12 "
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Briefing
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onUpdateEntry(entry.movieId, { favorite: !entry.favorite })}
                    aria-label={`Toggle favorite for ${movie.title}`}
                    className={`flex h-9 w-9 items-center justify-center rounded-md border transition-colors ${
                      entry.favorite
                        ? 'border-accent text-accent bg-accent/10'
                        : 'border-black/12 text-faint hover:text-ink dark:border-white/12 '
                    }`}
                  >
                    <Heart className={`h-4 w-4 ${entry.favorite ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemoveEntry(entry.movieId)}
                    aria-label={`Remove ${movie.title} from library`}
                    className="flex h-9 w-9 items-center justify-center rounded-md border border-black/12 text-faint hover:border-accent/40 hover:text-accent dark:border-white/12 "
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
      {briefingMovie && (
        <MovieBriefingPanel movie={briefingMovie} onClose={() => setBriefingMovie(null)} />
      )}
    </div>
  );
}
