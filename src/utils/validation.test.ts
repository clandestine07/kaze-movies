import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessPassword,
  EMAIL_MAX_LENGTH,
  escapeCsvCell,
  isLoginEmailInput,
  isValidEmail,
  resolveWatchUrl,
  sanitizeExternalUrl,
  validateEmail,
  validateLibraryImport,
  validateReviewPayload,
} from './validation';

test('isValidEmail accepts standard emails and rejects malformed values', () => {
  assert.equal(isValidEmail('founder@kaze.app'), true);
  assert.equal(isValidEmail('bad-email'), false);
  assert.equal(isValidEmail('a@b'), false);
});

test('validateEmail normalizes valid real-world emails and caps lengths', () => {
  const valid = validateEmail('  User.Name+tag@Gmail.com  ');
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized, 'user.name+tag@gmail.com');
  assert.equal(valid.error, null);
  assert.equal(validateEmail('dev_1-2@sub.kaze.app').valid, true);
  assert.equal(validateEmail(`${'a'.repeat(65)}@gmail.com`).valid, false);
  assert.equal(validateEmail(`${'a'.repeat(64)}@gmail.com`).valid, true);
  assert.equal(
    validateEmail(`${'a'.repeat(64)}@${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(63)}.com`)
      .valid,
    false,
  );
  assert.equal(validateEmail(`${'a'.repeat(EMAIL_MAX_LENGTH - 11)}@gmail.com`).valid, false);
});

test('validateEmail rejects placeholder, reserved, disposable, and malformed addresses', () => {
  const rejected = [
    'user@example.com',
    'user@mail.example.com',
    'user@example.org',
    'user@example.edu',
    'user@foo.test',
    'user@site.invalid',
    'user@box.local',
    'user@mailinator.com',
    'user@sub.yopmail.com',
    'user@temp-mail.org',
    'user@gmail',
    'user@gmail.c',
    'user@-gmail.com',
    'user@gmail-.com',
    'user..name@gmail.com',
    '.user@gmail.com',
    'user.@gmail.com',
    'user name@gmail.com',
    'user@@gmail.com',
    'user@gmail..com',
    'user@127.0.0.1',
    'user@[127.0.0.1]',
    'üser@gmail.com',
    '',
  ];
  for (const candidate of rejected) {
    assert.equal(
      validateEmail(candidate).valid,
      false,
      `expected ${JSON.stringify(candidate)} to be rejected`,
    );
  }
});

test('isLoginEmailInput stays compatible with legacy addresses while rejecting blanks', () => {
  assert.equal(isLoginEmailInput('legacy@example.com'), true);
  assert.equal(isLoginEmailInput('preview@kaze.app'), true);
  assert.equal(isLoginEmailInput('not-an-email'), false);
  assert.equal(isLoginEmailInput('   '), false);
});

test('assessPassword enforces minimum length and scores strong passwords', () => {
  assert.equal(assessPassword('short').valid, false);
  const strong = assessPassword('KazeSecure!2026');
  assert.equal(strong.valid, true);
  assert.ok(strong.score >= 3);
});

test('assessPassword requires full complexity and explains each unmet rule', () => {
  assert.equal(assessPassword('').valid, false);
  assert.equal(assessPassword('Short1!aA').valid, false);
  assert.equal(assessPassword('alllowercase1!').valid, false);
  assert.equal(assessPassword('ALLUPPERCASE1!').valid, false);
  assert.equal(assessPassword('NoNumbersHere!').valid, false);
  assert.equal(assessPassword('NoSymbolsHere12').valid, false);
  assert.equal(assessPassword('Has Space!2026').valid, false);
  assert.equal(assessPassword('Has\tTab!2026A').valid, false);
  assert.equal(assessPassword('Password!2026').valid, false);
  assert.equal(assessPassword('P@ssw0rd!2026').valid, false);
  assert.equal(assessPassword('Abcd!!!!2026').valid, false);
  assert.equal(assessPassword('Abcd1234!!!!').valid, false);
  assert.equal(assessPassword('abc123DEF!x').valid, false);

  const valid = assessPassword('OrbitLantern!2026');
  assert.equal(valid.valid, true);
  assert.equal(valid.score, 4);
  assert.equal(valid.label, 'Very strong');
  assert.ok(valid.requirements.every((requirement) => requirement.met));
});

test('assessPassword blocks passwords containing the account name or email', () => {
  const byName = assessPassword('KenjiSecure!2026', { name: 'Kenji Sato' });
  assert.equal(byName.valid, false);
  assert.match(byName.feedback, /name or email/);

  const byLocalPart = assessPassword('Founder@Vault!2026', { email: 'founder@kaze.app' });
  assert.equal(byLocalPart.valid, false);
  assert.equal(
    byLocalPart.requirements.find((requirement) => requirement.id === 'personal')?.met,
    false,
  );

  const bySubToken = assessPassword('SatoVault!2026', { name: 'Kenji Sato' });
  assert.equal(bySubToken.valid, false);

  // Short name/email fragments are ignored, and unrelated passwords still pass.
  assert.equal(
    assessPassword('OrbitLantern!2026', { name: 'Al', email: 'ab@kaze.app' }).valid,
    true,
  );
});

test('sanitizeExternalUrl blocks javascript and data schemes', () => {
  assert.equal(sanitizeExternalUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(sanitizeExternalUrl('https://www.crunchyroll.com'), 'https://www.crunchyroll.com/');
  assert.equal(
    sanitizeExternalUrl('/src/assets/images/hero_fantasy_journey_1798289531299.jpg'),
    '/src/assets/images/hero_fantasy_journey_1798289531299.jpg',
  );
});

test('escapeCsvCell neutralizes spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('=CMD|"/c calc"!A0'), '"\'=CMD|""/c calc""!A0"');
  assert.equal(escapeCsvCell('+SUM(A1:A2)'), '"\'+SUM(A1:A2)"');
  assert.equal(escapeCsvCell('   =1+1'), '"\'   =1+1"');
  assert.equal(escapeCsvCell('Frieren'), '"Frieren"');
});

test('resolveWatchUrl turns platform homepages into title search links', () => {
  assert.equal(
    resolveWatchUrl('https://www.crunchyroll.com', 'Frieren: Beyond Journey’s End'),
    'https://www.crunchyroll.com/search?q=Frieren%3A%20Beyond%20Journey%E2%80%99s%20End',
  );
  assert.equal(
    resolveWatchUrl('https://www.netflix.com/title/123', 'Anything'),
    'https://www.netflix.com/title/123',
  );
  assert.equal(resolveWatchUrl('javascript:alert(1)', 'Anything'), null);
});

test('validateReviewPayload checks rating bounds and body length', () => {
  assert.equal(validateReviewPayload({ rating: 0, body: 'Great cinematography!' }).valid, false);
  assert.equal(validateReviewPayload({ rating: 9, body: 'Too short' }).valid, false);
  const ok = validateReviewPayload({ rating: 9.4, body: 'Gorgeous pacing and atmospheric score.' });
  assert.equal(ok.valid, true);
  if (ok.valid) assert.equal(ok.rating, 9);
});

test('validateLibraryImport strips unknown ids and guards prototype keys', () => {
  const known = new Set(['dune-part-two', 'parasite']);
  const payload = JSON.stringify({
    library: {
      __proto__: { polluted: true },
      'dune-part-two': { status: 'watched', rating: 10, favorite: true, notes: 'Loved it' },
      unknown: { status: 'watching', rating: 8 },
    },
    customLists: [
      { id: 'l1', name: 'Favorites', movieIds: ['dune-part-two', 'unknown'] },
      { id: 'l1', name: 'Duplicates', movieIds: ['dune-part-two', 'dune-part-two'] },
    ],
  });

  const res = validateLibraryImport(payload, known);
  assert.equal(res.valid, true);
  if (res.valid) {
    assert.equal(res.importedCount, 1);
    assert.deepEqual(Object.keys(res.library), ['dune-part-two']);
    assert.deepEqual(res.customLists[0].movieIds, ['dune-part-two']);
    assert.deepEqual(
      res.customLists.map((list) => list.id),
      ['l1', 'l1_2'],
    );
    assert.deepEqual(res.customLists[1].movieIds, ['dune-part-two']);
  }
});
