import { Dices, RefreshCw, Sliders, Star } from 'lucide-react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { FEATURES_CONFIG, RECOMMENDATION_CONFIG, TASTE_PROFILE_CONFIG } from '../config/app.config';
import { ALL_GENRES } from '../data/catalog';
import { MOODS } from '../data/collections';
import type {
  Movie,
  LibraryEntry,
  MoodKey,
  TasteAxes,
  TasteProfile,
} from '../types/movie';
import {
  blendTwoTitles,
  filterTasteReadyCatalog,
  pickSurpriseRecommendation,
  recommendForProfile,
} from '../utils/recommender';
import { MovieCard } from './MovieCard';
import { PosterArt } from './PosterArt';
import { TastePilotPanel } from './TastePilotPanel';

interface MatcherViewProps {
  catalog: Movie[];
  library: Record<string, LibraryEntry>;
  tasteProfile: TasteProfile;
  onUpdateProfile: (profile: TasteProfile) => void;
  onSelectMovie: (movie: Movie) => void;
  onQuickToggle: (movie: Movie) => void;
}

type MatcherTab = 'blend' | 'calibrate' | 'surprise';

const MATCHER_TABS: { id: MatcherTab; label: string }[] = [
  { id: 'blend', label: 'Blend' },
  { id: 'calibrate', label: 'Calibrate' },
  { id: 'surprise', label: 'Surprise' },
];

const AXIS_LABELS: { key: keyof TasteAxes; label: string; low: string; high: string }[] = [
  { key: 'pacing', label: 'Pacing', low: 'Slow burn', high: 'Relentless' },
  { key: 'tone', label: 'Emotional tone', low: 'Lighthearted', high: 'Somber' },
  { key: 'scale', label: 'Story scale', low: 'Intimate study', high: 'Epic world' },
  { key: 'style', label: 'Visual style', low: 'Grounded', high: 'Surreal' },
];

export function MatcherView({
  catalog,
  library,
  tasteProfile,
  onUpdateProfile,
  onSelectMovie,
  onQuickToggle,
}: MatcherViewProps) {
  const [tab, setTab] = useState<MatcherTab>('blend');
  const [showPilot, setShowPilot] = useState(false);
  // Live-search-only titles carry placeholder taste vectors; keep them out of
  // every taste-scored surface until they have real calibration metadata.
  const tasteCatalog = useMemo(() => filterTasteReadyCatalog(catalog), [catalog]);

  // Blend comparator state
  const [titleAId, setTitleAId] = useState('interstellar');
  const [titleBId, setTitleBId] = useState('parasite');
  const [ratioA, setRatioA] = useState(55);
  const [maxRuntimeBlend, setMaxRuntimeBlend] = useState<number | null>(null);
  const [hideTracked, setHideTracked] = useState(false);

  // Surprise me state
  const [surpriseMood, setSurpriseMood] = useState<MoodKey | 'any'>('any');
  const [surpriseMaxRuntime, setSurpriseMaxRuntime] = useState<number | null>(180);
  const [surpriseExcludeWatched, setSurpriseExcludeWatched] = useState(true);
  const [surprisePick, setSurprisePick] = useState<Movie | null>(() =>
    pickSurpriseRecommendation(tasteCatalog, library, {
      mood: 'any',
      maxRuntimeMin: 180,
      excludeWatched: true,
    }),
  );

  const titleA = tasteCatalog.find((a) => a.id === titleAId) ?? tasteCatalog[0];
  const titleB = tasteCatalog.find((a) => a.id === titleBId) ?? null;

  const blendedResults = useMemo(
    () =>
      blendTwoTitles(tasteCatalog, titleA, titleB?.id === titleA.id ? null : titleB, ratioA, {
        excludedGenres: tasteProfile.excludedGenres,
        maxRuntimeMin: maxRuntimeBlend,
        excludeIds: hideTracked ? new Set(Object.keys(library)) : undefined,
        limit: RECOMMENDATION_CONFIG.matcherLimit,
      }),
    [tasteCatalog, titleA, titleB, ratioA, tasteProfile.excludedGenres, maxRuntimeBlend, hideTracked, library],
  );

  const calibratedResults = useMemo(
    () =>
      recommendForProfile(tasteCatalog, tasteProfile, library, {
        excludeLibrary: false,
        limit: RECOMMENDATION_CONFIG.surpriseLimit,
      }),
    [tasteCatalog, tasteProfile, library],
  );

  const manualCalibration = Boolean(tasteProfile.calibratedAt);

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    let nextIndex = index;
    if (e.key === 'ArrowLeft') nextIndex = (index - 1 + MATCHER_TABS.length) % MATCHER_TABS.length;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % MATCHER_TABS.length;
    if (e.key === 'Home') nextIndex = 0;
    if (e.key === 'End') nextIndex = MATCHER_TABS.length - 1;
    setTab(MATCHER_TABS[nextIndex].id);
    e.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('[role="tab"]')
      [nextIndex]?.focus();
  }

  function toggleFavoriteSeed(id: string) {
    const exists = tasteProfile.favoriteMovieIds.includes(id);
    if (!exists && tasteProfile.favoriteMovieIds.length >= TASTE_PROFILE_CONFIG.favoriteMovieIdsMaxLength) return;
    const next = exists
      ? tasteProfile.favoriteMovieIds.filter((item) => item !== id)
      : [...tasteProfile.favoriteMovieIds, id];
    onUpdateProfile({
      ...tasteProfile,
      favoriteMovieIds: next,
    });
  }

  function toggleExcludedGenre(genre: string) {
    const exists = tasteProfile.excludedGenres.includes(genre);
    const next = exists
      ? tasteProfile.excludedGenres.filter((g) => g !== genre)
      : [...tasteProfile.excludedGenres, genre];
    onUpdateProfile({ ...tasteProfile, excludedGenres: next });
  }

  function updateAxis(key: keyof TasteAxes, value: number) {
    // First manual adjustment snapshots the currently displayed axes and moves
    // the profile into manual calibration mode so the library average can no
    // longer override the user's explicit choices.
    onUpdateProfile({
      ...tasteProfile,
      axes: { ...tasteProfile.axes, [key]: value },
      calibratedAt: new Date().toISOString(),
    });
  }

  function rollSurprise() {
    const next = pickSurpriseRecommendation(tasteCatalog, library, {
      mood: surpriseMood,
      maxRuntimeMin: surpriseMaxRuntime,
      excludeWatched: surpriseExcludeWatched,
    });
    setSurprisePick(next);
  }

  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-black/10 pb-6 dark:border-white/10 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink">For You</h1>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
            Blend two films you love, tune what you are in the mood for, or let us pick tonight&apos;s
            movie.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 self-start rounded-lg bg-black/[0.05] p-1 dark:bg-white/[0.06]"
          role="tablist"
          aria-label="For You tools"
        >
          {MATCHER_TABS.map((item, index) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                id={`foryou-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`foryou-panel-${item.id}`}
                tabIndex={active ? 0 : -1}
                onClick={() => setTab(item.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={`min-h-11 shrink-0 whitespace-nowrap rounded-md px-4 text-xs font-medium transition-colors ${
                  active ? 'bg-accent-strong text-white' : 'text-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {FEATURES_CONFIG.aiTastePilotEnabled && (
        <section className="mt-6 rounded-xl border border-black/10 bg-surface p-5 dark:border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-ink">TastePilot AI</h2>
              <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted">
                Tell it how much time you have and how you feel. It plans the session from your
                taste profile and library.
              </p>
            </div>
            <button
              type="button"
              aria-expanded={showPilot}
              aria-controls="tastepilot-panel"
              onClick={() => setShowPilot((prev) => !prev)}
              className="inline-flex h-11 shrink-0 items-center rounded-lg border border-black/12 bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:bg-black/5 dark:border-white/12 dark:hover:bg-white/6"
            >
              {showPilot ? 'Hide TastePilot' : 'Open TastePilot'}
            </button>
          </div>
          {showPilot && (
            <div id="tastepilot-panel">
              <TastePilotPanel catalog={catalog} onSelectMovie={onSelectMovie} />
            </div>
          )}
        </section>
      )}

      {/* TAB 1: Blend */}
      <div
        id="foryou-panel-blend"
        role="tabpanel"
        aria-labelledby="foryou-tab-blend"
        hidden={tab !== 'blend'}
        className="mt-8 space-y-10"
      >
        <div className="rounded-xl border border-black/10 bg-surface p-6 dark:border-white/10">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-end">
            <div>
              <label htmlFor="blend-a" className="block text-xs font-medium text-muted">
                First film
              </label>
              <select
                id="blend-a"
                value={titleAId}
                onChange={(e) => setTitleAId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-sm text-ink dark:border-white/12"
              >
                {tasteCatalog.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.year})
                  </option>
                ))}
              </select>
            </div>

            <div className="px-1">
              <div className="flex items-center justify-between text-xs tabular-nums">
                <span className="max-w-[44%] truncate text-ink">{ratioA}%</span>
                <span className="text-muted">Blend ratio</span>
                <span className="max-w-[44%] truncate text-ink">{100 - ratioA}%</span>
              </div>
              <input
                type="range"
                aria-label="Adjust blend weight between the two films"
                min={0}
                max={100}
                value={ratioA}
                onChange={(e) => setRatioA(Number(e.target.value))}
                className="kaze-slider mt-1 w-full"
              />
            </div>

            <div>
              <label htmlFor="blend-b" className="block text-xs font-medium text-muted">
                Second film
              </label>
              <select
                id="blend-b"
                value={titleBId}
                onChange={(e) => setTitleBId(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-sm text-ink dark:border-white/12"
              >
                {tasteCatalog.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title} ({a.year})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-black/8 pt-4 text-xs dark:border-white/8">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-ink-soft">
                <input
                  type="checkbox"
                  checked={hideTracked}
                  onChange={(e) => setHideTracked(e.target.checked)}
                  className="h-4 w-4 accent-accent"
                />
                Hide titles already in my library
              </label>
              <div className="flex items-center gap-2">
                <span className="text-muted">Max runtime</span>
                <select
                  aria-label="Maximum runtime in minutes"
                  value={maxRuntimeBlend ?? ''}
                  onChange={(e) => setMaxRuntimeBlend(e.target.value ? Number(e.target.value) : null)}
                  className="h-11 rounded-lg border border-black/12 bg-surface-raised px-3 text-xs text-ink dark:border-white/12"
                >
                  <option value="">Any</option>
                  <option value="100">Under 100 min</option>
                  <option value="140">Up to 140 min</option>
                  <option value="180">Up to 180 min</option>
                </select>
              </div>
            </div>
            <p className="tabular-nums text-muted">
              Showing top {blendedResults.length} matches
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {blendedResults.map(({ movie, match }) => (
            <div
              key={movie.id}
              className="flex gap-4 rounded-xl border border-black/10 bg-surface p-4 transition-colors hover:border-black/25 dark:border-white/10 dark:hover:border-white/20"
            >
              <button
                type="button"
                onClick={() => onSelectMovie(movie)}
                aria-label={`Open details for ${movie.title}`}
                className="aspect-[2/3] w-24 shrink-0 overflow-hidden rounded-lg border border-black/10 dark:border-white/10"
              >
                <PosterArt movie={movie} variant="poster" compact />
              </button>
              <div className="flex min-w-0 flex-1 flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectMovie(movie)}
                      className="min-h-11 min-w-11 truncate text-left font-display text-lg font-bold text-ink transition-colors hover:text-accent-hover"
                    >
                      {movie.title}
                    </button>
                    <span className="mt-2 shrink-0 text-sm font-semibold tabular-nums text-accent-fg">
                      {match.total}%
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span className="tabular-nums">{movie.year}</span>
                    <span>{movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'}</span>
                    <span>{movie.production}</span>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-soft">
                    {match.reasons.map((reason, idx) => (
                      <span key={reason}>
                        {idx > 0 ? ', ' : ''}
                        {reason}
                      </span>
                    ))}
                  </p>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-3 border-t border-black/8 pt-3 text-[11px] tabular-nums dark:border-white/8">
                  <div>
                    <div className="flex justify-between text-muted">
                      <span>Themes</span>
                      <span>{match.themeScore}</span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-black/10 dark:bg-white/10">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${match.themeScore}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-muted">
                      <span>Tone</span>
                      <span>{match.toneScore}</span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-black/10 dark:bg-white/10">
                      <div className="h-full rounded-full bg-warning" style={{ width: `${match.toneScore}%` }} />
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-muted">
                      <span>Pacing</span>
                      <span>{match.pacingScore}</span>
                    </div>
                    <div className="mt-1 h-1 rounded-full bg-black/10 dark:bg-white/10">
                      <div className="h-full rounded-full bg-muted" style={{ width: `${match.pacingScore}%` }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* TAB 2: Calibrate */}
      <div
        id="foryou-panel-calibrate"
        role="tabpanel"
        aria-labelledby="foryou-tab-calibrate"
        hidden={tab !== 'calibrate'}
        className="mt-8 space-y-10"
      >
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="rounded-xl border border-black/10 bg-surface p-6 dark:border-white/10 lg:col-span-5">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-accent-fg" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-ink">Preference axes</h2>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
                  manualCalibration
                    ? 'border-accent/40 bg-accent/10 text-accent-fg'
                    : 'border-black/12 bg-black/[0.03] text-muted dark:border-white/12 dark:bg-white/[0.04]'
                }`}
              >
                {manualCalibration ? 'Manual calibration' : 'Auto from your library ratings'}
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Drag a slider and your picks update right away. Changing any slider locks in manual
              calibration, so your library average no longer overrides your choice.
            </p>

            <div className="mt-6 space-y-5">
              {AXIS_LABELS.map((axis) => (
                <div key={axis.key}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-ink">{axis.label}</span>
                    <span className="tabular-nums text-muted">
                      {Math.round(tasteProfile.axes[axis.key] * 100)}
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={axis.label}
                    min={0}
                    max={1}
                    step={0.05}
                    value={tasteProfile.axes[axis.key]}
                    onChange={(e) => updateAxis(axis.key, Number(e.target.value))}
                    className="kaze-slider mt-1 w-full"
                  />
                  <div className="mt-1 flex justify-between text-[11px] text-faint">
                    <span>{axis.low}</span>
                    <span>{axis.high}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-7 border-t border-black/8 pt-5 dark:border-white/8">
              <p className="text-xs font-medium text-ink">Exclude genres</p>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {ALL_GENRES.map((genre) => {
                  const active = tasteProfile.excludedGenres.includes(genre);
                  return (
                    <button
                      key={genre}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleExcludedGenre(genre)}
                      className={`min-h-11 rounded-md border px-3 text-xs transition-colors ${
                        active
                          ? 'border-accent-strong bg-accent-strong text-white'
                          : 'border-black/10 text-muted hover:border-black/25 dark:border-white/10 dark:hover:border-white/25'
                      }`}
                    >
                      {genre}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-black/10 bg-surface p-6 dark:border-white/10 lg:col-span-7">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-bold text-ink">
                  Anchor favorites ({tasteProfile.favoriteMovieIds.length}/6)
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Pick up to six films that represent your gold standard.
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {tasteCatalog.slice(0, 15).map((movie) => {
                const selected = tasteProfile.favoriteMovieIds.includes(movie.id);
                const atLimit =
                  !selected &&
                  tasteProfile.favoriteMovieIds.length >= TASTE_PROFILE_CONFIG.favoriteMovieIdsMaxLength;
                return (
                  <button
                    key={movie.id}
                    type="button"
                    aria-pressed={selected}
                    disabled={atLimit}
                    title={
                      atLimit
                        ? 'Remove an anchor favorite before adding another (max 6).'
                        : undefined
                    }
                    onClick={() => toggleFavoriteSeed(movie.id)}
                    className={`rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      selected
                        ? 'border-accent bg-accent/10'
                        : 'border-black/10 hover:border-black/25 dark:border-white/10 dark:hover:border-white/25'
                    }`}
                  >
                    <p className="truncate font-display text-sm font-semibold text-ink">
                      {movie.title}
                    </p>
                    <p className="mt-0.5 flex flex-wrap gap-x-1.5 text-[11px] text-muted">
                      <span className="tabular-nums">{movie.year}</span>
                      <span>{movie.genres[0]}</span>
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <section>
          <h2 className="font-display text-2xl font-bold text-ink">Picks that match your settings</h2>
          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
            {calibratedResults.map(({ movie, match }) => (
              <MovieCard
                key={movie.id}
                movie={movie}
                libraryEntry={library[movie.id]}
                matchScore={match.total}
                matchReason={match.reasons[0]}
                onSelect={onSelectMovie}
                onQuickToggle={onQuickToggle}
              />
            ))}
          </div>
        </section>
      </div>

      {/* TAB 3: Surprise */}
      <div
        id="foryou-panel-surprise"
        role="tabpanel"
        aria-labelledby="foryou-tab-surprise"
        hidden={tab !== 'surprise'}
        className="mt-8 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12"
      >
        <div className="rounded-xl border border-black/10 bg-surface p-6 dark:border-white/10 lg:col-span-4">
          <div className="flex items-center gap-2">
            <Dices className="h-4 w-4 text-accent-fg" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-ink">Tonight&apos;s constraints</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Set a few limits and we will pick something worth starting.
          </p>

          <div className="mt-6 space-y-5">
            <div>
              <label htmlFor="surprise-mood" className="block text-xs font-medium text-muted">
                Mood
              </label>
              <select
                id="surprise-mood"
                value={surpriseMood}
                onChange={(e) => setSurpriseMood(e.target.value as MoodKey | 'any')}
                className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-sm text-ink dark:border-white/12"
              >
                <option value="any">Any mood</option>
                {MOODS.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="surprise-runtime" className="block text-xs font-medium text-muted">
                Time commitment
              </label>
              <select
                id="surprise-runtime"
                value={surpriseMaxRuntime ?? ''}
                onChange={(e) => setSurpriseMaxRuntime(e.target.value ? Number(e.target.value) : null)}
                className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-surface-raised px-3 text-sm text-ink dark:border-white/12"
              >
                <option value="">No limit</option>
                <option value="120">Under 2 hours</option>
                <option value="180">Up to 3 hours</option>
              </select>
            </div>

            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs text-ink-soft">
              <input
                type="checkbox"
                checked={surpriseExcludeWatched}
                onChange={(e) => setSurpriseExcludeWatched(e.target.checked)}
                className="h-4 w-4 accent-accent"
              />
              Exclude titles already in my library
            </label>

            <button
              type="button"
              onClick={rollSurprise}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-accent-strong px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Spin a new recommendation
            </button>
          </div>
        </div>

        <div className="lg:col-span-8">
          {surprisePick ? (
            <div className="grid h-full grid-cols-1 overflow-hidden rounded-xl border border-black/10 bg-surface dark:border-white/10 sm:grid-cols-12">
              <div className="aspect-[2/3] w-full sm:col-span-5 sm:aspect-auto">
                <PosterArt movie={surprisePick} variant="poster" />
              </div>
              <div className="flex flex-col justify-between p-6 sm:col-span-7">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted">
                    <span className="tabular-nums">{surprisePick.year}</span>
                    <span>{surprisePick.production}</span>
                    <span>{surprisePick.runtimeMin > 0 ? `${surprisePick.runtimeMin} min` : 'Film'}</span>
                    <span className="inline-flex items-center gap-1 text-ink">
                      <Star className="h-3.5 w-3.5 fill-accent text-accent" aria-hidden="true" />
                      <span className="sr-only">Catalog score</span>
                      <span className="tabular-nums">{surprisePick.score.toFixed(1)}</span>
                    </span>
                  </div>
                  <h3 className="mt-2 font-display text-3xl font-bold text-ink">
                    {surprisePick.title}
                  </h3>
                  <p className="mt-3 text-sm leading-relaxed text-ink-soft">
                    {surprisePick.overview}
                  </p>
                  <div className="mt-4 border-l-2 border-accent pl-3">
                    <p className="text-[11px] font-semibold text-accent-fg">Kaze note</p>
                    <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                      {surprisePick.editorialNote}
                    </p>
                  </div>
                </div>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectMovie(surprisePick)}
                    className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
                  >
                    Open full details
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickToggle(surprisePick)}
                    className="inline-flex h-11 items-center rounded-lg border border-black/15 px-4 text-xs font-medium text-ink transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/6"
                  >
                    {library[surprisePick.id] ? 'Saved in library' : 'Add to watchlist'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-black/15 p-8 text-center dark:border-white/15">
              <p className="font-display text-lg font-semibold text-ink">
                No unwatched titles match those constraints
              </p>
              <p className="mt-1 text-sm text-muted">Loosen the mood or runtime limit to spin again.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
