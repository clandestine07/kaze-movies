import { ArrowRight, RefreshCw, Sliders, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { RECOMMENDATION_CONFIG, TASTE_PROFILE_CONFIG, FEATURES_CONFIG } from '../config/app.config';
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

type MatcherTab = 'blend' | 'calibrate' | 'surprise' | 'tastepilot';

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
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#141518] dark:text-[#f5f3ee]">
            Taste Matcher
          </h1>
          <p className="mt-1 text-sm text-[#5d626b] dark:text-[#9ba1a6]">
            Transparent vector matching with zero black boxes—blend two titles, calibrate your axes, or break decision fatigue.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 self-start rounded-lg bg-black/[0.05] p-1 dark:bg-white/[0.06]"
          role="tablist"
          aria-label="Taste matcher tools"
        >
          {[
            { id: 'blend', label: 'Blend Titles' },
            ...(FEATURES_CONFIG.aiTastePilotEnabled ? [{ id: 'tastepilot', label: 'TastePilot AI' }] : []),
            { id: 'calibrate', label: 'Calibrate Profile' },
            { id: 'surprise', label: 'Surprise Me' },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id as MatcherTab)}
                className={`rounded-md px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#e5484d] text-white'
                    : 'text-[#5d626b] hover:text-[#141518] dark:text-[#9ba1a6] dark:hover:text-[#f5f3ee]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'tastepilot' && FEATURES_CONFIG.aiTastePilotEnabled && (
        <TastePilotPanel catalog={catalog} onSelectMovie={onSelectMovie} />
      )}

      {/* TAB 1: Blend Comparator */}
      {tab === 'blend' && (
        <div className="mt-8 space-y-10">
          <div className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318]">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-end">
              <div>
                <label htmlFor="blend-a" className="block text-xs font-medium text-[#5d626b] dark:text-[#9ba1a6]">
                  Primary anchor title
                </label>
                <select
                  id="blend-a"
                  value={titleAId}
                  onChange={(e) => setTitleAId(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-white px-3 text-sm text-[#141518] dark:border-white/12 dark:bg-[#171a22] dark:text-[#f5f3ee]"
                >
                  {tasteCatalog.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} ({a.year})
                    </option>
                  ))}
                </select>
              </div>

              <div className="px-1">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                  <span className="text-[#141518] dark:text-[#f5f3ee] truncate max-w-[44%]">
                    {ratioA}%
                  </span>
                  <span className="text-[#5d626b] dark:text-[#9ba1a6]">Blend ratio</span>
                  <span className="text-[#141518] dark:text-[#f5f3ee] truncate max-w-[44%]">
                    {100 - ratioA}%
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Adjust blend weight between anchor titles"
                  min={0}
                  max={100}
                  value={ratioA}
                  onChange={(e) => setRatioA(Number(e.target.value))}
                  className="kaze-slider mt-3 w-full"
                />
              </div>

              <div>
                <label htmlFor="blend-b" className="block text-xs font-medium text-[#5d626b] dark:text-[#9ba1a6]">
                  Secondary anchor title
                </label>
                <select
                  id="blend-b"
                  value={titleBId}
                  onChange={(e) => setTitleBId(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-lg border border-black/12 bg-white px-3 text-sm text-[#141518] dark:border-white/12 dark:bg-[#171a22] dark:text-[#f5f3ee]"
                >
                  {tasteCatalog.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} ({a.year})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-black/8 pt-4 dark:border-white/8 text-xs">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-[#474c54] dark:text-[#b4b9c0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hideTracked}
                    onChange={(e) => setHideTracked(e.target.checked)}
                    className="h-4 w-4 accent-[#e5484d]"
                  />
                  Hide titles already in my library
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[#5d626b] dark:text-[#9ba1a6]">Max runtime:</span>
                  <select
                    aria-label="Maximum runtime in minutes"
                    value={maxRuntimeBlend ?? ''}
                    onChange={(e) => setMaxRuntimeBlend(e.target.value ? Number(e.target.value) : null)}
                    className="rounded-md border border-black/12 bg-white px-2.5 py-1 text-xs text-[#141518] dark:border-white/12 dark:bg-[#171a22] dark:text-[#f5f3ee]"
                  >
                    <option value="">Any</option>
                    <option value="100">Under 100 min</option>
                    <option value="140">Up to 140 min</option>
                    <option value="180">Up to 180 min</option>
                  </select>
                </div>
              </div>
              <p className="font-mono text-[#5d626b] dark:text-[#9ba1a6] tabular-nums">
                Showing top {blendedResults.length} matches
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {blendedResults.map(({ movie, match }) => (
              <div
                key={movie.id}
                className="flex gap-4 rounded-xl border border-black/10 bg-white p-4 transition-colors hover:border-black/25 dark:border-white/10 dark:bg-[#111318] dark:hover:border-white/20"
              >
                <button
                  type="button"
                  onClick={() => onSelectMovie(movie)}
                  aria-label={`Open details for ${movie.title}`}
                  className="h-36 w-24 shrink-0 overflow-hidden rounded-lg border border-black/10 dark:border-white/10"
                >
                  <PosterArt movie={movie} variant="poster" compact />
                </button>
                <div className="min-w-0 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectMovie(movie)}
                        className="text-left font-display text-lg font-bold text-[#141518] hover:text-[#e5484d] dark:text-[#f5f3ee] truncate"
                      >
                        {movie.title}
                      </button>
                      <span className="font-mono text-sm font-semibold tabular-nums text-[#e5484d] shrink-0">
                        {match.total}%
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-xs tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                      {movie.year} · {movie.runtimeMin > 0 ? `${movie.runtimeMin} min` : 'Film'} · {movie.production}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[#474c54] dark:text-[#b4b9c0]">
                      {match.reasons.join(' · ')}
                    </p>
                  </div>

                  {/* Transparent Match Score Bars */}
                  <div className="mt-3 grid grid-cols-3 gap-3 border-t border-black/8 pt-3 dark:border-white/8 text-[11px] font-mono tabular-nums">
                    <div>
                      <div className="flex justify-between text-[#5d626b] dark:text-[#9ba1a6]">
                        <span>Themes</span>
                        <span>{match.themeScore}</span>
                      </div>
                      <div className="mt-1 h-1 rounded-full bg-black/10 dark:bg-white/10">
                        <div className="h-full rounded-full bg-[#e5484d]" style={{ width: `${match.themeScore}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[#5d626b] dark:text-[#9ba1a6]">
                        <span>Tone</span>
                        <span>{match.toneScore}</span>
                      </div>
                      <div className="mt-1 h-1 rounded-full bg-black/10 dark:bg-white/10">
                        <div className="h-full rounded-full bg-[#d9a441]" style={{ width: `${match.toneScore}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-[#5d626b] dark:text-[#9ba1a6]">
                        <span>Pacing</span>
                        <span>{match.pacingScore}</span>
                      </div>
                      <div className="mt-1 h-1 rounded-full bg-black/10 dark:bg-white/10">
                        <div className="h-full rounded-full bg-[#6e8ca0]" style={{ width: `${match.pacingScore}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: Calibrate Profile */}
      {tab === 'calibrate' && (
        <div className="mt-8 space-y-10">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            <div className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318] lg:col-span-5">
              <div className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#e5484d]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                  Preference Axes
                </h2>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
                    manualCalibration
                      ? 'border-[#e5484d]/40 bg-[#e5484d]/10 text-[#c8353a] dark:text-[#ff8a8e]'
                      : 'border-black/12 bg-black/[0.03] text-[#5d626b] dark:border-white/12 dark:bg-white/[0.04] dark:text-[#9ba1a6]'
                  }`}
                >
                  {manualCalibration ? 'Manual calibration' : 'Auto from your library ratings'}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-[#5d626b] dark:text-[#9ba1a6]">
                Every adjustment immediately recalculates recommendations across Discover and
                Matcher. Dragging any axis switches to manual calibration so library averages no
                longer override your choices.
              </p>

              <div className="mt-6 space-y-5">
                {AXIS_LABELS.map((axis) => (
                  <div key={axis.key}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#141518] dark:text-[#f5f3ee]">{axis.label}</span>
                      <span className="font-mono tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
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
                      className="kaze-slider mt-2 w-full"
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-[#696f78] dark:text-[#868d96]">
                      <span>{axis.low}</span>
                      <span>{axis.high}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-7 border-t border-black/8 pt-5 dark:border-white/8">
                <p className="text-xs font-medium text-[#141518] dark:text-[#f5f3ee]">
                  Exclude genres
                </p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {ALL_GENRES.map((genre) => {
                    const active = tasteProfile.excludedGenres.includes(genre);
                    return (
                      <button
                        key={genre}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleExcludedGenre(genre)}
                        className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                          active
                            ? 'border-[#e5484d] bg-[#e5484d] text-white'
                            : 'border-black/10 text-[#5d626b] hover:border-black/25 dark:border-white/10 dark:text-[#9ba1a6]'
                        }`}
                      >
                        {genre}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318] lg:col-span-7">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                    Anchor Favorites ({tasteProfile.favoriteMovieIds.length}/6)
                  </h2>
                  <p className="mt-1 text-xs text-[#5d626b] dark:text-[#9ba1a6]">
                    Select up to six titles that represent your gold standard.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {tasteCatalog.slice(0, 15).map((movie) => {
                  const selected = tasteProfile.favoriteMovieIds.includes(movie.id);
                  const atLimit = !selected && tasteProfile.favoriteMovieIds.length >= TASTE_PROFILE_CONFIG.favoriteMovieIdsMaxLength;
                  return (
                    <button
                      key={movie.id}
                      type="button"
                      aria-pressed={selected}
                      disabled={atLimit}
                      title={atLimit ? 'Remove an anchor favorite before adding another (max 6).' : undefined}
                      onClick={() => toggleFavoriteSeed(movie.id)}
                      className={`rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                        selected
                          ? 'border-[#e5484d] bg-[#e5484d]/10'
                          : 'border-black/10 hover:border-black/25 dark:border-white/10 dark:hover:border-white/25'
                      }`}
                    >
                      <p className="font-display text-sm font-semibold text-[#141518] dark:text-[#f5f3ee] truncate">
                        {movie.title}
                      </p>
                      <p className="mt-0.5 text-[11px] font-mono tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                        {movie.year} · {movie.genres[0]}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <section>
            <h2 className="font-display text-2xl font-bold text-[#141518] dark:text-[#f5f3ee]">
              Live Recalibrated Matches
            </h2>
            <div className="mt-5 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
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
      )}

      {/* TAB 3: Surprise Me Roulette */}
      {tab === 'surprise' && (
        <div className="mt-8 grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
          <div className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318] lg:col-span-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#e5484d]" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                Tonight’s Pick Constraints
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#5d626b] dark:text-[#9ba1a6]">
              Quality-weighted selection so every spin yields something genuinely worth starting.
            </p>

            <div className="mt-6 space-y-5">
              <div>
                <label htmlFor="surprise-mood" className="block text-xs font-medium text-[#5d626b] dark:text-[#9ba1a6]">
                  Mood
                </label>
                <select
                  id="surprise-mood"
                  value={surpriseMood}
                  onChange={(e) => setSurpriseMood(e.target.value as MoodKey | 'any')}
                  className="mt-1.5 h-10 w-full rounded-lg border border-black/12 bg-white px-3 text-xs text-[#141518] dark:border-white/12 dark:bg-[#171a22] dark:text-[#f5f3ee]"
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
                <label htmlFor="surprise-runtime" className="block text-xs font-medium text-[#5d626b] dark:text-[#9ba1a6]">
                  Time commitment
                </label>
                <select
                  id="surprise-runtime"
                  value={surpriseMaxRuntime ?? ''}
                  onChange={(e) => setSurpriseMaxRuntime(e.target.value ? Number(e.target.value) : null)}
                  className="mt-1.5 h-10 w-full rounded-lg border border-black/12 bg-white px-3 text-xs text-[#141518] dark:border-white/12 dark:bg-[#171a22] dark:text-[#f5f3ee]"
                >
                  <option value="">No limit</option>
                  <option value="120">Under 2 hours</option>
                  <option value="180">Up to 3 hours</option>
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#474c54] dark:text-[#b4b9c0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={surpriseExcludeWatched}
                  onChange={(e) => setSurpriseExcludeWatched(e.target.checked)}
                  className="h-4 w-4 accent-[#e5484d]"
                />
                Exclude titles already in my library
              </label>

              <button
                type="button"
                onClick={rollSurprise}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#e5484d] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#cf393e]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Spin a new recommendation
              </button>
            </div>
          </div>

          <div className="lg:col-span-8">
            {surprisePick ? (
              <div className="grid h-full grid-cols-1 overflow-hidden rounded-xl border border-black/10 bg-white dark:border-white/10 dark:bg-[#111318] sm:grid-cols-12">
                <div className="sm:col-span-5 aspect-[3/4] sm:aspect-auto">
                  <PosterArt movie={surprisePick} variant="poster" />
                </div>
                <div className="flex flex-col justify-between p-6 sm:col-span-7">
                  <div>
                    <p className="font-mono text-xs tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                      {surprisePick.year} · {surprisePick.production} · {surprisePick.runtimeMin > 0 ? `${surprisePick.runtimeMin} min` : 'Film'} · ★ {surprisePick.score.toFixed(1)}
                    </p>
                    <h3 className="mt-2 font-display text-3xl font-bold text-[#141518] dark:text-[#f5f3ee]">
                      {surprisePick.title}
                    </h3>
                    <p className="mt-3 text-sm leading-relaxed text-[#474c54] dark:text-[#b4b9c0]">
                      {surprisePick.overview}
                    </p>
                    <p className="mt-4 text-xs leading-relaxed text-[#696f78] dark:text-[#868d96]">
                      {surprisePick.editorialNote}
                    </p>
                  </div>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectMovie(surprisePick)}
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#e5484d] px-4 text-xs font-semibold text-white hover:bg-[#cf393e]"
                    >
                      Open full details
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onQuickToggle(surprisePick)}
                      className="inline-flex h-10 items-center rounded-lg border border-black/15 px-4 text-xs font-medium text-[#141518] hover:bg-black/5 dark:border-white/15 dark:text-[#f5f3ee] dark:hover:bg-white/6"
                    >
                      {library[surprisePick.id] ? 'Saved in library' : 'Add to watchlist'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex h-full min-h-[280px] flex-col items-center justify-center rounded-xl border border-dashed border-black/15 p-8 text-center dark:border-white/15">
                <p className="font-display text-lg font-semibold text-[#141518] dark:text-[#f5f3ee]">
                  No unwatched titles match those constraints
                </p>
                <p className="mt-1 text-sm text-[#5d626b] dark:text-[#9ba1a6]">
                  Loosen the mood or runtime limit to spin again.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
