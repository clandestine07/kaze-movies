import { ArrowRight, Bookmark, Check, ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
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
  onSelectMovie: (movie: Movie) => void;
  onQuickToggle: (movie: Movie) => void;
  onOpenCollection: (collection: CuratedCollection) => void;
  onNavigate: (view: AppView) => void;
}

const SPOTLIGHT_IDS = ['dune-part-two', 'interstellar', 'parasite'];

export function DiscoverView({
  catalog,
  library,
  tasteProfile,
  onSelectMovie,
  onQuickToggle,
  onOpenCollection,
  onNavigate,
}: DiscoverViewProps) {
  const [spotlightIndex, setSpotlightIndex] = useState(0);
  const [selectedMood, setSelectedMood] = useState<MoodKey>('melancholic');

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
  const activeHero = spotlightItems[spotlightIndex % spotlightItems.length] ?? tasteCatalog[0] ?? catalog[0];
  const heroSaved = Boolean(library[activeHero.id]);

  const personalizedRecs = useMemo(() => {
    const fresh = recommendForProfile(tasteCatalog, tasteProfile, library, {
      excludeLibrary: true,
      limit: RECOMMENDATION_CONFIG.discoverLimit,
    });
    return fresh.length >= 3
      ? fresh
      : recommendForProfile(tasteCatalog, tasteProfile, library, {
          excludeLibrary: false,
          limit: RECOMMENDATION_CONFIG.discoverLimit,
        });
  }, [tasteCatalog, tasteProfile, library]);

  const moodMeta = MOODS.find((m) => m.key === selectedMood) ?? MOODS[0];
  const moodRecs = useMemo(
    () =>
      recommendForProfile(tasteCatalog, tasteProfile, library, {
        mood: selectedMood,
        limit: RECOMMENDATION_CONFIG.discoverLimit,
      }),
    [tasteCatalog, tasteProfile, library, selectedMood],
  );

  const hiddenGems = useMemo(
    () =>
      tasteCatalog
        .filter((a) => a.votes < 6000)
        .sort((a, b) => b.score - a.score)
        .slice(0, 5),
    [tasteCatalog],
  );

  const trackedCount = Object.keys(library).length;
  const watchedCount = Object.values(library).filter((e) => e.status === 'watched').length;

  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
      {/* Split-Screen Editorial Hero */}
      <section aria-label="Featured spotlight" className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
        <div className="flex flex-col justify-between lg:col-span-5 py-2">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#5d626b] dark:text-[#9ba1a6]">
              Featured spotlight · {activeHero.production} · {activeHero.year}
            </p>
            <h1 className="mt-3 font-display text-4xl font-bold leading-[1.06] tracking-tight text-[#141518] dark:text-[#f5f3ee] sm:text-[2.85rem] text-balance">
              {activeHero.title}
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-relaxed text-[#474c54] dark:text-[#b4b9c0]">
              {activeHero.overview}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
              <span className="inline-flex items-center gap-1 text-[#141518] dark:text-[#f5f3ee]">
                <Star className="h-3.5 w-3.5 fill-[#d9a441] text-[#d9a441]" aria-hidden="true" />
                {activeHero.score.toFixed(1)}
              </span>
              <span aria-hidden="true">·</span>
              <span>{activeHero.runtimeMin > 0 ? `${activeHero.runtimeMin} min` : 'Feature film'}</span>
              <span aria-hidden="true">·</span>
              <span>{activeHero.genres.join(', ')}</span>
            </div>
          </div>

          <div className="mt-8 space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onSelectMovie(activeHero)}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#e5484d] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#cf393e] whitespace-nowrap"
              >
                View details
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => onQuickToggle(activeHero)}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-black/15 px-4 text-sm font-medium text-[#141518] transition-colors hover:bg-black/5 dark:border-white/15 dark:text-[#f5f3ee] dark:hover:bg-white/6 whitespace-nowrap"
              >
                {heroSaved ? <Check className="h-4 w-4 text-[#2ea043]" /> : <Bookmark className="h-4 w-4" />}
                {heroSaved ? 'In library' : 'Add to watchlist'}
              </button>
            </div>

            <div className="flex items-center justify-between border-t border-black/10 pt-4 dark:border-white/10">
              <div className="flex items-center gap-2">
                {spotlightItems.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSpotlightIndex(idx)}
                    aria-label={`Show spotlight ${idx + 1}: ${item.title}`}
                    className={`h-1.5 rounded-full transition-all duration-200 ${
                      idx === spotlightIndex
                        ? 'w-8 bg-[#e5484d]'
                        : 'w-2.5 bg-black/20 hover:bg-black/35 dark:bg-white/20 dark:hover:bg-white/40'
                    }`}
                  />
                ))}
                <span className="ml-2 font-mono text-xs tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                  0{spotlightIndex + 1} / 0{spotlightItems.length}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setSpotlightIndex((i) => (i - 1 + spotlightItems.length) % spotlightItems.length)
                  }
                  aria-label="Previous spotlight title"
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-black/12 text-[#141518] transition-colors hover:bg-black/5 dark:border-white/12 dark:text-[#f5f3ee] dark:hover:bg-white/6"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSpotlightIndex((i) => (i + 1) % spotlightItems.length)}
                  aria-label="Next spotlight title"
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-black/12 text-[#141518] transition-colors hover:bg-black/5 dark:border-white/12 dark:text-[#f5f3ee] dark:hover:bg-white/6"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7">
          <button
            type="button"
            onClick={() => onSelectMovie(activeHero)}
            aria-label={`Open ${activeHero.title} detail view`}
            className="group relative block aspect-[16/9] w-full overflow-hidden rounded-xl border border-black/10 bg-[#12141a] text-left dark:border-white/10 lg:h-full lg:min-h-[380px]"
          >
            <div className="h-full w-full transition-transform duration-300 ease-out group-hover:scale-[1.02]">
              <PosterArt movie={activeHero} variant="hero" />
            </div>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-36 bg-gradient-to-t from-black/92 via-black/55 to-transparent" />
            <div className="pointer-events-none absolute bottom-4 left-5 right-5 flex items-end justify-between gap-4">
              <p className="max-w-lg text-xs leading-relaxed text-white/90 line-clamp-2">
                {activeHero.editorialNote}
              </p>
              <span className="hidden sm:inline-block font-mono text-xs text-white/80 whitespace-nowrap shrink-0">
                {activeHero.originalTitle}
              </span>
            </div>
          </button>
        </div>
      </section>

      {/* Full-width 4-Column KPI Strip */}
      <section
        aria-label="Catalog summary metrics"
        className="mt-10 grid grid-cols-2 divide-y divide-black/10 rounded-xl border border-black/10 bg-white/70 dark:divide-white/10 dark:border-white/10 dark:bg-[#111318] sm:grid-cols-4 sm:divide-x sm:divide-y-0"
      >
        <div className="p-5">
          <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Curated index</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141518] dark:text-[#f5f3ee]">
            {tasteCatalog.length}
          </p>
          <p className="mt-1 text-xs text-[#696f78] dark:text-[#868d96]">Plus live TMDB movie search</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Your library</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141518] dark:text-[#f5f3ee]">
            {trackedCount}
          </p>
          <p className="mt-1 text-xs text-[#696f78] dark:text-[#868d96]">
            {watchedCount} completed titles
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Mood vectors</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141518] dark:text-[#f5f3ee]">
            {MOODS.length}
          </p>
          <p className="mt-1 text-xs text-[#696f78] dark:text-[#868d96]">4-axis taste calibration</p>
        </div>
        <div className="p-5">
          <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Curated shelves</p>
          <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141518] dark:text-[#f5f3ee]">
            {CURATED_COLLECTIONS.length}
          </p>
          <p className="mt-1 text-xs text-[#696f78] dark:text-[#868d96]">Editor-authored essays</p>
        </div>
      </section>

      {/* Mood Atlas (Interactive Filtering) */}
      <section aria-labelledby="mood-atlas-heading" className="mt-16">
        <div className="flex flex-col gap-4 border-b border-black/10 pb-5 dark:border-white/10 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2
              id="mood-atlas-heading"
              className="font-display text-2xl font-bold tracking-tight text-[#141518] dark:text-[#f5f3ee]"
            >
              Mood Atlas
            </h2>
            <p className="mt-1 text-sm text-[#5d626b] dark:text-[#9ba1a6]">
              {moodMeta.description}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-black/[0.04] p-1 dark:bg-white/[0.05]" role="tablist" aria-label="Filter by mood">
            {MOODS.map((mood) => {
              const active = mood.key === selectedMood;
              return (
                <button
                  key={mood.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedMood(mood.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#e5484d] text-white'
                      : 'text-[#5d626b] hover:text-[#141518] dark:text-[#9ba1a6] dark:hover:text-[#f5f3ee]'
                  }`}
                >
                  {mood.shortLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {moodRecs.map(({ movie, match }) => (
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

      {/* Personalized Picks */}
      <section aria-labelledby="taste-picks-heading" className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-4 dark:border-white/10">
          <div>
            <h2
              id="taste-picks-heading"
              className="font-display text-2xl font-bold tracking-tight text-[#141518] dark:text-[#f5f3ee]"
            >
              Matched to your taste
            </h2>
            <p className="mt-1 text-sm text-[#5d626b] dark:text-[#9ba1a6]">
              Ranked by theme overlap, tone alignment, pacing, and studio lineage.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('matcher')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#e5484d] hover:underline whitespace-nowrap"
          >
            Blend or calibrate taste
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
          {personalizedRecs.map(({ movie, match }) => (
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

      {/* Curated Editorial Collections */}
      <section aria-labelledby="collections-heading" className="mt-16">
        <div className="border-b border-black/10 pb-4 dark:border-white/10">
          <h2
            id="collections-heading"
            className="font-display text-2xl font-bold tracking-tight text-[#141518] dark:text-[#f5f3ee]"
          >
            Curated Collections
          </h2>
          <p className="mt-1 text-sm text-[#5d626b] dark:text-[#9ba1a6]">
            Thematic double features and weekend programs authored by Kaze editors.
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
                className="group relative flex min-h-[210px] flex-col justify-end overflow-hidden rounded-xl border border-black/10 bg-[#12141a] p-6 text-left dark:border-white/10"
              >
                {firstMovie && (
                  <div className="absolute inset-0 transition-transform duration-300 ease-out group-hover:scale-[1.03]">
                    <PosterArt
                      movie={{ ...firstMovie, backdropImage: col.coverImage ?? firstMovie.backdropImage, posterImage: col.coverImage ?? firstMovie.posterImage }}
                      variant="hero"
                      decorative
                    />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/20" />
                <div className="relative z-10">
                  <p className="font-mono text-xs text-white/75 tabular-nums">
                    {col.movieIds.length} titles · Curated by {col.curator}
                  </p>
                  <h3 className="mt-1.5 font-display text-2xl font-bold text-white">
                    {col.title}
                  </h3>
                  <p className="mt-1 max-w-md text-sm text-white/80 line-clamp-2">
                    {col.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Hidden Gems */}
      <section aria-labelledby="gems-heading" className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-black/10 pb-4 dark:border-white/10">
          <div>
            <h2
              id="gems-heading"
              className="font-display text-2xl font-bold tracking-tight text-[#141518] dark:text-[#f5f3ee]"
            >
              Critically Acclaimed Hidden Gems
            </h2>
            <p className="mt-1 text-sm text-[#5d626b] dark:text-[#9ba1a6]">
              High-scoring standouts under 750k community members.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('browse')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#e5484d] hover:underline whitespace-nowrap"
          >
            Explore full catalog
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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
