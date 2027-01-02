import { Compass, RefreshCw, SlidersHorizontal, Star } from 'lucide-react';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { FEATURES_CONFIG, RECOMMENDATION_CONFIG } from '../config/app.config';
import { MOODS } from '../data/collections';
import type { Movie, LibraryEntry, MoodKey, TasteProfile } from '../types/movie';
import {
  blendTwoTitles,
  filterTasteReadyCatalog,
  pickSurpriseRecommendation,
  recommendForProfile,
} from '../utils/recommender';
import { BlendDialog, type BlendValues } from './BlendDialog';
import { CalibrateDialog, type CalibrateValues } from './CalibrateDialog';
import { MovieCard } from './MovieCard';
import { PosterArt } from './PosterArt';
import { SurpriseDialog, type SurpriseValues } from './SurpriseDialog';
import { TastePilotDialog } from './TastePilotDialog';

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

const ADJUST_BUTTON_CLASS =
  'inline-flex h-11 items-center gap-2 rounded-lg border border-black/12 bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:bg-black/5 dark:border-white/12 dark:hover:bg-white/6';

function runtimeSummary(maxRuntime: number | null): string {
  if (maxRuntime === null) return 'Any runtime';
  if (maxRuntime === 100) return 'Under 100 min';
  if (maxRuntime === 120) return 'Under 2 hours';
  if (maxRuntime === 140) return 'Up to 140 min';
  if (maxRuntime === 180) return 'Up to 3 hours';
  return `Up to ${maxRuntime} min`;
}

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
  const [blendOpen, setBlendOpen] = useState(false);
  const [calibrateOpen, setCalibrateOpen] = useState(false);
  const [surpriseOpen, setSurpriseOpen] = useState(false);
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
  const surpriseMoodLabel =
    surpriseMood === 'any'
      ? 'Any mood'
      : (MOODS.find((m) => m.key === surpriseMood)?.shortLabel ?? surpriseMood);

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

  function rollSurprise() {
    const next = pickSurpriseRecommendation(tasteCatalog, library, {
      mood: surpriseMood,
      maxRuntimeMin: surpriseMaxRuntime,
      excludeWatched: surpriseExcludeWatched,
    });
    setSurprisePick(next);
  }

  function applyBlend(values: BlendValues) {
    setTitleAId(values.titleAId);
    setTitleBId(values.titleBId);
    setRatioA(values.ratioA);
    setMaxRuntimeBlend(values.maxRuntime);
    setHideTracked(values.hideTracked);
    setBlendOpen(false);
  }

  function applyCalibrate(values: CalibrateValues) {
    onUpdateProfile({
      ...tasteProfile,
      axes: values.axes,
      excludedGenres: values.excludedGenres,
      favoriteMovieIds: values.favoriteMovieIds,
      calibratedAt: values.axesTouched ? new Date().toISOString() : tasteProfile.calibratedAt,
    });
    setCalibrateOpen(false);
  }

  function applySurprise(values: SurpriseValues) {
    setSurpriseMood(values.mood);
    setSurpriseMaxRuntime(values.maxRuntime);
    setSurpriseExcludeWatched(values.excludeWatched);
    setSurprisePick(
      pickSurpriseRecommendation(tasteCatalog, library, {
        mood: values.mood,
        maxRuntimeMin: values.maxRuntime,
        excludeWatched: values.excludeWatched,
      }),
    );
    setSurpriseOpen(false);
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

        <div className="flex flex-wrap items-center gap-2 self-start">
          <div
            className="inline-flex items-center gap-1 rounded-lg bg-black/[0.05] p-1 dark:bg-white/[0.06]"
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

          {FEATURES_CONFIG.aiTastePilotEnabled && (
            <button
              type="button"
              onClick={() => setShowPilot(true)}
              aria-haspopup="dialog"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-black/12 bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:bg-black/5 dark:border-white/12 dark:hover:bg-white/6"
            >
              <Compass className="h-4 w-4 text-accent-fg" aria-hidden="true" />
              TastePilot AI
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: Blend */}
      <div
        id="foryou-panel-blend"
        role="tabpanel"
        aria-labelledby="foryou-tab-blend"
        hidden={tab !== 'blend'}
        className="mt-8 space-y-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-bold text-ink">Blend results</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span className="font-medium text-ink">
                {titleA?.title ?? 'First film'} {ratioA}% + {titleB?.title ?? 'Second film'}{' '}
                {100 - ratioA}%
              </span>
              <span>{runtimeSummary(maxRuntimeBlend)}</span>
              {hideTracked && <span>Library hidden</span>}
              <span>Top {blendedResults.length} matches</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setBlendOpen(true)}
            aria-haspopup="dialog"
            className={ADJUST_BUTTON_CLASS}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Adjust blend
          </button>
        </div>

        {blendedResults.length === 0 ? (
          <div className="rounded-xl border border-dashed border-black/15 px-6 py-12 text-center dark:border-white/15">
            <p className="font-display text-lg font-semibold text-ink">No blends match those limits</p>
            <p className="mt-1 text-sm text-muted">
              Loosen the runtime, include your library, or adjust excluded genres in Calibrate.
            </p>
          </div>
        ) : (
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
        )}
      </div>

      {/* TAB 2: Calibrate */}
      <div
        id="foryou-panel-calibrate"
        role="tabpanel"
        aria-labelledby="foryou-tab-calibrate"
        hidden={tab !== 'calibrate'}
        className="mt-8 space-y-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-bold text-ink">
              Picks that match your settings
            </h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span>
                {manualCalibration ? 'Manual calibration' : 'Auto from your library ratings'}
              </span>
              <span>Anchor favorites {tasteProfile.favoriteMovieIds.length}/6</span>
              {tasteProfile.excludedGenres.length > 0 && (
                <span>
                  {tasteProfile.excludedGenres.length}{' '}
                  {tasteProfile.excludedGenres.length === 1 ? 'genre' : 'genres'} excluded
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCalibrateOpen(true)}
            aria-haspopup="dialog"
            className={ADJUST_BUTTON_CLASS}
          >
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Tune your taste
          </button>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-7 sm:grid-cols-3 lg:grid-cols-5">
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
      </div>

      {/* TAB 3: Surprise */}
      <div
        id="foryou-panel-surprise"
        role="tabpanel"
        aria-labelledby="foryou-tab-surprise"
        hidden={tab !== 'surprise'}
        className="mt-8 space-y-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-bold text-ink">Tonight&apos;s pick</h2>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span>{surpriseMoodLabel}</span>
              <span>{runtimeSummary(surpriseMaxRuntime)}</span>
              <span>{surpriseExcludeWatched ? 'Library hidden' : 'Library included'}</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSurpriseOpen(true)}
              aria-haspopup="dialog"
              className={ADJUST_BUTTON_CLASS}
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Adjust constraints
            </button>
            <button
              type="button"
              onClick={rollSurprise}
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent-strong px-4 text-xs font-semibold text-white transition-colors hover:bg-accent-strong-hover"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Spin again
            </button>
          </div>
        </div>

        {surprisePick ? (
          <div className="overflow-hidden rounded-xl border border-black/10 bg-surface dark:border-white/10">
            <div className="grid grid-cols-1 sm:grid-cols-[220px_1fr] lg:grid-cols-[260px_1fr]">
              <div className="aspect-[2/3] w-full overflow-hidden bg-surface-raised sm:aspect-auto sm:h-full">
                <PosterArt movie={surprisePick} variant="poster" />
              </div>
              <div className="flex flex-col justify-between p-6">
                <div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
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
          </div>
        ) : (
          <div className="flex min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-black/15 p-8 text-center dark:border-white/15">
            <p className="font-display text-lg font-semibold text-ink">
              No unwatched titles match those constraints
            </p>
            <p className="mt-1 text-sm text-muted">Loosen the mood or runtime limit to spin again.</p>
          </div>
        )}
      </div>

      {showPilot && FEATURES_CONFIG.aiTastePilotEnabled && (
        <TastePilotDialog
          catalog={catalog}
          onClose={() => setShowPilot(false)}
          onSelectMovie={onSelectMovie}
        />
      )}

      {blendOpen && (
        <BlendDialog
          tasteCatalog={tasteCatalog}
          initial={{
            titleAId,
            titleBId,
            ratioA,
            maxRuntime: maxRuntimeBlend,
            hideTracked,
          }}
          onClose={() => setBlendOpen(false)}
          onApply={applyBlend}
        />
      )}

      {calibrateOpen && (
        <CalibrateDialog
          tasteCatalog={tasteCatalog}
          profile={tasteProfile}
          onClose={() => setCalibrateOpen(false)}
          onApply={applyCalibrate}
        />
      )}

      {surpriseOpen && (
        <SurpriseDialog
          initial={{
            mood: surpriseMood,
            maxRuntime: surpriseMaxRuntime,
            excludeWatched: surpriseExcludeWatched,
          }}
          onClose={() => setSurpriseOpen(false)}
          onApply={applySurprise}
        />
      )}
    </div>
  );
}
