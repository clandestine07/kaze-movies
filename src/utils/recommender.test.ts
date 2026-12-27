import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG, SEEDED_LIBRARY } from '../data/catalog';
import { DEFAULT_TASTE_PROFILE } from '../data/collections';
import {
  blendTwoTitles,
  computeLibraryInsights,
  computePairMatch,
  deriveTasteProfileFromLibrary,
  filterTasteReadyCatalog,
  pickSurpriseRecommendation,
  recommendForProfile,
} from './recommender';

test('computePairMatch scores similar sci-fi thrillers higher than light dramas', () => {
  const inception = CATALOG.find((a) => a.id === 'inception')!;
  const dune = CATALOG.find((a) => a.id === 'dune-part-two')!;
  const pastLives = CATALOG.find((a) => a.id === 'past-lives')!;

  const simMatch = computePairMatch(inception, dune);
  const diffMatch = computePairMatch(inception, pastLives);

  assert.ok(simMatch.total > diffMatch.total, 'Expected sci-fi pair to outscore quiet drama');
  assert.ok(simMatch.reasons.length >= 1, 'Expected human-readable match reasons');
  assert.ok(simMatch.total >= 0 && simMatch.total <= 100);
});

test('blendTwoTitles excludes seed titles and respects excluded genres and runtime caps', () => {
  const interstellar = CATALOG.find((a) => a.id === 'interstellar')!;
  const dune = CATALOG.find((a) => a.id === 'dune-part-two')!;

  const results = blendTwoTitles(CATALOG, interstellar, dune, 50, {
    excludedGenres: ['Horror', 'Comedy'],
    maxRuntimeMin: 150,
    limit: 6,
  });

  assert.ok(results.length > 0 && results.length <= 6);
  for (const r of results) {
    assert.notEqual(r.movie.id, 'interstellar');
    assert.notEqual(r.movie.id, 'dune-part-two');
    assert.ok(r.movie.runtimeMin <= 150);
    assert.ok(!r.movie.genres.includes('Horror'));
    assert.ok(!r.movie.genres.includes('Comedy'));
  }
});

test('recommendForProfile filters by mood and excludes library titles when requested', () => {
  const results = recommendForProfile(CATALOG, DEFAULT_TASTE_PROFILE, SEEDED_LIBRARY, {
    excludeLibrary: true,
    mood: 'thriller',
    limit: 5,
  });

  assert.ok(results.length > 0);
  for (const r of results) {
    assert.equal(SEEDED_LIBRARY[r.movie.id], undefined);
    assert.ok(r.movie.moods.includes('thriller'));
  }
});

test('pickSurpriseRecommendation is deterministic with seed and respects constraints', () => {
  const pick1 = pickSurpriseRecommendation(CATALOG, SEEDED_LIBRARY, {
    mood: 'melancholic',
    maxRuntimeMin: 150,
    excludeWatched: true,
    seed: 42,
  });
  const pick2 = pickSurpriseRecommendation(CATALOG, SEEDED_LIBRARY, {
    mood: 'melancholic',
    maxRuntimeMin: 150,
    excludeWatched: true,
    seed: 42,
  });

  assert.ok(pick1 !== null);
  assert.equal(pick1?.id, pick2?.id);
  assert.equal(SEEDED_LIBRARY[pick1!.id], undefined);
  assert.ok(pick1!.runtimeMin <= 150);
});

test('deriveTasteProfileFromLibrary lets manual calibration win over library averages', () => {
  const manualAxes = { pacing: 0.1, tone: 0.2, scale: 0.3, style: 0.4 };
  const manualProfile = {
    ...DEFAULT_TASTE_PROFILE,
    axes: manualAxes,
    calibratedAt: '2026-01-01T00:00:00.000Z',
  };
  const kept = deriveTasteProfileFromLibrary(CATALOG, SEEDED_LIBRARY, manualProfile);
  assert.deepEqual(kept.axes, manualAxes);

  const autoProfile = { ...DEFAULT_TASTE_PROFILE, axes: manualAxes, calibratedAt: null };
  const derived = deriveTasteProfileFromLibrary(CATALOG, SEEDED_LIBRARY, autoProfile);
  assert.notDeepEqual(derived.axes, manualAxes);
  for (const value of Object.values(derived.axes)) {
    assert.ok(value >= 0 && value <= 1);
  }
});

test('filterTasteReadyCatalog removes live-only placeholder entries from scoring', () => {
  const liveOnly = {
    ...CATALOG[0],
    id: 'tmdb-999999',
    isLiveResult: true,
    moods: [],
  };
  const ready = filterTasteReadyCatalog([...CATALOG, liveOnly]);
  assert.equal(ready.length, CATALOG.length);
  assert.equal(ready.some((a) => a.id === 'tmdb-999999'), false);
});

test('computeLibraryInsights computes accurate hour, watchlist and completion metrics', () => {
  const insights = computeLibraryInsights(CATALOG, SEEDED_LIBRARY);
  assert.equal(insights.totalTracked, Object.keys(SEEDED_LIBRARY).length);
  assert.equal(insights.watchedCount, 3);
  assert.equal(insights.watchingCount, 1);
  assert.equal(insights.watchlistCount, 1);
  assert.ok(insights.totalHours > 0);
  assert.equal(insights.completionRate, 75);
  assert.equal(insights.ratingHistogram.length, 10);
});
