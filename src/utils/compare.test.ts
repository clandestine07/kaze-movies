import assert from 'node:assert/strict';
import test from 'node:test';
import { CATALOG } from '../data/catalog';
import type { Movie } from '../types/movie';
import {
  buildCompareProfile,
  computeTasteCompare,
  mergeFavoritePicks,
  resolveCompareFavorites,
  type TasteComparison,
} from './compare';

const LIVE_MOVIE: Movie = {
  ...CATALOG[0],
  id: 'live-only',
  isLiveResult: true,
};

function assertSymmetric(a: TasteComparison, b: TasteComparison): void {
  assert.equal(a.score, b.score);
  assert.equal(a.headline, b.headline);
  assert.deepEqual(a.breakdown, b.breakdown);
  assert.deepEqual(
    [...a.sharedFilms.map((movie) => movie.id)].sort(),
    [...b.sharedFilms.map((movie) => movie.id)].sort(),
  );
  assert.deepEqual(a.sharedGenres, b.sharedGenres);
  assert.deepEqual(a.sharedThemes, b.sharedThemes);
  assert.deepEqual(a.sharedMoods, b.sharedMoods);
  assert.deepEqual(a.reasons, b.reasons);
  assert.equal(a.differenceNote, b.differenceNote);
  assert.deepEqual(a.leftProfile, b.rightProfile);
  assert.deepEqual(a.rightProfile, b.leftProfile);
  assert.deepEqual(
    a.bothWouldLove.map((item) => [item.movie.id, item.match.total]),
    b.bothWouldLove.map((item) => [item.movie.id, item.match.total]),
  );
}

test('resolveCompareFavorites keeps caller order, drops invalid/live titles, and caps at five', () => {
  const catalog = [...CATALOG, LIVE_MOVIE];
  const resolved = resolveCompareFavorites(catalog, [
    'parasite',
    'missing-film',
    'parasite',
    'interstellar',
    'live-only',
    'inception',
    'whiplash',
    'soul',
  ]);
  assert.deepEqual(
    resolved.map((movie) => movie.id),
    ['parasite', 'interstellar', 'inception', 'whiplash', 'soul'],
  );
});

test('buildCompareProfile averages axes and clears unrelated profile settings', () => {
  const profile = buildCompareProfile(CATALOG, [
    'past-lives',
    'the-holdovers',
    'forrest-gump',
  ]);
  assert.deepEqual(profile, {
    favoriteMovieIds: ['past-lives', 'the-holdovers', 'forrest-gump'],
    excludedGenres: [],
    axes: { pacing: 0.38, tone: 0.57, scale: 0.36, style: 0.33 },
    maxRuntimeMin: null,
    calibratedAt: null,
  });
  assert.equal(buildCompareProfile(CATALOG, ['missing-film', 'live-only']), null);
  assert.equal(buildCompareProfile([...CATALOG, LIVE_MOVIE], ['live-only']), null);
  assert.equal(buildCompareProfile(CATALOG, []), null);
});

test('mergeFavoritePicks puts new picks first and caps the saved profile at six', () => {
  assert.deepEqual(
    mergeFavoritePicks(
      ['interstellar', 'parasite', 'inception', 'dune-part-two'],
      ['whiplash', 'parasite', 'past-lives'],
    ),
    ['whiplash', 'parasite', 'past-lives', 'interstellar', 'inception', 'dune-part-two'],
  );
  assert.deepEqual(
    mergeFavoritePicks(
      ['old-anchor-1', 'old-anchor-2'],
      ['pick-1', 'pick-2', 'pick-3', 'pick-4', 'pick-5'],
    ),
    ['pick-1', 'pick-2', 'pick-3', 'pick-4', 'pick-5', 'old-anchor-1'],
  );
  assert.deepEqual(
    mergeFavoritePicks([], ['soul', 'soul', 'coco', '1917']),
    ['soul', 'coco', '1917'],
  );
});

test('computeTasteCompare rejects sides with fewer than three valid films', () => {
  assert.equal(
    computeTasteCompare(CATALOG, ['parasite', 'inception'], ['whiplash', 'past-lives', 'soul']),
    null,
  );
  assert.equal(
    computeTasteCompare(CATALOG, ['parasite', 'inception', 'missing'], [
      'whiplash',
      'past-lives',
      'soul',
    ]),
    null,
  );
  assert.equal(
    computeTasteCompare(CATALOG, ['parasite', 'inception', 'soul'], ['whiplash', 'past-lives']),
    null,
  );
  assert.equal(
    computeTasteCompare([...CATALOG, LIVE_MOVIE], ['parasite', 'inception', 'live-only'], [
      'whiplash',
      'past-lives',
      'soul',
    ]),
    null,
  );
});

test('identical favorite sets score 100 with perfect breakdowns and a strong both-love list', () => {
  const picks = ['interstellar', 'parasite', 'inception'];
  const result = computeTasteCompare(CATALOG, picks, picks);
  assert.ok(result);
  assert.equal(result.score, 100);
  assert.deepEqual(result.breakdown, {
    stories: 100,
    tone: 100,
    pacing: 100,
    sharedFavorites: 100,
  });
  assert.equal(result.headline, 'Same wavelength');
  assert.deepEqual(result.sharedFilms.map((movie) => movie.id), picks);
  assert.deepEqual(result.sharedMoods, ['melancholic', 'thriller', 'philosophical_scifi']);
  assert.ok(result.sharedGenres.includes('Drama'));
  assert.ok(result.sharedGenres.includes('Sci-Fi'));
  assert.ok(result.reasons.length >= 1 && result.reasons.length <= 4);
  assert.ok(result.reasons[0].includes('You both picked'));
  assert.ok(result.summary.includes('Drama and Sci-Fi'));
  assert.ok(result.summary.includes('films'));
  assert.equal(
    result.differenceNote,
    'No big splits — your taste vectors sit close together.',
  );
  assert.equal(result.bothWouldLove.length, 4);
  assert.ok(result.bothWouldLove.every((item) => !picks.includes(item.movie.id)));
  assert.ok(result.bothWouldLove.every((item) => item.match.reasons.length === 1));
  for (let i = 1; i < result.bothWouldLove.length; i += 1) {
    assert.ok(
      result.bothWouldLove[i - 1].match.total >= result.bothWouldLove[i].match.total,
      'Expected both-would-love results sorted by total desc',
    );
  }
});

test('shared favorites use Jaccard overlap and vocab intersections are ordered', () => {
  const left = ['interstellar', 'parasite', 'inception'];
  const right = ['interstellar', 'past-lives', 'the-holdovers'];
  const result = computeTasteCompare(CATALOG, left, right);
  assert.ok(result);
  // 1 shared film out of 5 unique films.
  assert.equal(result.breakdown.sharedFavorites, 20);
  assert.deepEqual(result.sharedFilms.map((movie) => movie.id), ['interstellar']);
  assert.deepEqual(result.sharedGenres.slice(0, 2), ['Drama', 'Sci-Fi']);
  assert.deepEqual(result.sharedThemes, ['Sacrifice', 'Survival', 'Time']);
  assert.deepEqual(result.sharedMoods, ['melancholic', 'philosophical_scifi']);
  assert.ok(result.bothWouldLove.every((item) => !left.includes(item.movie.id)));
  assert.ok(result.bothWouldLove.every((item) => !right.includes(item.movie.id)));

  const swapped = computeTasteCompare(CATALOG, right, left);
  assert.ok(swapped);
  assertSymmetric(result, swapped);
});

test('disjoint taste sets explain the gap and flag the pacing split', () => {
  const left = ['dune-part-two', 'mad-max-fury-road', 'john-wick-4'];
  const right = ['past-lives', 'the-holdovers', 'forrest-gump'];
  const result = computeTasteCompare(CATALOG, left, right);
  assert.ok(result);
  assert.equal(result.breakdown.sharedFavorites, 0);
  assert.notEqual(result.score, 100);
  const expectedHeadline =
    result.score >= 90
      ? 'Same wavelength'
      : result.score >= 75
        ? 'Strong film twins'
        : result.score >= 55
          ? 'Plenty of common ground'
          : 'Different lanes, good double feature';
  assert.equal(result.headline, expectedHeadline);
  assert.ok(result.summary.includes("don't overlap on genre"));
  assert.ok(result.summary.includes('films'));
  assert.ok(result.summary.includes('edge'));
  assert.match(result.differenceNote, /^Pacing is the biggest split/);
  assert.deepEqual(result.sharedGenres, []);
  assert.equal(result.reasons.length, 1);
  assert.match(result.reasons[0], /Different corners of the shelf/);
  assert.ok(result.bothWouldLove.length > 0);
  for (const item of result.bothWouldLove) {
    assert.equal(item.match.reasons.length, 1);
    assert.match(
      item.match.reasons[0],
      /(for both of you\.|themes you both like\.|Sits right between both of your tastes\.)$/,
    );
  }

  const swapped = computeTasteCompare(CATALOG, right, left);
  assert.ok(swapped);
  assertSymmetric(result, swapped);
});

test('live search results never appear in both-would-love suggestions', () => {
  const catalog = [...CATALOG, LIVE_MOVIE];
  const result = computeTasteCompare(
    catalog,
    ['interstellar', 'parasite', 'inception'],
    ['interstellar', 'parasite', 'inception'],
  );
  assert.ok(result);
  assert.ok(result.bothWouldLove.every((item) => !item.movie.isLiveResult));
  assert.ok(result.bothWouldLove.every((item) => item.movie.id !== 'live-only'));
});

test('summary and mood reasons fall back gracefully when shared ground is thin', () => {
  const result = computeTasteCompare(
    CATALOG,
    ['dune-part-two', 'mad-max-fury-road', 'john-wick-4'],
    ['past-lives', 'the-holdovers', 'forrest-gump'],
  );
  assert.ok(result);
  assert.deepEqual(result.sharedThemes, []);
  assert.deepEqual(result.sharedMoods, []);
  assert.equal(result.bothWouldLove.length, 4);
});
