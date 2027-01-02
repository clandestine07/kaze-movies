import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLiveSearchPlan } from './liveSearch';

test('mood words become TMDB discover plans instead of literal title keywords', () => {
  assert.deepEqual(resolveLiveSearchPlan('cozy', []), {
    kind: 'discover',
    genreIds: [35, 10749, 10718],
    genreMode: 'any',
    postFilterGenres: [],
  });
  assert.deepEqual(resolveLiveSearchPlan('  Warm & Cozy! ', []), {
    kind: 'discover',
    genreIds: [35, 10749, 10718],
    genreMode: 'any',
    postFilterGenres: [],
  });
  assert.deepEqual(resolveLiveSearchPlan('melancholic', []), {
    kind: 'discover',
    genreIds: [18, 10749],
    genreMode: 'any',
    postFilterGenres: [],
  });
  assert.deepEqual(resolveLiveSearchPlan('wondrous worlds', []), {
    kind: 'discover',
    genreIds: [14, 16, 10718],
    genreMode: 'any',
    postFilterGenres: [],
  });
});

test('mood discover plans keep selected genres as post filters', () => {
  assert.deepEqual(resolveLiveSearchPlan('cozy', ['Comedy']), {
    kind: 'discover',
    genreIds: [35, 10749, 10718],
    genreMode: 'any',
    postFilterGenres: ['Comedy'],
  });
});

test('genre queries and selections browse TMDB discover with AND semantics', () => {
  assert.deepEqual(resolveLiveSearchPlan('Comedy', []), {
    kind: 'discover',
    genreIds: [35],
    genreMode: 'all',
    postFilterGenres: [],
  });
  assert.deepEqual(resolveLiveSearchPlan('sci fi', []), {
    kind: 'discover',
    genreIds: [878],
    genreMode: 'all',
    postFilterGenres: [],
  });
  assert.deepEqual(resolveLiveSearchPlan('', ['Sci-Fi', 'Action']), {
    kind: 'discover',
    genreIds: [878, 28],
    genreMode: 'all',
    postFilterGenres: [],
  });
  assert.deepEqual(resolveLiveSearchPlan('Comedy', ['Romance']), {
    kind: 'discover',
    genreIds: [35, 10749],
    genreMode: 'all',
    postFilterGenres: [],
  });
});

test('titled queries stay TMDB text searches with selected genres post-filtered', () => {
  assert.deepEqual(resolveLiveSearchPlan('dune', []), {
    kind: 'search',
    query: 'dune',
    postFilterGenres: [],
  });
  assert.deepEqual(resolveLiveSearchPlan('  cozy christmas  ', ['Comedy']), {
    kind: 'search',
    query: 'cozy christmas',
    postFilterGenres: ['Comedy'],
  });
});

test('unknown selected genres are reported instead of silently dropped', () => {
  assert.deepEqual(resolveLiveSearchPlan('dune', ['Not A Genre']), {
    kind: 'unknown-genre',
    genre: 'Not A Genre',
  });
});
