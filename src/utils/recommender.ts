import type {
  Movie,
  LibraryEntry,
  MatchBreakdown,
  MoodKey,
  RecommendationResult,
  TasteAxes,
  TasteProfile,
} from '../types/movie';
import { RECOMMENDATION_CONFIG } from '../config/app.config';

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function jaccardSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a.map((item) => item.toLowerCase()));
  const setB = new Set(b.map((item) => item.toLowerCase()));
  let intersection = 0;
  for (const item of setA) {
    if (setB.has(item)) intersection += 1;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function sharedItems(a: string[], b: string[]): string[] {
  const setB = new Set(b.map((item) => item.toLowerCase()));
  return a.filter((item) => setB.has(item.toLowerCase()));
}

function axisSimilarity(a: TasteAxes, b: TasteAxes): number {
  const diffs = [
    Math.abs(a.pacing - b.pacing),
    Math.abs(a.tone - b.tone),
    Math.abs(a.scale - b.scale),
    Math.abs(a.style - b.style),
  ];
  const avgDiff = diffs.reduce((acc, d) => acc + d, 0) / diffs.length;
  return clamp01(1 - avgDiff);
}

function describeAxisDelta(candidate: TasteAxes, target: TasteAxes): string | null {
  const pacingClose = Math.abs(candidate.pacing - target.pacing) < 0.2;
  const toneClose = Math.abs(candidate.tone - target.tone) < 0.2;
  if (pacingClose && toneClose) {
    return candidate.tone > 0.6
      ? 'Matches your preference for contemplative, heavier tone'
      : 'Aligns with your upbeat emotional tone and pacing';
  }
  if (Math.abs(candidate.style - target.style) < 0.18) {
    return candidate.style > 0.6
      ? 'Hits a similar surreal, imaginative visual sensibility'
      : 'Shares grounded, character-first storytelling';
  }
  if (Math.abs(candidate.scale - target.scale) < 0.18) {
    return candidate.scale > 0.65
      ? 'Delivers grand world-building scope'
      : 'Keeps focus intimate and character-driven';
  }
  return null;
}

export function computePairMatch(target: Movie, candidate: Movie): MatchBreakdown {
  const genreSim = jaccardSimilarity(target.genres, candidate.genres);
  const themeSim = jaccardSimilarity(target.themes, candidate.themes);
  const moodSim = jaccardSimilarity(target.moods, candidate.moods);
  const themeCombined = clamp01(genreSim * 0.45 + themeSim * 0.35 + moodSim * 0.2);

  const toneScore = clamp01(
    1 -
      (Math.abs(target.axes.tone - candidate.axes.tone) * 0.6 +
        Math.abs(target.axes.style - candidate.axes.style) * 0.4),
  );
  const pacingScore = clamp01(
    1 -
      (Math.abs(target.axes.pacing - candidate.axes.pacing) * 0.65 +
        Math.abs(target.axes.scale - candidate.axes.scale) * 0.35),
  );

  const sameProduction = target.production.toLowerCase() === candidate.production.toLowerCase();
  const sameDirector = target.director.toLowerCase() === candidate.director.toLowerCase();
  const yearGap = Math.abs(target.year - candidate.year);
  const eraProximity = clamp01(1 - yearGap / 30);
  const qualityBonus = clamp01((candidate.score - 6.5) / 3.0);
  const productionEraScore = clamp01(
    (sameDirector ? 0.4 : 0) + (sameProduction ? 0.3 : 0) + eraProximity * 0.2 + qualityBonus * 0.35,
  );

  const totalRaw =
    themeCombined * 0.42 + toneScore * 0.28 + pacingScore * 0.18 + productionEraScore * 0.12;
  const total = Math.round(clamp01(totalRaw) * 100);

  const reasons: string[] = [];
  const commonGenres = sharedItems(target.genres, candidate.genres);
  const commonThemes = sharedItems(target.themes, candidate.themes);

  if (sameDirector) {
    reasons.push(`Directed by ${candidate.director}`);
  } else if (sameProduction) {
    reasons.push(`Same production company (${candidate.production})`);
  }
  if (commonThemes.length > 0) {
    reasons.push(`Shared themes: ${commonThemes.slice(0, 2).join(', ')}`);
  }
  if (commonGenres.length > 0) {
    reasons.push(`Overlaps in ${commonGenres.slice(0, 2).join(' & ')}`);
  }
  const axisNote = describeAxisDelta(candidate.axes, target.axes);
  if (axisNote && reasons.length < 3) {
    reasons.push(axisNote);
  }
  if (reasons.length === 0) {
    reasons.push(`High community acclaim (${candidate.score.toFixed(1)}/10)`);
  }

  return {
    total,
    themeScore: Math.round(themeCombined * 100),
    toneScore: Math.round(toneScore * 100),
    productionEraScore: Math.round(productionEraScore * 100),
    pacingScore: Math.round(pacingScore * 100),
    reasons: reasons.slice(0, 3),
  };
}

export function blendTwoTitles(
  catalog: Movie[],
  titleA: Movie,
  titleB: Movie | null,
  ratioA: number, // 0..100 weight on titleA
  options?: {
    excludedGenres?: string[];
    maxRuntimeMin?: number | null;
    excludeIds?: Set<string>;
    limit?: number;
  },
): RecommendationResult[] {
  const weightA = clamp01(ratioA / 100);
  const weightB = titleB ? 1 - weightA : 0;
  const normalizedA = titleB ? weightA : 1;
  const excludedSet = new Set(
    (options?.excludedGenres ?? []).map((g) => g.toLowerCase()),
  );
  const limit = options?.limit ?? 8;

  const results: RecommendationResult[] = [];

  for (const candidate of catalog) {
    if (candidate.id === titleA.id) continue;
    if (titleB && candidate.id === titleB.id) continue;
    if (options?.excludeIds?.has(candidate.id)) continue;
    if (options?.maxRuntimeMin && candidate.runtimeMin > options.maxRuntimeMin) continue;
    if (
      excludedSet.size > 0 &&
      candidate.genres.some((g) => excludedSet.has(g.toLowerCase()))
    ) {
      continue;
    }

    const matchA = computePairMatch(titleA, candidate);
    if (!titleB) {
      results.push({ movie: candidate, match: matchA });
      continue;
    }

    const matchB = computePairMatch(titleB, candidate);
    const total = Math.round(matchA.total * normalizedA + matchB.total * weightB);
    const themeScore = Math.round(
      matchA.themeScore * normalizedA + matchB.themeScore * weightB,
    );
    const toneScore = Math.round(
      matchA.toneScore * normalizedA + matchB.toneScore * weightB,
    );
    const productionEraScore = Math.round(
      matchA.productionEraScore * normalizedA + matchB.productionEraScore * weightB,
    );
    const pacingScore = Math.round(
      matchA.pacingScore * normalizedA + matchB.pacingScore * weightB,
    );

    const combinedReasons = Array.from(
      new Set([
        ...matchA.reasons.slice(0, normalizedA >= 0.4 ? 2 : 1),
        ...matchB.reasons.slice(0, weightB >= 0.4 ? 2 : 1),
      ]),
    ).slice(0, 3);

    results.push({
      movie: candidate,
      match: {
        total,
        themeScore,
        toneScore,
        productionEraScore,
        pacingScore,
        reasons: combinedReasons,
      },
    });
  }

  return results
    .sort((a, b) => b.match.total - a.match.total || b.movie.score - a.movie.score)
    .slice(0, limit);
}

/**
 * Live API results that are not part of the hand-authored catalog do not have
 * real taste vectors (pacing/tone/scale/style) or mood data yet. Keep them out
 * of taste scoring so a neutral placeholder can never masquerade as a 90% match.
 */
export function filterTasteReadyCatalog(catalog: Movie[]): Movie[] {
  return catalog.filter((item) => !item.isLiveResult);
}

/**
 * Derives taste axes from highly rated / favorited library entries, but only
 * while the user has not manually calibrated their profile. Once `calibratedAt`
 * is set, the explicit axes from Matcher calibration always win.
 */
export function deriveTasteProfileFromLibrary(
  catalog: Movie[],
  library: Record<string, LibraryEntry>,
  baseProfile: TasteProfile,
): TasteProfile {
  if (baseProfile.calibratedAt) return baseProfile;

  const byId = new Map(catalog.map((item) => [item.id, item]));
  const positivelyRated = Object.values(library).filter(
    (entry) => (entry.rating !== null && entry.rating >= 8) || entry.favorite,
  );
  if (positivelyRated.length === 0) return baseProfile;

  let pacing = 0;
  let tone = 0;
  let scale = 0;
  let style = 0;
  let weightSum = 0;

  for (const entry of positivelyRated) {
    const movie = byId.get(entry.movieId);
    if (!movie) continue;
    // Keep weights strictly positive even for unusual favorite + low rating combinations.
    const weight = Math.max(0.5, (entry.rating ?? 8) - 6 + (entry.favorite ? 2 : 0));
    pacing += movie.axes.pacing * weight;
    tone += movie.axes.tone * weight;
    scale += movie.axes.scale * weight;
    style += movie.axes.style * weight;
    weightSum += weight;
  }

  if (weightSum === 0) return baseProfile;

  return {
    ...baseProfile,
    axes: {
      pacing: Number(clamp01(pacing / weightSum).toFixed(2)),
      tone: Number(clamp01(tone / weightSum).toFixed(2)),
      scale: Number(clamp01(scale / weightSum).toFixed(2)),
      style: Number(clamp01(style / weightSum).toFixed(2)),
    },
  };
}

export function recommendForProfile(
  catalog: Movie[],
  profile: TasteProfile,
  library: Record<string, LibraryEntry>,
  options?: {
    excludeLibrary?: boolean;
    mood?: MoodKey;
    limit?: number;
  },
): RecommendationResult[] {
  const byId = new Map(catalog.map((a) => [a.id, a]));
  const favMovie = profile.favoriteMovieIds
    .map((id) => byId.get(id))
    .filter((a): a is Movie => Boolean(a));

  const preferredGenres = new Map<string, number>();
  const preferredThemes = new Map<string, number>();
  const preferredProductions = new Set<string>();

  for (const fav of favMovie) {
    preferredProductions.add(fav.production.toLowerCase());
    for (const g of fav.genres) {
      preferredGenres.set(g.toLowerCase(), (preferredGenres.get(g.toLowerCase()) ?? 0) + 1);
    }
    for (const t of fav.themes) {
      preferredThemes.set(t.toLowerCase(), (preferredThemes.get(t.toLowerCase()) ?? 0) + 1);
    }
  }

  const excludedSet = new Set(profile.excludedGenres.map((g) => g.toLowerCase()));
  const limit = options?.limit ?? RECOMMENDATION_CONFIG.defaultLimit;
  const results: RecommendationResult[] = [];

  for (const candidate of catalog) {
    if (options?.excludeLibrary && library[candidate.id]) continue;
    if (options?.mood && !candidate.moods.includes(options.mood)) continue;
    if (profile.maxRuntimeMin && candidate.runtimeMin > profile.maxRuntimeMin) continue;
    if (
      excludedSet.size > 0 &&
      candidate.genres.some((g) => excludedSet.has(g.toLowerCase()))
    ) {
      continue;
    }

    const axSim = axisSimilarity(profile.axes, candidate.axes);

    let genreAffinity = 0.5;
    let themeAffinity = 0.5;
    const matchedGenres: string[] = [];
    const matchedThemes: string[] = [];

    if (favMovie.length > 0) {
      const maxGenreWeight = favMovie.length;
      const gHits = candidate.genres.reduce((sum, g) => {
        const w = preferredGenres.get(g.toLowerCase()) ?? 0;
        if (w > 0) matchedGenres.push(g);
        return sum + w;
      }, 0);
      genreAffinity = clamp01(gHits / (maxGenreWeight * 1.6));

      const tHits = candidate.themes.reduce((sum, t) => {
        const w = preferredThemes.get(t.toLowerCase()) ?? 0;
        if (w > 0) matchedThemes.push(t);
        return sum + w;
      }, 0);
      themeAffinity = clamp01(tHits / Math.max(1, maxGenreWeight * 0.9));
    }

    const productionMatch = preferredProductions.has(candidate.production.toLowerCase());
    const qualityScore = clamp01((candidate.score - 6.8) / 2.6);

    const themeScore = clamp01(genreAffinity * 0.55 + themeAffinity * 0.45);
    const toneScore = clamp01(
      1 -
        (Math.abs(profile.axes.tone - candidate.axes.tone) * 0.6 +
          Math.abs(profile.axes.style - candidate.axes.style) * 0.4),
    );
    const pacingScore = clamp01(
      1 -
        (Math.abs(profile.axes.pacing - candidate.axes.pacing) * 0.65 +
          Math.abs(profile.axes.scale - candidate.axes.scale) * 0.35),
    );
    const productionEraScore = clamp01((productionMatch ? 0.55 : 0.15) + qualityScore * 0.65);

    const total = Math.round(
      clamp01(
        themeScore * 0.36 +
          toneScore * 0.24 +
          pacingScore * 0.16 +
          axSim * 0.1 +
          productionEraScore * 0.14,
      ) * 100,
    );

    const reasons: string[] = [];
    if (productionMatch) reasons.push(`Production favorite: ${candidate.production}`);
    if (matchedThemes.length > 0) {
      reasons.push(`Matches themes: ${matchedThemes.slice(0, 2).join(', ')}`);
    } else if (matchedGenres.length > 0) {
      reasons.push(`Matches ${matchedGenres.slice(0, 2).join(' & ')}`);
    }
    const axisNote = describeAxisDelta(candidate.axes, profile.axes);
    if (axisNote) reasons.push(axisNote);
    if (reasons.length === 0) {
      reasons.push(`Acclaimed pick (${candidate.score.toFixed(1)}/10)`);
    }

    results.push({
      movie: candidate,
      match: {
        total,
        themeScore: Math.round(themeScore * 100),
        toneScore: Math.round(toneScore * 100),
        productionEraScore: Math.round(productionEraScore * 100),
        pacingScore: Math.round(pacingScore * 100),
        reasons: reasons.slice(0, 3),
      },
    });
  }

  return results
    .sort((a, b) => b.match.total - a.match.total || b.movie.score - a.movie.score)
    .slice(0, limit);
}

export function pickSurpriseRecommendation(
  catalog: Movie[],
  library: Record<string, LibraryEntry>,
  options: {
    mood?: MoodKey | 'any';
    maxRuntimeMin?: number | null;
    excludeWatched?: boolean;
    seed?: number; // Deterministic seed support for unit testing
  },
): Movie | null {
  const candidates = catalog.filter((movie) => {
    if (options.excludeWatched && library[movie.id]) return false;
    if (options.mood && options.mood !== 'any' && !movie.moods.includes(options.mood)) {
      return false;
    }
    if (options.maxRuntimeMin && movie.runtimeMin > options.maxRuntimeMin) return false;
    return true;
  });

  if (candidates.length === 0) return null;

  // Weight toward higher quality titles while preserving genuine surprise
  const weights = candidates.map((a) => Math.max(0.5, a.score - 6.5));
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  const rand =
    typeof options.seed === 'number'
      ? Math.abs(Math.sin(options.seed * 9301 + 49297) % 1)
      : Math.random();
  let threshold = rand * totalWeight;
  for (let i = 0; i < candidates.length; i += 1) {
    threshold -= weights[i];
    if (threshold <= 0) return candidates[i];
  }
  return candidates[candidates.length - 1];
}

export interface LibraryInsights {
  totalTracked: number;
  watchedCount: number;
  watchingCount: number;
  watchlistCount: number;
  totalHours: number;
  completionRate: number;
  avgUserRating: number | null;
  avgCommunityDelta: number | null;
  topGenres: { genre: string; count: number; avgRating: number | null }[];
  topProductions: { production: string; count: number }[];
  ratingHistogram: { rating: number; count: number }[];
  averageAxes: TasteAxes;
}

export function computeLibraryInsights(
  catalog: Movie[],
  library: Record<string, LibraryEntry>,
): LibraryInsights {
  const byId = new Map(catalog.map((a) => [a.id, a]));
  const entries = Object.values(library).filter((e) => byId.has(e.movieId));

  const watchedCount = entries.filter((e) => e.status === 'watched').length;
  const watchingCount = entries.filter((e) => e.status === 'watching').length;
  const watchlistCount = entries.filter((e) => e.status === 'watchlist').length;

  let totalMinutes = 0;
  let ratedSum = 0;
  let ratedCount = 0;
  let deltaSum = 0;

  const genreStats = new Map<string, { count: number; rSum: number; rCount: number }>();
  const productionCounts = new Map<string, number>();
  const histCounts = new Array<number>(10).fill(0);

  let pacing = 0;
  let tone = 0;
  let scale = 0;
  let style = 0;

  for (const entry of entries) {
    const movie = byId.get(entry.movieId)!;
    // A movie only counts toward watch time once watched in full.
    if (entry.status === 'watched') totalMinutes += movie.runtimeMin;

    pacing += movie.axes.pacing;
    tone += movie.axes.tone;
    scale += movie.axes.scale;
    style += movie.axes.style;

    productionCounts.set(movie.production, (productionCounts.get(movie.production) ?? 0) + 1);

    for (const genre of movie.genres) {
      const prev = genreStats.get(genre) ?? { count: 0, rSum: 0, rCount: 0 };
      prev.count += 1;
      if (entry.rating !== null) {
        prev.rSum += entry.rating;
        prev.rCount += 1;
      }
      genreStats.set(genre, prev);
    }

    if (entry.rating !== null) {
      ratedSum += entry.rating;
      ratedCount += 1;
      deltaSum += entry.rating - movie.score;
      const idx = Math.max(0, Math.min(9, Math.round(entry.rating) - 1));
      histCounts[idx] += 1;
    }
  }

  const startedCount = watchedCount + watchingCount + entries.filter((e) => e.status === 'dropped' || e.status === 'paused').length;
  const completionRate = startedCount > 0 ? Math.round((watchedCount / startedCount) * 100) : 0;

  const topGenres = Array.from(genreStats.entries())
    .map(([genre, s]) => ({
      genre,
      count: s.count,
      avgRating: s.rCount > 0 ? Number((s.rSum / s.rCount).toFixed(1)) : null,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 7);

  const topProductions = Array.from(productionCounts.entries())
    .map(([production, count]) => ({ production, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);

  const denom = Math.max(1, entries.length);

  return {
    totalTracked: entries.length,
    watchedCount,
    watchingCount,
    watchlistCount,
    totalHours: Number((totalMinutes / 60).toFixed(1)),
    completionRate,
    avgUserRating: ratedCount > 0 ? Number((ratedSum / ratedCount).toFixed(1)) : null,
    avgCommunityDelta: ratedCount > 0 ? Number((deltaSum / ratedCount).toFixed(2)) : null,
    topGenres,
    topProductions,
    ratingHistogram: histCounts.map((count, i) => ({ rating: i + 1, count })),
    averageAxes: {
      pacing: entries.length > 0 ? Number((pacing / denom).toFixed(2)) : 0.5,
      tone: entries.length > 0 ? Number((tone / denom).toFixed(2)) : 0.5,
      scale: entries.length > 0 ? Number((scale / denom).toFixed(2)) : 0.5,
      style: entries.length > 0 ? Number((style / denom).toFixed(2)) : 0.5,
    },
  };
}
