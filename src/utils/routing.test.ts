import assert from 'node:assert/strict';
import test from 'node:test';
import { parseRoute, routeNavView, routeToPath, safeNextPath } from './routing';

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

test('parseRoute maps compare create and invite routes', () => {
  assert.deepEqual(parseRoute('/compare', ''), {
    view: 'compare',
    ids: [],
    you: [],
    save: false,
  });
  assert.deepEqual(parseRoute('/compare/', ''), {
    view: 'compare',
    ids: [],
    you: [],
    save: false,
  });
  assert.deepEqual(parseRoute('/compare/interstellar,parasite,inception', ''), {
    view: 'compare',
    ids: ['interstellar', 'parasite', 'inception'],
    you: [],
    save: false,
  });
  assert.deepEqual(parseRoute('/compare/interstellar%2Cparasite%2Cinception', ''), {
    view: 'compare',
    ids: ['interstellar', 'parasite', 'inception'],
    you: [],
    save: false,
  });
  assert.deepEqual(parseRoute('/compare/1917,parasite,parasite,inception', ''), {
    view: 'compare',
    ids: ['1917', 'parasite', 'inception'],
    you: [],
    save: false,
  });
  assert.deepEqual(
    parseRoute(
      '/compare/one,two,three,four,five,six',
      '',
    ),
    {
      view: 'compare',
      ids: ['one', 'two', 'three', 'four', 'five'],
      you: [],
      save: false,
    },
  );
  assert.deepEqual(parseRoute('/compare/made-up-film', ''), {
    view: 'compare',
    ids: ['made-up-film'],
    you: [],
    save: false,
  });
});

test('parseRoute keeps compare handoff query picks and save flag', () => {
  assert.deepEqual(
    parseRoute(
      '/compare/interstellar,parasite,inception',
      '?you=whiplash,past-lives,the-holdovers&save=1',
    ),
    {
      view: 'compare',
      ids: ['interstellar', 'parasite', 'inception'],
      you: ['whiplash', 'past-lives', 'the-holdovers'],
      save: true,
    },
  );
  assert.deepEqual(parseRoute('/compare', '?you=dune-part-two&save=0'), {
    view: 'compare',
    ids: [],
    you: ['dune-part-two'],
    save: false,
  });
  assert.deepEqual(
    parseRoute(
      '/compare/interstellar,parasite,inception',
      '?you=whiplash,bad_id,parasite,whiplash&save=true',
    ),
    {
      view: 'compare',
      ids: ['interstellar', 'parasite', 'inception'],
      you: ['whiplash', 'parasite'],
      save: false,
    },
  );
  assert.deepEqual(parseRoute('/compare', '?you='), {
    view: 'compare',
    ids: [],
    you: [],
    save: false,
  });
});

test('parseRoute rejects malformed compare paths', () => {
  assert.deepEqual(parseRoute('/compare/interstellar/extra', ''), { view: 'discover' });
  assert.deepEqual(parseRoute('/compare/Bad_ID', ''), { view: 'discover' });
  assert.deepEqual(parseRoute('/compare/interstellar,,parasite', ''), { view: 'discover' });
  assert.deepEqual(parseRoute('/compare/interstellar,', ''), { view: 'discover' });
  assert.deepEqual(parseRoute('/compare/%2F', ''), { view: 'discover' });
  assert.deepEqual(parseRoute('/compare/%E0%A4%A', ''), { view: 'discover' });
});

test('compare routes canonicalize and round-trip through routeToPath', () => {
  assert.equal(routeToPath(parseRoute('/compare/', '')), '/compare');
  assert.equal(
    routeToPath(parseRoute('/compare/a,a,b', '')),
    '/compare/a,b',
  );
  assert.equal(
    routeToPath(
      parseRoute(
        '/compare/interstellar,parasite,inception',
        '?you=whiplash,past-lives,the-holdovers&save=1',
      ),
    ),
    '/compare/interstellar,parasite,inception?you=whiplash,past-lives,the-holdovers&save=1',
  );

  const routes = [
    { view: 'compare' as const, ids: [], you: [], save: false },
    { view: 'compare' as const, ids: ['interstellar', 'parasite', 'inception'], you: [], save: false },
    {
      view: 'compare' as const,
      ids: ['interstellar', 'parasite', 'inception'],
      you: ['whiplash', 'past-lives', 'the-holdovers'],
      save: true,
    },
    { view: 'compare' as const, ids: [], you: ['soul', 'coco', '1917'], save: false },
  ];

  for (const route of routes) {
    const path = routeToPath(route);
    const url = new URL(path, 'https://kaze.test');
    assert.deepEqual(parseRoute(url.pathname, url.search), route);
  }
});

test('compare has no primary nav tab', () => {
  assert.equal(
    routeNavView({ view: 'compare', ids: [], you: [], save: false }),
    null,
  );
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
  assert.equal(
    safeNextPath('/compare/a,b,c?you=d,e,f&save=1'),
    '/compare/a,b,c?you=d,e,f&save=1',
  );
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
