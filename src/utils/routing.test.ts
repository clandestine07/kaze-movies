import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRoute, routeToPath, safeNextPath } from './routing';

test('parseRoute maps the root to Discover', () => {
  assert.deepEqual(parseRoute('/', ''), { view: 'discover' });
  assert.deepEqual(parseRoute('', ''), { view: 'discover' });
  assert.deepEqual(parseRoute('/unknown/path', ''), { view: 'discover' });
});

test('parseRoute maps Browse and keeps the search query', () => {
  assert.deepEqual(parseRoute('/browse', ''), { view: 'browse', q: '' });
  assert.deepEqual(parseRoute('/browse/', '?q=parasite'), { view: 'browse', q: 'parasite' });
  assert.deepEqual(parseRoute('/browse', '?q=Dune%3A%20Part%20Two%20%26%20more'), {
    view: 'browse',
    q: 'Dune: Part Two & more',
  });
});

test('parseRoute maps the public and account pages', () => {
  assert.deepEqual(parseRoute('/for-you', ''), { view: 'forYou' });
  assert.deepEqual(parseRoute('/library', ''), { view: 'library' });
  assert.deepEqual(parseRoute('/taste-dna', ''), { view: 'tasteDna' });
});

test('parseRoute maps film deep links', () => {
  assert.deepEqual(parseRoute('/film/dune-part-two', ''), {
    view: 'film',
    filmId: 'dune-part-two',
  });
  assert.deepEqual(parseRoute('/film/dune-part-two/', ''), {
    view: 'film',
    filmId: 'dune-part-two',
  });
  assert.deepEqual(parseRoute('/film/tmdb-123', ''), { view: 'film', filmId: 'tmdb-123' });
  assert.deepEqual(parseRoute('/film/', ''), { view: 'discover' });
});

test('parseRoute maps sign in with a sanitized next path', () => {
  assert.deepEqual(parseRoute('/signin', ''), { view: 'signin', next: null });
  assert.deepEqual(parseRoute('/signin', '?next=%2Flibrary'), {
    view: 'signin',
    next: '/library',
  });
  assert.deepEqual(parseRoute('/signin', '?next=https%3A%2F%2Fevil.example'), {
    view: 'signin',
    next: null,
  });
  assert.deepEqual(parseRoute('/signin', '?next=%2F%2Fevil.example'), {
    view: 'signin',
    next: null,
  });
});

test('parseRoute accepts legacy paths for old bookmarks', () => {
  assert.deepEqual(parseRoute('/matcher', ''), { view: 'forYou' });
  assert.deepEqual(parseRoute('/insights', ''), { view: 'tasteDna' });
});

test('legacy and unknown paths resolve to canonical URLs', () => {
  assert.equal(routeToPath(parseRoute('/matcher', '')), '/for-you');
  assert.equal(routeToPath(parseRoute('/insights', '')), '/taste-dna');
  assert.equal(routeToPath(parseRoute('/unknown/path', '')), '/');
  assert.equal(routeToPath(parseRoute('/browse/', '?q=dune')), '/browse?q=dune');
  assert.equal(routeToPath(parseRoute('/browse', '?q=')), '/browse');
});

test('safeNextPath only allows internal paths', () => {
  assert.equal(safeNextPath('/library'), '/library');
  assert.equal(safeNextPath('/browse?q=dune'), '/browse?q=dune');
  assert.equal(safeNextPath('/film/parasite'), '/film/parasite');
  assert.equal(safeNextPath('https://evil.example/phish'), null);
  assert.equal(safeNextPath('//evil.example'), null);
  assert.equal(safeNextPath('/\\evil.example'), null);
  assert.equal(safeNextPath('javascript:alert(1)'), null);
  assert.equal(safeNextPath(''), null);
  assert.equal(safeNextPath(null), null);
  assert.equal(safeNextPath(undefined), null);
  assert.equal(safeNextPath('/signin?next=/library'), null);
});

test('routeToPath builds canonical URLs that parse back identically', () => {
  const routes = [
    { view: 'discover' as const },
    { view: 'browse' as const, q: '' },
    { view: 'browse' as const, q: 'Dune: Part Two & more' },
    { view: 'forYou' as const },
    { view: 'library' as const },
    { view: 'tasteDna' as const },
    { view: 'signin' as const, next: null },
    { view: 'signin' as const, next: '/library' },
    { view: 'film' as const, filmId: 'dune-part-two' },
  ];

  for (const route of routes) {
    const path = routeToPath(route);
    const url = new URL(path, 'https://kaze.test');
    assert.deepEqual(parseRoute(url.pathname, url.search), route);
  }
  assert.equal(routeToPath({ view: 'discover' }), '/');
  assert.equal(routeToPath({ view: 'browse', q: 'dune' }), '/browse?q=dune');
  assert.equal(routeToPath({ view: 'forYou' }), '/for-you');
  assert.equal(routeToPath({ view: 'library' }), '/library');
  assert.equal(routeToPath({ view: 'tasteDna' }), '/taste-dna');
  assert.equal(routeToPath({ view: 'signin', next: '/library' }), '/signin?next=%2Flibrary');
  assert.equal(routeToPath({ view: 'film', filmId: 'dune-part-two' }), '/film/dune-part-two');
});
