import { COMPARE_CONFIG, TASTE_PROFILE_CONFIG } from '../config/app.config';
import { MOODS } from '../data/collections';
import type {
  MoodKey,
  Movie,
  RecommendationResult,
  TasteAxes,
  TasteProfile,
} from '../types/movie';
import { filterTasteReadyCatalog, recommendForProfile } from './recommender';

export interface CompareBreakdown {
  stories: number;
  tone: number;
  pacing: number;
  sharedFavorites: number;
}

export interface TasteComparison {
  score: number;
  headline: string;
  summary: string;
  breakdown: CompareBreakdown;
  sharedFilms: Movie[];
  sharedGenres: string[];
  sharedThemes: string[];
  sharedMoods: MoodKey[];
  reasons: string[];
  differenceNote: string;
  leftProfile: TasteProfile;
  rightProfile: TasteProfile;
  bothWouldLove: RecommendationResult[];
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/**
 * Resolves raw compare IDs against the taste-ready curated catalog. Keeps the
 * caller's order, drops duplicates/unknown/live entries, and caps at 5 picks.
 */
export function resolveCompareFavorites(catalog: Movie[], ids: string[]): Movie[] {
  const byId = new Map(filterTasteReadyCatalog(catalog).map((movie) => [movie.id, movie]));
  const resolved: Movie[] = [];
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    const movie = byId.get(id);
    if (!movie) continue;
    seen.add(id);
    resolved.push(movie);
    if (resolved.length >= COMPARE_CONFIG.maxFavorites) break;
  }
  return resolved;
}

/** Builds the taste profile a side's favorite picks imply. */
export function buildCompareProfile(catalog: Movie[], ids: string[]): TasteProfile | null {
  const picks = resolveCompareFavorites(catalog, ids);
  if (picks.length === 0) return null;
  const average = (axis: keyof TasteAxes) =>
    Number(
      (picks.reduce((sum, movie) => sum + movie.axes[axis], 0) / picks.length).toFixed(2),
    );
  return {
    favoriteMovieIds: picks.map((movie) => movie.id),
    excludedGenres: [],
    axes: {
      pacing: average('pacing'),
      tone: average('tone'),
      scale: average('scale'),
      style: average('style'),
    },
    maxRuntimeMin: null,
    calibratedAt: null,
  };
}

/**
 * Merges compare picks into an existing profile's favorite ids. Every newly
 * picked film is kept first; older anchors fill whatever room remains (max 6).
 */
export function mergeFavoritePicks(existingIds: string[], pickIds: string[]): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const id of [...pickIds, ...existingIds]) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    merged.push(id);
    if (merged.length >= TASTE_PROFILE_CONFIG.favoriteMovieIdsMaxLength) break;
  }
  return merged;
}

function countVector(items: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = item.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function cosineCounts(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [key, count] of a) {
    normA += count * count;
    const other = b.get(key);
    if (other) dot += count * other;
  }
  for (const count of b.values()) normB += count * count;
  if (normA === 0 || normB === 0) return 0;
  return clamp01(dot / Math.sqrt(normA * normB));
}

function collectItems(picks: Movie[], field: 'genres' | 'themes' | 'moods'): string[] {
  const items: string[] = [];
  for (const movie of picks) items.push(...movie[field]);
  return items;
}

function sharedVocabulary(
  leftPicks: Movie[],
  rightPicks: Movie[],
  field: 'genres' | 'themes',
): string[] {
  const counts = new Map<string, { display: string; left: number; right: number }>();
  const add = (picks: Movie[], side: 'left' | 'right') => {
    for (const movie of picks) {
      for (const raw of movie[field]) {
        const key = raw.toLowerCase();
        const current = counts.get(key) ?? { display: raw, left: 0, right: 0 };
        current[side] += 1;
        counts.set(key, current);
      }
    }
  };
  add(leftPicks, 'left');
  add(rightPicks, 'right');
  return Array.from(counts.values())
    .filter((item) => item.left > 0 && item.right > 0)
    .sort(
      (a, b) =>
        b.left + b.right - (a.left + a.right) || a.display.localeCompare(b.display),
    )
    .map((item) => item.display);
}

function sharedMoodKeys(leftPicks: Movie[], rightPicks: Movie[]): MoodKey[] {
  const left = new Set(leftPicks.flatMap((movie) => movie.moods));
  const right = new Set(rightPicks.flatMap((movie) => movie.moods));
  return MOODS.filter((mood) => left.has(mood.key) && right.has(mood.key)).map(
    (mood) => mood.key,
  );
}

function jaccardSimilarity(leftPicks: Movie[], rightPicks: Movie[]): number {
  const left = new Set(leftPicks.map((movie) => movie.id));
  const right = new Set(rightPicks.map((movie) => movie.id));
  let intersection = 0;
  for (const id of left) {
    if (right.has(id)) intersection += 1;
  }
  const union = left.size + right.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function headlineFor(score: number): string {
  if (score >= 90) return 'Same wavelength';
  if (score >= 75) return 'Strong film twins';
  if (score >= 55) return 'Plenty of common ground';
  return 'Different lanes, good double feature';
}

function averageAxis(left: TasteAxes, right: TasteAxes, axis: keyof TasteAxes): number {
  return (left[axis] + right[axis]) / 2;
}

function buildSummary(
  sharedGenres: string[],
  leftAxes: TasteAxes,
  rightAxes: TasteAxes,
): string {
  const pacing = averageAxis(leftAxes, rightAxes, 'pacing');
  const tone = averageAxis(leftAxes, rightAxes, 'tone');
  const scale = averageAxis(leftAxes, rightAxes, 'scale');
  const style = averageAxis(leftAxes, rightAxes, 'style');

  const pacingWord = pacing < 0.42 ? 'slow-burn' : pacing > 0.62 ? 'propulsive' : 'steady-paced';
  const scaleWord = scale < 0.42 ? 'intimate' : scale > 0.62 ? 'big-canvas' : 'mid-scale';
  const toneWord = tone > 0.62 ? 'dark' : tone < 0.38 ? 'light' : 'even-toned';
  const styleWord = style > 0.6 ? 'imaginative' : style < 0.4 ? 'grounded' : 'balanced';

  const wavelength = `${pacingWord}, ${scaleWord} films`;
  const flavor = `${toneWord}, ${styleWord} edge`;
  const lead =
    sharedGenres.length > 0
      ? `You both gravitate toward ${sharedGenres.slice(0, 2).join(' and ')}`
      : "Your shelves don't overlap on genre";
  return `${lead} — a shared taste for ${wavelength} with a ${flavor}.`;
}

function buildReasons(
  sharedFilms: Movie[],
  sharedGenres: string[],
  sharedThemes: string[],
  sharedMoods: MoodKey[],
): string[] {
  const reasons: string[] = [];

  if (sharedFilms.length > 0) {
    const titles = sharedFilms
      .map((movie) => movie.title)
      .sort((a, b) => a.localeCompare(b));
    if (titles.length === 1) {
      reasons.push(`You both picked ${titles[0]}.`);
    } else if (titles.length === 2) {
      reasons.push(`You both picked ${titles[0]} and ${titles[1]}.`);
    } else {
      reasons.push(
        `You both picked ${titles.slice(0, 2).join(', ')} and ${titles.length - 2} more.`,
      );
    }
  }

  if (sharedGenres.length > 0) {
    reasons.push(`You both gravitate toward ${sharedGenres.slice(0, 3).join(', ')}.`);
  }

  if (sharedThemes.length > 0) {
    reasons.push(`Common themes: ${sharedThemes.slice(0, 3).join(', ')}.`);
  }

  if (sharedMoods.length > 0) {
    const labels = sharedMoods
      .map((key) => MOODS.find((mood) => mood.key === key)?.shortLabel)
      .filter((label): label is string => Boolean(label));
    if (labels.length > 0) {
      reasons.push(`You both reach for ${labels.slice(0, 2).join(' and ')} moods.`);
    }
  }

  if (reasons.length === 0) {
    reasons.push('Different corners of the shelf — plenty to trade between you.');
  }

  return reasons.slice(0, 4);
}

const AXIS_SPLIT_THRESHOLD = 0.18;
const AXIS_ORDER: (keyof TasteAxes)[] = ['pacing', 'tone', 'scale', 'style'];
const AXIS_SPLIT_NOTES: Record<keyof TasteAxes, string> = {
  pacing: 'Pacing is the biggest split — one of you leans slow-burn, the other propulsive.',
  tone: 'Tone is the biggest split — one of you leans dark, the other lighter.',
  scale:
    'Scale is the biggest split — one of you prefers intimate stories, the other big-canvas spectacle.',
  style:
    'Style is the biggest split — one of you prefers grounded realism, the other something more imaginative.',
};

function biggestDifferenceNote(left: TasteAxes, right: TasteAxes): string {
  let bestAxis: keyof TasteAxes | null = null;
  let bestDiff = 0;
  for (const axis of AXIS_ORDER) {
    const diff = Math.abs(left[axis] - right[axis]);
    if (diff >= AXIS_SPLIT_THRESHOLD && diff > bestDiff) {
      bestAxis = axis;
      bestDiff = diff;
    }
  }
  return bestAxis
    ? AXIS_SPLIT_NOTES[bestAxis]
    : 'No big splits — your taste vectors sit close together.';
}

function combinedCandidateReason(
  candidate: Movie,
  leftGenres: Set<string>,
  rightGenres: Set<string>,
  leftThemes: Set<string>,
  rightThemes: Set<string>,
): string {
  const genreHits = candidate.genres.filter((genre) => {
    const key = genre.toLowerCase();
    return leftGenres.has(key) && rightGenres.has(key);
  });
  if (genreHits.length > 0) {
    return `Hits ${genreHits.slice(0, 2).join(' & ')} for both of you.`;
  }
  const themeHits = candidate.themes.filter((theme) => {
    const key = theme.toLowerCase();
    return leftThemes.has(key) && rightThemes.has(key);
  });
  if (themeHits.length > 0) {
    return `Shares ${themeHits.slice(0, 2).join(' & ')} themes you both like.`;
  }
  return 'Sits right between both of your tastes.';
}

function buildBothWouldLove(
  catalog: Movie[],
  leftPicks: Movie[],
  rightPicks: Movie[],
  leftProfile: TasteProfile,
  rightProfile: TasteProfile,
): RecommendationResult[] {
  const pickedIds = new Set([...leftPicks, ...rightPicks].map((movie) => movie.id));
  const leftGenres = new Set(leftPicks.flatMap((movie) => movie.genres.map((g) => g.toLowerCase())));
  const rightGenres = new Set(
    rightPicks.flatMap((movie) => movie.genres.map((g) => g.toLowerCase())),
  );
  const leftThemes = new Set(leftPicks.flatMap((movie) => movie.themes.map((t) => t.toLowerCase())));
  const rightThemes = new Set(
    rightPicks.flatMap((movie) => movie.themes.map((t) => t.toLowerCase())),
  );

  const seenCandidates = new Set<string>();
  const scored: { result: RecommendationResult; minSide: number }[] = [];

  for (const candidate of filterTasteReadyCatalog(catalog)) {
    if (pickedIds.has(candidate.id) || seenCandidates.has(candidate.id)) continue;
    seenCandidates.add(candidate.id);

    const leftMatch = recommendForProfile([candidate], leftProfile, {}, { limit: 1 })[0];
    const rightMatch = recommendForProfile([candidate], rightProfile, {}, { limit: 1 })[0];
    if (!leftMatch || !rightMatch) continue;

    const reason = combinedCandidateReason(
      candidate,
      leftGenres,
      rightGenres,
      leftThemes,
      rightThemes,
    );
    const combined: RecommendationResult = {
      movie: candidate,
      match: {
        total: Math.round((leftMatch.match.total + rightMatch.match.total) / 2),
        themeScore: Math.round((leftMatch.match.themeScore + rightMatch.match.themeScore) / 2),
        toneScore: Math.round((leftMatch.match.toneScore + rightMatch.match.toneScore) / 2),
        productionEraScore: Math.round(
          (leftMatch.match.productionEraScore + rightMatch.match.productionEraScore) / 2,
        ),
        pacingScore: Math.round(
          (leftMatch.match.pacingScore + rightMatch.match.pacingScore) / 2,
        ),
        reasons: [reason],
      },
    };
    scored.push({
      result: combined,
      minSide: Math.min(leftMatch.match.total, rightMatch.match.total),
    });
  }

  return scored
    .sort(
      (a, b) =>
        b.result.match.total - a.result.match.total ||
        b.minSide - a.minSide ||
        b.result.movie.score - a.result.movie.score ||
        a.result.movie.id.localeCompare(b.result.movie.id),
    )
    .slice(0, COMPARE_CONFIG.bothLoveLimit)
    .map((item) => item.result);
}

/**
 * Explains how two 3–5 film favorite sets line up. Deterministic and symmetric:
 * swapping sides keeps the score, shared ground, and both-would-love list.
 */
export function computeTasteCompare(
  catalog: Movie[],
  leftIds: string[],
  rightIds: string[],
): TasteComparison | null {
  const leftPicks = resolveCompareFavorites(catalog, leftIds);
  const rightPicks = resolveCompareFavorites(catalog, rightIds);
  if (
    leftPicks.length < COMPARE_CONFIG.minFavorites ||
    rightPicks.length < COMPARE_CONFIG.minFavorites
  ) {
    return null;
  }

  const leftProfile = buildCompareProfile(
    catalog,
    leftPicks.map((movie) => movie.id),
  );
  const rightProfile = buildCompareProfile(
    catalog,
    rightPicks.map((movie) => movie.id),
  );
  if (!leftProfile || !rightProfile) return null;

  const genreSimilarity = cosineCounts(
    countVector(collectItems(leftPicks, 'genres')),
    countVector(collectItems(rightPicks, 'genres')),
  );
  const themeSimilarity = cosineCounts(
    countVector(collectItems(leftPicks, 'themes')),
    countVector(collectItems(rightPicks, 'themes')),
  );
  const moodSimilarity = cosineCounts(
    countVector(collectItems(leftPicks, 'moods')),
    countVector(collectItems(rightPicks, 'moods')),
  );
  const stories = clamp01((genreSimilarity + themeSimilarity + moodSimilarity) / 3);

  const tone = clamp01(
    1 -
      (Math.abs(leftProfile.axes.tone - rightProfile.axes.tone) * 0.6 +
        Math.abs(leftProfile.axes.style - rightProfile.axes.style) * 0.4),
  );
  const pacing = clamp01(
    1 -
      (Math.abs(leftProfile.axes.pacing - rightProfile.axes.pacing) * 0.65 +
        Math.abs(leftProfile.axes.scale - rightProfile.axes.scale) * 0.35),
  );
  const sharedFavorites = clamp01(jaccardSimilarity(leftPicks, rightPicks));

  const score = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        (stories * 0.38 + tone * 0.25 + pacing * 0.22 + sharedFavorites * 0.15) * 100,
      ),
    ),
  );

  const sharedFilms = leftPicks.filter((movie) =>
    rightPicks.some((rightMovie) => rightMovie.id === movie.id),
  );
  const sharedGenres = sharedVocabulary(leftPicks, rightPicks, 'genres');
  const sharedThemes = sharedVocabulary(leftPicks, rightPicks, 'themes');
  const sharedMoods = sharedMoodKeys(leftPicks, rightPicks);

  return {
    score,
    headline: headlineFor(score),
    summary: buildSummary(sharedGenres, leftProfile.axes, rightProfile.axes),
    breakdown: {
      stories: Math.round(stories * 100),
      tone: Math.round(tone * 100),
      pacing: Math.round(pacing * 100),
      sharedFavorites: Math.round(sharedFavorites * 100),
    },
    sharedFilms,
    sharedGenres,
    sharedThemes,
    sharedMoods,
    reasons: buildReasons(sharedFilms, sharedGenres, sharedThemes, sharedMoods),
    differenceNote: biggestDifferenceNote(leftProfile.axes, rightProfile.axes),
    leftProfile,
    rightProfile,
    bothWouldLove: buildBothWouldLove(
      catalog,
      leftPicks,
      rightPicks,
      leftProfile,
      rightProfile,
    ),
  };
}
