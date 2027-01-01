import { useMemo } from 'react';
import type { Movie, LibraryEntry } from '../types/movie';
import { computeLibraryInsights } from '../utils/recommender';
import { TasteDnaPanel } from './TasteDnaPanel';

interface TasteDnaViewProps {
  catalog: Movie[];
  library: Record<string, LibraryEntry>;
}

export function TasteDnaView({ catalog, library }: TasteDnaViewProps) {
  const insights = useMemo(() => computeLibraryInsights(catalog, library), [catalog, library]);

  const maxGenreCount = Math.max(1, ...insights.topGenres.map((g) => g.count));
  const maxHistCount = Math.max(1, ...insights.ratingHistogram.map((b) => b.count));

  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
      <div className="border-b border-black/10 pb-6 dark:border-white/10">
        <h1 className="font-display text-3xl font-bold tracking-tight text-ink">My Taste DNA</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
          What your library says about your taste, in plain numbers and a shareable card.
        </p>
      </div>

      <div className="mt-8 space-y-8">
        <TasteDnaPanel library={library} />

        <div className="grid grid-cols-2 divide-y divide-black/10 rounded-xl border border-black/10 bg-surface dark:divide-white/10 dark:border-white/10 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="p-5">
            <p className="text-xs text-muted">Total watch time</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-ink">
              {insights.totalHours}h
            </p>
            <p className="mt-1 text-xs tabular-nums text-faint">
              {insights.watchedCount} {insights.watchedCount === 1 ? 'movie' : 'movies'} watched
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-muted">Completion rate</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-ink">
              {insights.completionRate}%
            </p>
            <p className="mt-1 text-xs tabular-nums text-faint">
              {insights.watchedCount} watched, {insights.watchingCount} in progress
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-muted">Your average rating</p>
            {insights.avgUserRating !== null ? (
              <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-ink">
                {insights.avgUserRating.toFixed(1)}
              </p>
            ) : (
              <p className="mt-2 text-sm font-medium text-muted">No ratings yet</p>
            )}
            <p className="mt-1 text-xs tabular-nums text-faint">
              {insights.avgCommunityDelta !== null
                ? `${insights.avgCommunityDelta >= 0 ? '+' : ''}${insights.avgCommunityDelta.toFixed(2)} vs community average`
                : 'Rate titles to compare'}
            </p>
          </div>
          <div className="p-5">
            <p className="text-xs text-muted">Queued next</p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-ink">
              {insights.watchlistCount}
            </p>
            <p className="mt-1 text-xs text-faint">Titles in your watchlist</p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Genre distribution */}
          <div className="rounded-xl border border-black/10 bg-surface p-6 dark:border-white/10">
            <h2 className="font-display text-lg font-bold text-ink">Genre distribution</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              How many titles you track in each genre and how you rated them.
            </p>
            <div className="mt-5 space-y-3.5">
              {insights.topGenres.length === 0 ? (
                <p className="text-sm text-faint">Add titles to see genre breakdowns.</p>
              ) : (
                insights.topGenres.map((item) => (
                  <div key={item.genre}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-ink">{item.genre}</span>
                      <span className="tabular-nums text-muted">
                        {item.count} {item.count === 1 ? 'title' : 'titles'}
                        {item.avgRating !== null ? `, avg ${item.avgRating}` : ''}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/8 dark:bg-white/8">
                      <div
                        className="h-full rounded-full bg-accent"
                        style={{ width: `${(item.count / maxGenreCount) * 100}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Rating histogram */}
          <div className="rounded-xl border border-black/10 bg-surface p-6 dark:border-white/10">
            <h2 className="font-display text-lg font-bold text-ink">Rating distribution</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              How you score the titles you track, from 1 to 10.
            </p>
            <div className="mt-6 flex h-44 items-end gap-2">
              {insights.ratingHistogram.map((bucket) => (
                <div key={bucket.rating} className="flex flex-1 flex-col items-center gap-1.5">
                  <span className="text-[10px] tabular-nums text-muted">
                    {bucket.count > 0 ? bucket.count : ''}
                  </span>
                  <div className="flex h-32 w-full items-end rounded-sm bg-black/[0.04] dark:bg-white/[0.05]">
                    <div
                      className="w-full rounded-sm bg-warning"
                      style={{
                        height: `${bucket.count > 0 ? Math.max(12, (bucket.count / maxHistCount) * 100) : 0}%`,
                      }}
                    />
                  </div>
                  <span className="text-[11px] tabular-nums text-muted">{bucket.rating}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Average taste axes */}
          <div className="rounded-xl border border-black/10 bg-surface p-6 dark:border-white/10">
            <h2 className="font-display text-lg font-bold text-ink">Derived taste vector</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Averaged from the style profile of each film in your library.
            </p>
            <div className="mt-5 space-y-4">
              {[
                { label: 'Pacing', left: 'Slow burn', right: 'Relentless', val: insights.averageAxes.pacing },
                { label: 'Tone', left: 'Lighthearted', right: 'Somber', val: insights.averageAxes.tone },
                { label: 'Scale', left: 'Intimate', right: 'Epic', val: insights.averageAxes.scale },
                { label: 'Style', left: 'Grounded', right: 'Surreal', val: insights.averageAxes.style },
              ].map((axis) => (
                <div key={axis.label}>
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-ink">{axis.label}</span>
                    <span className="tabular-nums text-muted">
                      {Math.round(axis.val * 100)} / 100
                    </span>
                  </div>
                  <div className="relative mt-2 h-2 rounded-full bg-black/8 dark:bg-white/10">
                    <div
                      className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent-strong"
                      style={{ left: `${axis.val * 100}%` }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-faint">
                    <span>{axis.left}</span>
                    <span>{axis.right}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Top productions */}
          <div className="rounded-xl border border-black/10 bg-surface p-6 dark:border-white/10">
            <h2 className="font-display text-lg font-bold text-ink">Most-watched productions</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Production companies that show up most across your library.
            </p>
            <div className="mt-5 divide-y divide-black/8 dark:divide-white/8">
              {insights.topProductions.length === 0 ? (
                <p className="text-sm text-faint">No production data yet.</p>
              ) : (
                insights.topProductions.map((st, idx) => (
                  <div key={st.production} className="flex items-center justify-between py-3 text-sm">
                    <span className="flex min-w-0 items-center text-ink">
                      <span className="mr-3 w-5 shrink-0 text-xs tabular-nums text-faint">
                        {idx + 1}
                      </span>
                      <span className="truncate">{st.production}</span>
                    </span>
                    <span className="ml-3 shrink-0 text-xs tabular-nums text-muted">
                      {st.count} {st.count === 1 ? 'title' : 'titles'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
