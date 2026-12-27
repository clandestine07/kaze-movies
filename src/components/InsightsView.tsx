import { Lock, ShieldCheck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PITCH_PILLARS } from '../data/collections';
import type { Movie, LibraryEntry, ServerHealthInfo } from '../types/movie';
import { fetchHealthInfo } from '../utils/api';
import { TasteDnaPanel } from './TasteDnaPanel';
import { computeLibraryInsights } from '../utils/recommender';

interface InsightsViewProps {
  catalog: Movie[];
  library: Record<string, LibraryEntry>;
}

type InsightsTab = 'dna' | 'pitch' | 'security';

export function InsightsView({ catalog, library }: InsightsViewProps) {
  const [tab, setTab] = useState<InsightsTab>('dna');
  const [health, setHealth] = useState<ServerHealthInfo | null>(null);

  const insights = useMemo(
    () => computeLibraryInsights(catalog, library),
    [catalog, library],
  );

  useEffect(() => {
    fetchHealthInfo().then((res) => {
      if (res.ok) setHealth(res.data);
    });
  }, []);

  const maxGenreCount = Math.max(1, ...insights.topGenres.map((g) => g.count));
  const maxHistCount = Math.max(1, ...insights.ratingHistogram.map((b) => b.count));

  return (
    <div className="mx-auto max-w-[1320px] px-4 pb-12 pt-8 sm:px-6 lg:px-8">
      <div className="flex flex-col gap-4 border-b border-black/10 pb-6 dark:border-white/10 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#141518] dark:text-[#f5f3ee]">
            Insights & Architecture
          </h1>
          <p className="mt-1 text-sm text-[#5d626b] dark:text-[#9ba1a6]">
            Your derived taste analytics alongside Kaze’s product thesis and verified security controls.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 self-start rounded-lg bg-black/[0.05] p-1 dark:bg-white/[0.06]"
          role="tablist"
          aria-label="Insights sections"
        >
          {[
            { id: 'dna', label: 'My Taste DNA' },
            { id: 'pitch', label: 'Product Thesis' },
            { id: 'security', label: 'Security Posture' },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id as InsightsTab)}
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

      {tab === 'dna' && (
        <div className="mt-8 space-y-8">
          <TasteDnaPanel library={library} />
          <div className="grid grid-cols-2 divide-y divide-black/10 rounded-xl border border-black/10 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#111318] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-5">
              <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Total watch time</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141518] dark:text-[#f5f3ee]">
                {insights.totalHours}h
              </p>
              <p className="mt-1 text-xs font-mono tabular-nums text-[#696f78] dark:text-[#868d96]">
                {insights.watchedCount} movies watched
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Completion rate</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141518] dark:text-[#f5f3ee]">
                {insights.completionRate}%
              </p>
              <p className="mt-1 text-xs font-mono tabular-nums text-[#696f78] dark:text-[#868d96]">
                {insights.watchedCount} watched · {insights.watchingCount} active
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Your average rating</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141518] dark:text-[#f5f3ee]">
                {insights.avgUserRating !== null ? insights.avgUserRating.toFixed(1) : '—'}
              </p>
              <p className="mt-1 text-xs font-mono tabular-nums text-[#696f78] dark:text-[#868d96]">
                {insights.avgCommunityDelta !== null
                  ? `${insights.avgCommunityDelta >= 0 ? '+' : ''}${insights.avgCommunityDelta.toFixed(2)} vs community`
                  : 'Rate titles to compare'}
              </p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Queued next</p>
              <p className="mt-1 font-mono text-2xl font-medium tabular-nums text-[#141518] dark:text-[#f5f3ee]">
                {insights.watchlistCount}
              </p>
              <p className="mt-1 text-xs text-[#696f78] dark:text-[#868d96]">Titles in your watchlist</p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Genre Distribution */}
            <div className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318]">
              <h2 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                Genre Distribution
              </h2>
              <p className="mt-1 text-xs text-[#5d626b] dark:text-[#9ba1a6]">
                Count and mean personal score across genres in your library.
              </p>
              <div className="mt-5 space-y-3.5">
                {insights.topGenres.length === 0 ? (
                  <p className="text-sm text-[#696f78] dark:text-[#868d96]">Add titles to see genre breakdowns.</p>
                ) : (
                  insights.topGenres.map((item) => (
                    <div key={item.genre}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[#141518] dark:text-[#f5f3ee]">
                          {item.genre}
                        </span>
                        <span className="font-mono tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                          {item.count} {item.count === 1 ? 'title' : 'titles'}
                          {item.avgRating !== null ? ` · avg ${item.avgRating}` : ''}
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-black/8 dark:bg-white/8">
                        <div
                          className="h-full rounded-full bg-[#e5484d] transition-all duration-300"
                          style={{ width: `${(item.count / maxGenreCount) * 100}%` }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Rating Histogram */}
            <div className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318]">
              <h2 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                Rating Distribution
              </h2>
              <p className="mt-1 text-xs text-[#5d626b] dark:text-[#9ba1a6]">
                How strictly or generously you score completed and active series.
              </p>
              <div className="mt-6 flex h-44 items-end gap-2">
                {insights.ratingHistogram.map((bucket) => (
                  <div key={bucket.rating} className="flex flex-1 flex-col items-center gap-1.5">
                    <span className="font-mono text-[10px] tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                      {bucket.count > 0 ? bucket.count : ''}
                    </span>
                    <div className="flex h-32 w-full items-end rounded-sm bg-black/[0.04] dark:bg-white/[0.05]">
                      <div
                        className="w-full rounded-sm bg-[#d9a441] transition-all duration-300"
                        style={{
                          height: `${bucket.count > 0 ? Math.max(12, (bucket.count / maxHistCount) * 100) : 0}%`,
                        }}
                      />
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                      {bucket.rating}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Average Taste Axes */}
            <div className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318]">
              <h2 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                Derived Taste Vector
              </h2>
              <p className="mt-1 text-xs text-[#5d626b] dark:text-[#9ba1a6]">
                Calculated directly from the stylistic profiles of movie in your library.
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
                      <span className="font-medium text-[#141518] dark:text-[#f5f3ee]">{axis.label}</span>
                      <span className="font-mono tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                        {Math.round(axis.val * 100)} / 100
                      </span>
                    </div>
                    <div className="relative mt-2 h-2 rounded-full bg-black/8 dark:bg-white/10">
                      <div
                        className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#e5484d] dark:border-[#111318]"
                        style={{ left: `${axis.val * 100}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[11px] text-[#696f78] dark:text-[#868d96]">
                      <span>{axis.left}</span>
                      <span>{axis.right}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Productions */}
            <div className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318]">
              <h2 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                Most-Watched Productions
              </h2>
              <p className="mt-1 text-xs text-[#5d626b] dark:text-[#9ba1a6]">
                Production companies appearing most frequently across your tracked catalog.
              </p>
              <div className="mt-5 divide-y divide-black/8 dark:divide-white/8">
                {insights.topProductions.length === 0 ? (
                  <p className="text-sm text-[#696f78] dark:text-[#868d96]">No production data yet.</p>
                ) : (
                  insights.topProductions.map((st, idx) => (
                    <div key={st.production} className="flex items-center justify-between py-3 text-sm">
                      <span className="text-[#141518] dark:text-[#f5f3ee]">
                        <span className="mr-3 font-mono text-xs text-[#696f78] dark:text-[#868d96]">
                          0{idx + 1}
                        </span>
                        {st.production}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#5d626b] dark:text-[#9ba1a6]">
                        {st.count} {st.count === 1 ? 'title' : 'titles'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'pitch' && (
        <div className="mt-8 space-y-8">
          <div className="rounded-xl border border-black/10 bg-white p-8 dark:border-white/10 dark:bg-[#111318]">
            <p className="text-xs font-medium text-[#e5484d]">Seed A Product Narrative</p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-[#141518] dark:text-[#f5f3ee] max-w-2xl text-balance">
              Replacing popularity-sorted databases with explainable movie taste intelligence.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#474c54] dark:text-[#b4b9c0]">
              Built from the ground up as a consumer-grade discovery platform: crisp editorial presentation, deterministic taste matching users can actually inspect, and a hardened full-stack API architecture ready to scale past prototype.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {PITCH_PILLARS.map((pillar) => (
              <div
                key={pillar.number}
                className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318]"
              >
                <p className="font-mono text-xs text-[#5d626b] dark:text-[#9ba1a6]">
                  {pillar.number}.
                </p>
                <h3 className="mt-2 font-display text-xl font-bold text-[#141518] dark:text-[#f5f3ee]">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#474c54] dark:text-[#b4b9c0]">
                  {pillar.body}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 divide-y divide-black/10 rounded-xl border border-black/10 bg-white dark:divide-white/10 dark:border-white/10 dark:bg-[#111318] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <div className="p-6">
              <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Monetization path</p>
              <p className="mt-1 font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                Freemium + Taste Pro
              </p>
              <p className="mt-1.5 text-xs text-[#5d626b] dark:text-[#9ba1a6] leading-relaxed">
                Free core discovery, tracking, and account cloud sync; Pro tier adds taste-compatibility group rooms and affiliate streaming links.
              </p>
            </div>
            <div className="p-6">
              <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Distribution wedge</p>
              <p className="mt-1 font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                Shareable Taste Cards
              </p>
              <p className="mt-1.5 text-xs text-[#5d626b] dark:text-[#9ba1a6] leading-relaxed">
                Exportable curated lists and transparent taste-axis profiles drive organic social sharing without paid acquisition bloat.
              </p>
            </div>
            <div className="p-6">
              <p className="text-xs text-[#5d626b] dark:text-[#9ba1a6]">Defensible moat</p>
              <p className="mt-1 font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                Mood-Axis Knowledge Graph
              </p>
              <p className="mt-1.5 text-xs text-[#5d626b] dark:text-[#9ba1a6] leading-relaxed">
                Compounding user calibration feedback refines pacing, tone, and scale weights far beyond simple genre co-occurrence.
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="mt-8 space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318]">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#2ea043]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                  Implemented Safeguards
                </h2>
              </div>
              <ul className="mt-4 divide-y divide-black/8 text-sm dark:divide-white/8">
                {[
                  ['Password hashing', 'Async Node scrypt with unique 16-byte random salt, timing-safe comparison & length caps'],
                  ['Session tokens', '256-bit opaque tokens in HttpOnly, SameSite=Lax cookies — never readable by client JS'],
                  ['API proxy isolation', 'Allowlisted TMDB host, 5s upstream timeout, response cache, URL sanitizer'],
                  ['Brute-force protection', 'Sliding-window IP limiters, sweeping maps & per-IP/email 5-attempt cooldown'],
                  ['XSS & CSV hardening', 'Safe React rendering, http/https URL guard, CSV formula escaping + BOM'],
                  ['Origin verification', 'Same-origin check on state-changing API routes + SameSite session cookies'],
                ].map(([label, desc]) => (
                  <li key={label} className="py-3">
                    <p className="font-medium text-[#141518] dark:text-[#f5f3ee]">{label}</p>
                    <p className="mt-0.5 text-xs text-[#5d626b] dark:text-[#9ba1a6]">{desc}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-[#111318]">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-[#e5484d]" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-[#141518] dark:text-[#f5f3ee]">
                  Live Server Check
                </h2>
              </div>
              {health ? (
                <dl className="mt-4 divide-y divide-black/8 text-xs dark:divide-white/8">
                  <div className="flex justify-between py-3">
                    <dt className="text-[#5d626b] dark:text-[#9ba1a6]">Auth scheme</dt>
                    <dd className="font-mono text-[#141518] dark:text-[#f5f3ee] text-right">{health.authScheme}</dd>
                  </div>
                  <div className="flex justify-between py-3">
                    <dt className="text-[#5d626b] dark:text-[#9ba1a6]">Upstream API proxy</dt>
                    <dd className="font-mono text-[#141518] dark:text-[#f5f3ee] text-right">{health.movieApiHost}</dd>
                  </div>
                  <div className="flex justify-between py-3">
                    <dt className="text-[#5d626b] dark:text-[#9ba1a6]">Catalog indexed</dt>
                    <dd className="font-mono tabular-nums text-[#141518] dark:text-[#f5f3ee]">{health.catalogSize} titles</dd>
                  </div>
                  <div className="flex justify-between py-3">
                    <dt className="text-[#5d626b] dark:text-[#9ba1a6]">Cached search queries</dt>
                    <dd className="font-mono tabular-nums text-[#141518] dark:text-[#f5f3ee]">
                      {health.cacheEntries} ({health.cacheHits} hits)
                    </dd>
                  </div>
                  <div className="flex justify-between py-3">
                    <dt className="text-[#5d626b] dark:text-[#9ba1a6]">Rate-limit window</dt>
                    <dd className="font-mono tabular-nums text-[#141518] dark:text-[#f5f3ee]">{health.rateLimitWindowSec}s sliding</dd>
                  </div>
                  <div className="py-3">
                    <dt className="text-[#5d626b] dark:text-[#9ba1a6] mb-2">Active HTTP security headers</dt>
                    <dd className="flex flex-wrap gap-1.5 font-mono text-[11px] text-[#474c54] dark:text-[#b4b9c0]">
                      {health.securityHeaders.join(' · ')}
                    </dd>
                  </div>
                </dl>
              ) : (
                <p className="mt-4 text-xs text-[#696f78] dark:text-[#868d96]">
                  Live server endpoint did not respond; running with local client safeguards.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
