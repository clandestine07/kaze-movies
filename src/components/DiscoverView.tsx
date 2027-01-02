import { Bookmark, Check, ChevronLeft, ChevronRight, Search, Star, Users } from 'lucide-react';
import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { RECOMMENDATION_CONFIG } from '../config/app.config';
import { CURATED_COLLECTIONS, MOODS } from '../data/collections';
import type {
  Movie,
  AppView,
  CuratedCollection,
  LibraryEntry,
  MoodKey,
  TasteProfile,
} from '../types/movie';
import { filterTasteReadyCatalog, recommendForProfile } from '../utils/recommender';
import { MovieCard } from './MovieCard';
import { PosterArt } from './PosterArt';

interface DiscoverViewProps {
  catalog: Movie[];
  library: Record<string, LibraryEntry>;
  tasteProfile: TasteProfile;
  isSignedIn: boolean;
  onSelectMovie: (movie: Movie) => void;
  onQuickToggle: (movie: Movie) => void;
  onOpenCollection: (collection: CuratedCollection) => void;
  onNavigate: (view: AppView) => void;
  onSearch: (query: string) => void;
}

const SPOTLIGHT_IDS = ['dune-part-two', 'interstellar', 'parasite'];

export function DiscoverView({
  catalog,
  library,
  tasteProfile,
  isSignedIn,
  onSelectMovie,
  onQuickToggle,
  onOpenCollection,
  onNavigate,
  onSearch,
}: DiscoverViewProps) {
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [selectedMood, setSelectedMood] = useState<MoodKey>('melancholic');
  const [searchQuery, setSearchQuery] = useState('');

  // Live-search-only titles have placeholder taste vectors, so they never
  // participate in mood matching, personalized picks, or hidden-gem rankings.
  const tasteCatalog = useMemo(() => filterTasteReadyCatalog(catalog), [catalog]);

  const spotlightItems = useMemo(
    () =>
      SPOTLIGHT_IDS.map((id) => tasteCatalog.find((a) => a.id === id)).filter(
        (a): a is Movie => Boolean(a),
      ),
    [tasteCatalog],
  );
  const spotlightIds = useMemo(() => new Set(spotlightItems.map((item) => item.id)), [spotlightItems]);
  const activeHero =
    spotlightItems[spotlightIndex % spotlightItems.length] ?? tasteCatalog[0] ?? catalog[0];
  const heroSaved = Boolean(library[activeHero.id]);

  // Match percentages are only honest once the user has calibrated taste;
  // before that the profile is the neutral default, so show no % at all.
  const calibrated = Boolean(tasteProfile.calibratedAt);

  const personalizedRecs = useMemo(() => {
    const fresh = recommendForProfile(tasteCatalog, tasteProfile, library, {
      excludeLibrary: true,
      limit: RECOMMENDATION_CONFIG.discoverLimit + spotlightIds.size,
    });
    const base =
      fresh.length >= 3
        ? fresh
        : recommendForProfile(tasteCatalog, tasteProfile, library, {
            excludeLibrary: false,
            limit: RECOMMENDATION_CONFIG.discoverLimit + spotlightIds.size,
          });
    return base.filter((item) => !spotlightIds.has(item.movie.id)).slice(0, RECOMMENDATION_CONFIG.discoverLimit);
  }, [tasteCatalog, tasteProfile, library, spotlightIds]);

  const moodMeta = MOODS.find((m) => m.key === selectedMood) ?? MOODS[0];
  const moodRecs = useMemo(
    () =>
      recommendForProfile(tasteCatalog, tasteProfile, library, {
        mood: selectedMood,
        limit: RECOMMENDATION_CONFIG.discoverLimit + spotlightIds.size,
      })
        .filter((item) => !spotlightIds.has(item.movie.id))
        .slice(0, RECOMMENDATION_CONFIG.discoverLimit),
    [tasteCatalog, tasteProfile, library, selectedMood, spotlightIds],
  );

  const hiddenGems = useMemo(
    () =>
      tasteCatalog
        .filter((a) => a.votes < 6000 && !spotlightIds.has(a.id))
        .sort((a, b) => b.score - a.score)
        .slice(0, 5),
    [tasteCatalog, spotlightIds],
  );

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    onSearch(searchQuery.trim());
  }

  function handleMoodKeyDown(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    let nextIndex = index;
    if (e.key === 'ArrowLeft') nextIndex = (index - 1 + MOODS.length) % MOODS.length;
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % MOODS.length;
    if (e.key === 'Home') nextIndex = 0;
    if (e.key === 'End') nextIndex = MOODS.length - 1;
    setSelectedMood(MOODS[nextIndex].key);
    const tablist = e.currentTarget.parentElement;
    tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[nextIndex]?.focus();
  }

  const runtimeLabel =
    activeHero.runtimeMin > 0 ? `${activeHero.runtimeMin} min` : 'Feature film';

  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
      {/* Split-screen editorial hero */}
      <section aria-label="Featured spotlight" className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between py-2 lg:order-1 lg:col-span-5">
          <div>
            <p className="text-xs font-semibold text-accent-fg">Featured spotlight</p>
            <h1 className="mt-3 font-display text-4xl font-bold leading-[1.06] tracking-tight text-ink text-balance sm:text-[2.85rem]">
              {activeHero.title}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <Star className="h-4 w-4 fill-accent text-accent" aria-hidden="true" />
                <span className="sr-only">Catalog score</span>
                <span className="tabular-nums">{activeHero.score.toFixed(1)}</span>
              </span>
              <span>{activeHero.year}</span>
              <span>{runtimeLabel}</span>
              <span>{activeHero.genres.join(', ')}</span>
            </div>
            <div className="mt-4 max-w-md border-l-2 border-accent pl-3">
              <p className="text-xs font-semibold text-accent-fg">Kaze note</p>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                {activeHero.editorialNote}
              </p>
            </div>

            <form onSubmit={handleSearchSubmit} role="search" className="mt-5 flex max-w-md items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <label htmlFor="discover-search" className="sr-only">
                  Search films by title, director, or mood
                </label>
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
                  aria-hidden="true"
                />
                <input
                  id="discover-search"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search films, directors, moods..."
                  className="h-11 w-full rounded-lg border border-black/12 bg-surface pl-10 pr-3 text-sm text-ink placeholder:text-faint dark:border-white/12"
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-11 shrink-0 items-center rounded-lg bg-accent-strong px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover"
              >
                Search
              </button>
            </form>
          </div>

          <div className="mt-8 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onSelectMovie(activeHero)}
                className="inline-flex h-11 items-center rounded-lg bg-accent-strong px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover"
              >
                View details
              </button>
              <button
                type="button"
                onClick={() => onQuickToggle(activeHero)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-black/15 px-4 text-sm font-medium text-ink transition-colors hover:bg-black/5 dark:border-white/15 dark:hover:bg-white/6"
              >
                {heroSaved ? (
                  <Check className="h-4 w-4 text-success" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                )}
                {heroSaved ? 'In library' : isSignedIn ? 'Add to watchlist' : 'Sign in to save'}
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-black/10 pt-4 dark:border-white/10">
              <div className="flex items-center gap-1">
                {spotlightItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSpotlightIndex(idx)}
                    aria-label={`Show spotlight ${idx + 1}: ${item.title}`}
                    aria-current={idx === spotlightIndex ? 'true' : undefined}
                    className="flex h-11 w-11 items-center justify-center"
                  >
                    <span
                      aria-hidden="true"
                      className={`block h-1.5 w-8 rounded-full transition-colors ${
                        idx === spotlightIndex
                          ? 'bg-accent-strong'
                          : 'bg-black/20 hover:bg-black/40 dark:bg-white/20 dark:hover:bg-white/40'
                      }`}
                    />
                  </button>
                ))}
                <span className="ml-2 text-xs tabular-nums text-muted">
                  {spotlightIndex + 1} of {spotlightItems.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSpotlightIndex((i) => (i - 1 + spotlightItems.length) % spotlightItems.length)
                  }
                  aria-label="Previous spotlight title"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-black/12 text-ink transition-colors hover:bg-black/5 dark:border-white/12 dark:hover:bg-white/6"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setSpotlightIndex((i) => (i + 1) % spotlightItems.length)}
                  aria-label="Next spotlight title"
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-black/12 text-ink transition-colors hover:bg-black/5 dark:border-white/12 dark:hover:bg-white/6"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="order-first lg:order-2 lg:col-span-7">
          <button
            type="button"
            onClick={() => onSelectMovie(activeHero)}
            aria-label={`Open ${activeHero.title} detail view`}
            className="relative block aspect-[16/9] w-full overflow-hidden rounded-xl border border-black/10 bg-surface text-left dark:border-white/10 lg:h-full lg:min-h-[380px]"
          >
            <PosterArt movie={activeHero} variant="hero" decorative />
            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-black/70 px-5 py-3">
              <p className="max-w-lg text-xs leading-relaxed text-white line-clamp-2">
                {activeHero.overview}
              </p>
              <span className="hidden shrink-0 text-xs text-white/90 sm:inline">
                {activeHero.originalTitle}
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* Mood shelves */}
      <section aria-labelledby="mood-atlas-heading" className="mt-16">
        <div className="flex flex-col gap-4 border-b border-black/10 pb-5 dark:border-white/10 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 id="mood-atlas-heading" className="font-display text-2xl font-bold tracking-tight text-ink">
              Pick a mood
            </h2>
            <p className="mt-1 text-sm text-muted">{moodMeta.description}</p>
          </div>
          <div
            className="flex flex-wrap items-center gap-1 self-start rounded-lg bg-black/[0.04] p-1 dark:bg-white/[0.05]"
            role="tablist"
            aria-label="Filter by mood"
          >
            {MOODS.map((mood, index) => {
              const active = mood.key === selectedMood;
              return (
                <button
                  key={mood.key}
                  id={`mood-tab-${mood.key}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls="mood-panel"
                  tabIndex={active ? 0 : -1}
                  onClick={() => setSelectedMood(mood.key)}
                  onKeyDown={(e) => handleMoodKeyDown(e, index)}
                  className={`min-h-11 shrink-0 whitespace-nowrap rounded-md px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-accent-strong text-white'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {mood.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div
          id="mood-panel"
          role="tabpanel"
          aria-labelledby={`mood-tab-${selectedMood}`}
          className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5"
        >
          {moodRecs.map(({ movie, match }) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              libraryEntry={library[movie.id]}
              matchScore={calibrated ? match.total : undefined}
              matchReason={match.reasons[0]}
              onSelect={onSelectMovie}
              onQuickToggle={onQuickToggle}
            />
          ))}
        </div>
      </section>

      {/* Public taste compare invite */}
      <section
        aria-labelledby="compare-invite-heading"
        className="mt-16 border-y border-black/10 py-7 dark:border-white/10"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-accent-fg">Taste Compare</p>
            <h2
              id="compare-invite-heading"
              className="mt-1.5 font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl"
            >
              Find your film twin
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Pick 3–5 films you love, share a link, and see how your taste lines up with a
              friend&apos;s — no account needed to compare.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('compare')}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 self-start rounded-lg bg-accent-strong px-5 text-sm font-semibold text-white transition-colors hover:bg-accent-strong-hover sm:self-auto"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
            Compare with a friend
          </button>
        </div>
      </section>

      {/* Personalized picks */}
      <section aria-labelledby="taste-picks-heading" className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-4 dark:border-white/10">
          <div>
            <h2 id="taste-picks-heading" className="font-display text-2xl font-bold tracking-tight text-ink">
              {isSignedIn ? 'Matched to your taste' : 'A good place to start'}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {calibrated
                ? 'Ranked by theme overlap, tone, pacing, and how you like to watch.'
                : isSignedIn
                  ? 'A starting point from the default profile. Tune your taste to make these picks yours.'
                  : 'A handful of films we think you will enjoy. Sign in to shape these picks around your taste.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('forYou')}
            className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-accent-fg hover:underline"
          >
            {isSignedIn ? 'Tune your taste' : 'Sign in to tune your picks'}
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {personalizedRecs.map(({ movie, match }) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              libraryEntry={library[movie.id]}
              matchScore={calibrated ? match.total : undefined}
              matchReason={match.reasons[0]}
              onSelect={onSelectMovie}
              onQuickToggle={onQuickToggle}
            />
          ))}
        </div>
      </section>

      {/* Curated collections */}
      <section aria-labelledby="collections-heading" className="mt-16">
        <div className="border-b border-black/10 pb-4 dark:border-white/10">
          <h2 id="collections-heading" className="font-display text-2xl font-bold tracking-tight text-ink">
            Curated collections
          </h2>
          <p className="mt-1 text-sm text-muted">
            Thematic double features and weekend programs picked by Kaze editors.
          </p>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          {CURATED_COLLECTIONS.map((col) => {
            const firstMovie = catalog.find((a) => a.id === col.movieIds[0]);
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => onOpenCollection(col)}
                className="relative flex min-h-[210px] flex-col justify-end overflow-hidden rounded-xl border border-black/10 bg-surface text-left transition-colors hover:border-black/30 dark:border-white/10 dark:hover:border-white/25"
              >
                {firstMovie && (
                  <div className="absolute inset-0">
                    <PosterArt
                      movie={{
                        ...firstMovie,
                        backdropImage: col.coverImage ?? firstMovie.backdropImage,
                        posterImage: col.coverImage ?? firstMovie.posterImage,
                      }}
                      variant="hero"
                      decorative
                      loading="lazy"
                    />
                  </div>
                )}
                <div className="relative z-10 mt-auto w-full bg-black/70 px-6 py-4">
                  <p className="text-xs text-white/85">
                    {col.movieIds.length} films, curated by {col.curator}
                  </p>
                  <h3 className="mt-1.5 font-display text-2xl font-bold text-white">{col.title}</h3>
                  <p className="mt-1 max-w-md text-sm text-white/85 line-clamp-2">{col.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Hidden gems */}
      <section aria-labelledby="gems-heading" className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-4 dark:border-white/10">
          <div>
            <h2 id="gems-heading" className="font-display text-2xl font-bold tracking-tight text-ink">
              Hidden gems
            </h2>
            <p className="mt-1 text-sm text-muted">
              Highly rated films that deserve a wider audience.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('browse')}
            className="inline-flex min-h-11 items-center px-1 text-sm font-semibold text-accent-fg hover:underline"
          >
            See all films
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {hiddenGems.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              libraryEntry={library[movie.id]}
              onSelect={onSelectMovie}
              onQuickToggle={onQuickToggle}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
