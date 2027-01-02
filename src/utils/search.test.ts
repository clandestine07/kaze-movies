import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG } from '../data/catalog';
import type { Movie } from '../types/movie';
import { matchesCatalogQuery } from './search';

function catalogMovie(id: string): Movie {
  const found = CATALOG.find((movie) => movie.id === id);
  assert.ok(found, `missing catalog fixture: ${id}`);
  return found;
}

test('matchesCatalogQuery matches title, director, studio, genre, and theme', () => {
  const holdovers = catalogMovie('the-holdovers');
  assert.equal(matchesCatalogQuery(holdovers, 'holdovers'), true);
  assert.equal(matchesCatalogQuery(holdovers, 'alexander payne'), true);
  assert.equal(matchesCatalogQuery(holdovers, 'miramar'), true);
  assert.equal(matchesCatalogQuery(holdovers, 'comedy'), true);
  assert.equal(matchesCatalogQuery(holdovers, 'found family'), true);
  assert.equal(matchesCatalogQuery(holdovers, 'zombie'), false);
});

test('matchesCatalogQuery matches mood labels so mood searches return films', () => {
  const holdovers = catalogMovie('the-holdovers');
  assert.equal(matchesCatalogQuery(holdovers, 'cozy'), true);
  assert.equal(matchesCatalogQuery(holdovers, 'warm'), true);

  const johnWick = catalogMovie('john-wick-4');
  assert.equal(matchesCatalogQuery(johnWick, 'kinetic'), true);
  assert.equal(matchesCatalogQuery(johnWick, 'cozy'), false);

  const coco = catalogMovie('coco');
  assert.equal(matchesCatalogQuery(coco, 'wondrous'), true);
  assert.equal(matchesCatalogQuery(coco, 'cozy fantasy'), true);
});

test('matchesCatalogQuery returns true for an empty or whitespace query', () => {
  const holdovers = catalogMovie('the-holdovers');
  assert.equal(matchesCatalogQuery(holdovers, ''), true);
  assert.equal(matchesCatalogQuery(holdovers, '   '), true);
});
