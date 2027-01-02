import 'dotenv/config';
import { spawn, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import { createServer, type Server } from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';
import { runMigrations } from '../server/migrate.ts';
import { seedReviews } from '../server/seed.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TSX_CLI = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');

const testUrl = process.env.TEST_DATABASE_URL?.trim();
if (!testUrl) {
  console.error(
    '[kaze-integration] TEST_DATABASE_URL is required (a dedicated disposable/test database).',
  );
  process.exit(1);
}

const parsedUrl = new URL(testUrl);
const dbName = decodeURIComponent(parsedUrl.pathname.replace(/^\//, ''));
if (!/test/i.test(dbName)) {
  console.error(
    `[kaze-integration] Refusing to wipe database "${dbName}": its name must contain "test".`,
  );
  process.exit(1);
}
if (process.env.DATABASE_URL && testUrl === process.env.DATABASE_URL.trim()) {
  console.error('[kaze-integration] TEST_DATABASE_URL must differ from DATABASE_URL.');
  process.exit(1);
}

const testPool = new Pool({
  connectionString: testUrl,
  ssl:
    process.env.TEST_DATABASE_SSL === 'true'
      ? { rejectUnauthorized: process.env.TEST_DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' }
      : undefined,
});

let activeServer: ChildProcess | null = null;
let activeBase = '';
let passed = 0;
let aiStub: Server | null = null;
let aiStubPort = 0;
let mailStub: Server | null = null;
let mailStubPort = 0;
const latestOtpByEmail = new Map<string, string>();

async function startMailStub(): Promise<void> {
  mailStubPort = await freePort();
  mailStub = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body) as { to?: string[]; text?: string; html?: string };
        const to = Array.isArray(payload.to) ? payload.to[0] : undefined;
        const match = `${payload.text ?? ''}\n${payload.html ?? ''}`.match(/\b(\d{6})\b/);
        if (to && match) latestOtpByEmail.set(to.toLowerCase(), match[1]);
      } catch {
        // Malformed stub payload: leave latestOtpByEmail unchanged.
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ id: 'stub-email-id' }));
    });
  });
  await new Promise<void>((resolve) => mailStub?.listen(mailStubPort, '127.0.0.1', resolve));
}

async function startAiStub(): Promise<void> {
  aiStubPort = await freePort();
  aiStub = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk.toString();
    });
    req.on('end', () => {
      let content = '{}';
      if (body.includes('TastePilot')) {
        content = JSON.stringify({
          headline: 'Stub plan',
          steps: [
            { movieId: 'parasite', order: 1, reason: 'Stub reason.', confidence: 88 },
            { movieId: 'not-a-real-id', order: 2, reason: 'Bogus.', confidence: 10 },
          ],
          fallback: { movieId: 'interstellar', order: 1, reason: 'Fallback pick.', confidence: 60 },
        });
      } else if (body.includes('taste personality')) {
        content = JSON.stringify({
          archetypeName: 'Stub Archivist',
          headline: 'A stub headline.',
          traits: [{ label: 'Patient', description: 'Stub trait description.' }],
          comfortPickIds: ['dune-part-two', 'bogus-id'],
        });
      } else if (body.includes('spoiler-light movie briefing')) {
        content = JSON.stringify({
          briefing: 'Stub briefing for this title.',
          whyForYou: 'Stub reason it fits you.',
          confidence: 'medium',
          cautions: ['Stub caution.'],
        });
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ choices: [{ message: { content } }] }));
    });
  });
  await new Promise<void>((resolve) => aiStub?.listen(aiStubPort, '127.0.0.1', resolve));
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(`FAIL: ${message}`);
  passed += 1;
  console.log(`ok ${passed} - ${message}`);
}

function cookiePair(setCookie: string | null): string {
  if (!setCookie) return '';
  return setCookie.split(';')[0];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function startServer(): Promise<{ child: ChildProcess; base: string }> {
  const port = await freePort();
  const base = `http://127.0.0.1:${port}`;
  let output = '';
  let exited = false;

  const child = spawn(process.execPath, [TSX_CLI, 'server.ts', '--prod'], {
    cwd: ROOT,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORT: String(port),
      DATABASE_URL: testUrl,
      TRUST_PROXY: '0',
      AI_PROVIDER: 'groq',
      AI_BASE_URL: `http://127.0.0.1:${aiStubPort}/v1`,
      AI_API_KEY: 'test-ai-key',
      AI_MODEL: 'stub-model',
      MAIL_OTP_REQUIRED: 'true',
      MAIL_PROVIDER: 'resend',
      MAIL_API_KEY: 'test-mail-key',
      MAIL_BASE_URL: `http://127.0.0.1:${mailStubPort}`,
      MAIL_FROM: 'Kaze <onboarding@resend.dev>',
      EMAIL_OTP_SECRET: 'integration-test-otp-secret-with-padding',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  activeServer = child;
  activeBase = base;

  child.stdout?.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });
  child.stderr?.on('data', (chunk: Buffer) => {
    output += chunk.toString();
  });
  child.once('exit', () => {
    exited = true;
  });

  for (let i = 0; i < 80; i += 1) {
    if (exited) throw new Error(`Server exited before becoming ready:\n${output}`);
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return { child, base };
    } catch {
      // Server not listening yet.
    }
    await sleep(250);
  }
  child.kill();
  throw new Error(`Server did not become ready:\n${output}`);
}

async function stopServer(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null) return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      child.kill();
      resolve();
    }, 4000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill();
  });
  if (activeServer === child) activeServer = null;
}

async function request(
  method: string,
  route: string,
  options: {
    cookie?: string;
    body?: unknown;
    rawBody?: string;
    origin?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<{
  status: number;
  json: Record<string, any> | null;
  setCookie: string | null;
}> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.cookie) headers.Cookie = options.cookie;
  if (options.origin) headers.Origin = options.origin;

  let payload: string | undefined;
  if (options.rawBody !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = options.rawBody;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(options.body);
  }

  const res = await fetch(activeBase + route, { method, headers, body: payload });
  const text = await res.text();
  let json: Record<string, any> | null = null;
  try {
    json = text ? (JSON.parse(text) as Record<string, any>) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json, setCookie: res.headers.get('set-cookie') };
}

async function main(): Promise<void> {
  await testPool.query('DROP TABLE IF EXISTS reviews, sessions, user_workspaces, users, email_otps, schema_migrations CASCADE');

  const firstRun = await runMigrations(testPool);
  assert(
    firstRun.applied.includes('001_initial.sql'),
    'migration 001_initial.sql applies on a clean database',
  );
  const secondRun = await runMigrations(testPool);
  assert(secondRun.applied.length === 0, 'migrations are idempotent on re-run');

  const seeded = await seedReviews(testPool);
  assert(seeded === 5, 'seed inserts all 5 editorial reviews');
  assert((await seedReviews(testPool)) === 0, 'seed is idempotent');

  await startAiStub();
  await startMailStub();
  const started = await startServer();
  let server = started.child;

  // 1) Public surface + default-deny
  let r = await request('GET', '/api/health');
  assert(
    r.status === 200 && JSON.stringify(r.json) === '{"status":"ok"}',
    'anonymous /api/health returns only {status:"ok"}',
  );

  const protectedChecks: Array<[string, string, Record<string, unknown>?]> = [
    ['GET', '/api/library'],
    ['PUT', '/api/library', { body: { library: {}, version: 1 } }],
    ['GET', '/api/reviews?movieId=dune-part-two'],
    ['POST', '/api/reviews', { body: { movieId: 'dune-part-two', rating: 9, body: 'x'.repeat(20) } }],
    ['POST', '/api/movies/posters', { body: { tmdbIds: [1] } }],
    ['GET', '/api/movies/search?q=dune'],
    ['GET', '/api/auth/demo'],
    ['POST', '/api/auth/demo', { body: {} }],
    ['GET', '/api/does-not-exist'],
  ];
  for (const [method, route, opts] of protectedChecks) {
    r = await request(method, route, opts);
    assert(
      r.status === 401 && r.json?.error === 'Sign in required.',
      `${method} ${route} is default-deny (401) when anonymous`,
    );
  }

  const bearerOnly = await fetch(`${activeBase}/api/library`, {
    headers: { Authorization: `Bearer ${'a'.repeat(64)}` },
  });
  assert(bearerOnly.status === 401, 'Authorization Bearer cannot bypass cookie sessions');

  // 2) Malformed JSON stays JSON
  r = await request('POST', '/api/auth/login', { rawBody: '{bad json' });
  assert(r.status === 400 && r.json?.error === 'Malformed request body.', 'malformed JSON -> 400 JSON');

  // 2a) Email OTP is enabled for this server instance and stays login-gated
  r = await request('GET', '/api/auth/otp-status');
  assert(
    r.status === 200 && r.json?.enabled === true,
    'public otp-status reports email verification enabled',
  );
  r = await request('POST', '/api/auth/register/request-otp', {
    body: { email: 'someone@kaze.app' },
  });
  assert(r.status === 200, 'anonymous OTP request works pre-registration (no session exists yet)');

  // 2b) Strict registration validation (email + password) is enforced server-side
  const registerAttempts: Array<{
    label: string;
    body: { name: string; email: string; password: string };
    expectedError: RegExp;
  }> = [
    {
      label: 'placeholder email domain -> 400',
      body: { name: 'Validation Tester', email: 'user@example.com', password: 'OrbitLantern!2026' },
      expectedError: /Placeholder domains/i,
    },
    {
      label: 'disposable email domain -> 400',
      body: { name: 'Validation Tester', email: 'user@mailinator.com', password: 'OrbitLantern!2026' },
      expectedError: /Disposable email/i,
    },
    {
      label: 'malformed email -> 400',
      body: { name: 'Validation Tester', email: 'not-an-email', password: 'OrbitLantern!2026' },
      expectedError: /valid email/i,
    },
    {
      label: 'too-short password -> 400',
      body: { name: 'Validation Tester', email: 'validation@kaze.app', password: 'Short1!aA' },
      expectedError: /at least 10 characters/i,
    },
    {
      label: 'password without a symbol -> 400',
      body: { name: 'Validation Tester', email: 'validation@kaze.app', password: 'NoSymbolsHere12' },
      expectedError: /symbol/i,
    },
    {
      label: 'password containing the account name -> 400',
      body: { name: 'Validation Tester', email: 'validation@kaze.app', password: 'Validation!2026x' },
      expectedError: /name or email/i,
    },
  ];
  for (const attempt of registerAttempts) {
    r = await request('POST', '/api/auth/register', { body: attempt.body });
    assert(
      r.status === 400 && attempt.expectedError.test(String(r.json?.error ?? '')),
      `registration rejects ${attempt.label}`,
    );
  }
  const usersAfterRejected = await testPool.query('SELECT count(*)::int AS count FROM users');
  assert(
    usersAfterRejected.rows[0]?.count === 0,
    'rejected registrations create no user rows',
  );

  // 2c) Wrong OTP code is rejected (and counts as an attempt)
  r = await request('POST', '/api/auth/register/request-otp', {
    body: { email: 'wrongcode@kaze.app' },
  });
  assert(r.status === 200 && r.json?.ok === true, 'OTP request for a fresh email succeeds');
  r = await request('POST', '/api/auth/register', {
    body: {
      name: 'Wrong Code',
      email: 'wrongcode@kaze.app',
      password: 'OrbitLantern!2026',
      otpCode: '000000',
    },
  });
  assert(
    r.status === 400 && /Incorrect verification code/i.test(String(r.json?.error ?? '')),
    'registration with a wrong OTP code -> 400',
  );

  // 3) Register -> request OTP, then atomic account + workspace + hashed session
  const email = 'preview@kaze.app';
  const password = 'KazeSecure!2026';
  r = await request('POST', '/api/auth/register/request-otp', { body: { email } });
  assert(r.status === 200 && r.json?.ok === true, 'OTP request for the main test account succeeds');
  const otpCode = latestOtpByEmail.get(email);
  assert(Boolean(otpCode), 'stub mail provider captured the emailed OTP code');
  r = await request('POST', '/api/auth/register', {
    body: { name: 'Persistence Tester', email, password, otpCode },
  });
  assert(r.status === 201 && r.json?.user?.email === email, 'registration creates account');
  assert(!('role' in (r.json?.user ?? {})), 'account payload contains no removed role field');
  assert(!('token' in (r.json ?? {})), 'session token is never exposed in JSON body');
  const setCookie = r.setCookie ?? '';
  assert(
    /HttpOnly/i.test(setCookie) && /SameSite=Lax/i.test(setCookie) && /Max-Age=86400/i.test(setCookie) && /Secure/i.test(setCookie),
    'session cookie is HttpOnly + SameSite=Lax + Secure (prod) + 24h',
  );
  const cookie = cookiePair(setCookie);
  const rawToken = decodeURIComponent(cookie.slice('kaze_session='.length));
  const user = r.json?.user as { id: string };

  const storedUser = await testPool.query(
    'SELECT password_hash, salt FROM users WHERE id = $1',
    [user.id],
  );
  assert(
    storedUser.rows[0]?.password_hash?.length === 128 &&
      storedUser.rows[0]?.password_hash !== password &&
      storedUser.rows[0]?.salt?.length === 32,
    'password is stored only as salted scrypt hash',
  );
  const storedOtp = await testPool.query(
    'SELECT consumed_at, code_hmac FROM email_otps WHERE lower(email) = $1 ORDER BY created_at DESC LIMIT 1',
    [email],
  );
  assert(
    storedOtp.rowCount === 1 &&
      storedOtp.rows[0]?.consumed_at !== null &&
      storedOtp.rows[0]?.code_hmac !== otpCode,
    'OTP row is consumed on registration and stores only an HMAC, not the code',
  );
  const storedSession = await testPool.query(
    'SELECT token_hash, user_id, expires_at FROM sessions WHERE token_hash = $1',
    [crypto.createHash('sha256').update(rawToken).digest('hex')],
  );
  assert(
    storedSession.rowCount === 1 && storedSession.rows[0].user_id === user.id,
    'sessions table stores SHA-256(token), not the raw cookie token',
  );
  const rawTokenRows = await testPool.query('SELECT 1 FROM sessions WHERE token_hash = $1', [
    rawToken,
  ]);
  assert(rawTokenRows.rowCount === 0, 'raw session token never appears in the database');

  // 4) OTP request never reveals registration state (no enumeration oracle):
  //    an already-registered email gets the same generic 200 and no code/mail.
  r = await request('POST', '/api/auth/register/request-otp', {
    body: { email: email.toUpperCase() },
  });
  assert(
    r.status === 200 && r.json?.ok === true,
    'OTP request for registered email -> generic 200 (no enumeration)',
  );
  const liveOtps = await testPool.query(
    'SELECT count(*)::int AS count FROM email_otps WHERE lower(email) = $1 AND consumed_at IS NULL',
    [email],
  );
  assert(
    liveOtps.rows[0]?.count === 0,
    'no OTP code is issued for an already-registered email',
  );

  // 5) Authenticated baseline
  r = await request('GET', '/api/auth/me', { cookie });
  assert(r.status === 200 && r.json?.user?.id === user.id, '/api/auth/me restores session');
  r = await request('GET', '/api/health', { cookie });
  assert(
    r.status === 200 && r.json?.database === 'postgresql' && r.json?.catalogSize > 0,
    'authenticated /api/health returns full telemetry',
  );
  r = await request('GET', '/api/auth/demo', { cookie });
  assert(r.status === 404, 'removed demo route -> 404 when authenticated');
  r = await request('GET', '/api/does-not-exist', { cookie });
  assert(r.status === 404 && r.json?.error === 'API route not found.', 'unknown API -> 404 JSON when signed in');

  r = await request('GET', '/api/library', { cookie });
  assert(
    r.status === 200 &&
      Object.keys(r.json?.library ?? {}).length === 0 &&
      (r.json?.customLists ?? []).length === 0 &&
      r.json?.version === 1,
    'registration creates an empty workspace at version 1',
  );

  // 6) Workspace sync + optimistic concurrency
  const firstPayload = {
    library: {
      'dune-part-two': {
        status: 'watching',
        rating: 10,
        favorite: true,
        notes: 'Test note',
      },
    },
    customLists: [
      {
        id: 'list_test',
        name: 'Test List',
        description: '',
        movieIds: ['dune-part-two'],
      },
    ],
    tasteProfile: {
      favoriteMovieIds: ['dune-part-two', 'dune-part-two', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7'],
      excludedGenres: ['Horror'],
      axes: { pacing: 9, tone: -4, scale: 0.4, style: 0.6 },
      maxRuntimeMin: 5000,
      calibratedAt: new Date().toISOString(),
    },
  };

  r = await request('PUT', '/api/library', { cookie, body: firstPayload });
  assert(r.status === 400, 'PUT /api/library without version -> 400');

  r = await request('PUT', '/api/library', { cookie, body: { ...firstPayload, version: 1 } });
  assert(r.status === 200 && r.json?.version === 2 && Boolean(r.json?.syncedAt), 'PUT validates and bumps workspace version to 2');

  r = await request('GET', '/api/library', { cookie });
  assert(
    r.status === 200 &&
      r.json?.version === 2 &&
      r.json?.library?.['dune-part-two']?.status === 'watching' &&
      r.json?.library?.['dune-part-two']?.rating === 10 &&
      r.json?.customLists?.length === 1 &&
      r.json?.tasteProfile?.axes?.pacing === 1 &&
      r.json?.tasteProfile?.axes?.tone === 0 &&
      r.json?.tasteProfile?.favoriteMovieIds?.length === 6 &&
      r.json?.tasteProfile?.maxRuntimeMin === 400,
    'workspace read-back keeps sanitization/clamping and server version',
  );

  // 6b) AI Copilot endpoints (stub provider): validated IDs and briefing
  r = await request('POST', '/api/ai/plan', { body: { minutes: 60, mood: 'relaxed' } });
  assert(r.status === 401, 'anonymous AI plan request is default-deny (401)');

  r = await request('POST', '/api/ai/plan', {
    cookie,
    body: { minutes: 60, mood: 'relaxed', energy: 'low' },
  });
  assert(
    r.status === 200 && r.json?.headline === 'Stub plan',
    'TastePilot returns a validated plan from the stub provider',
  );
  const planSteps = (r.json?.steps ?? []) as Array<Record<string, any>>;
  assert(
    planSteps.length === 1 &&
      planSteps[0].movie?.id === 'parasite' &&
      r.json?.fallback?.movie?.id === 'interstellar',
    'TastePilot drops bogus IDs and resolves movies from the catalog',
  );

  r = await request('POST', '/api/ai/taste-dna', { cookie, body: {} });
  assert(
    r.status === 200 && r.json?.archetypeName === 'Stub Archivist',
    'Taste DNA returns the stub archetype with server-computed stats',
  );
  const comfortPicks = (r.json?.comfortPicks ?? []) as Array<Record<string, unknown>>;
  assert(
    comfortPicks.length === 1 && comfortPicks[0].id === 'dune-part-two',
    'Taste DNA comfort picks are validated against the catalog',
  );

  r = await request('POST', '/api/ai/briefing', { cookie, body: { movieId: 'dune-part-two' } });
  assert(
    r.status === 200 &&
      r.json?.movieId === 'dune-part-two' &&
      r.json?.runtimeMin === 166 &&
      String(r.json?.briefing ?? '').includes('Stub briefing'),
    'Movie Briefing returns a validated briefing for the saved title',
  );

  r = await request('POST', '/api/ai/briefing', { cookie, body: { movieId: 'parasite' } });
  assert(r.status === 404, 'Movie Briefing rejects titles not in the user library');

  const dbWorkspace = await testPool.query(
    'SELECT library, custom_lists, taste_profile, version FROM user_workspaces WHERE user_id = $1',
    [user.id],
  );
  assert(
    Number(dbWorkspace.rows[0]?.version) === 2 &&
      dbWorkspace.rows[0]?.library?.['dune-part-two']?.status === 'watching' &&
      dbWorkspace.rows[0]?.library?.['dune-part-two']?.rating === 10 &&
      dbWorkspace.rows[0]?.custom_lists?.length === 1,
    'workspace aggregate is persisted as JSONB in PostgreSQL',
  );

  r = await request('PUT', '/api/library', {
    cookie,
    body: { ...firstPayload, library: {}, version: 1 },
  });
  assert(
    r.status === 409 &&
      r.json?.workspace?.version === 2 &&
      Boolean(r.json?.workspace?.library?.['dune-part-two']),
    'stale version -> 409 with latest workspace (lost update prevented)',
  );
  r = await request('GET', '/api/library', { cookie });
  assert(
    r.json?.library?.['dune-part-two']?.status === 'watching',
    'rejected stale write does not overwrite newer workspace data',
  );

  // 7) Reviews, spoof resistance, and seeded rows
  r = await request('POST', '/api/reviews', {
    cookie,
    body: {
      movieId: 'dune-part-two',
      authorName: 'Spoofed Admin',
      authorId: 'usr_spoofed',
      rating: 9,
      body: 'A sweeping desert epic with thunderous craft and real emotional stakes.',
      containsSpoilers: false,
    },
  });
  assert(
    r.status === 201 &&
      r.json?.review?.authorName === 'Persistence Tester' &&
      !('authorId' in (r.json?.review ?? {})),
    'review author comes from session and author id is never exposed via API',
  );
  const reviewId = r.json?.review?.id as string;
  const dbReview = await testPool.query('SELECT author_id, author_name FROM reviews WHERE id = $1', [
    reviewId,
  ]);
  assert(
    dbReview.rows[0]?.author_id === user.id && dbReview.rows[0]?.author_name === 'Persistence Tester',
    'review row persists session author in PostgreSQL',
  );

  r = await request('GET', '/api/reviews?movieId=dune-part-two', { cookie });
  const duneReviews = (r.json?.reviews ?? []) as Array<Record<string, unknown>>;
  assert(
    r.status === 200 &&
      duneReviews.some((review) => review.id === reviewId) &&
      duneReviews.some((review) => review.id === 'rev-1') &&
      duneReviews.every((review) => !('authorId' in review)),
    'review listing combines persisted + seeded reviews and exposes no author ids',
  );

  // 8) Cross-origin mutation blocked
  r = await request('PUT', '/api/library', {
    cookie,
    origin: 'https://evil.example',
    body: { ...firstPayload, version: 2 },
  });
  assert(r.status === 403, 'cross-origin mutation -> 403 before touching data');
  r = await request('GET', '/api/library', { cookie });
  assert(r.json?.version === 2, 'blocked cross-origin request left workspace unchanged');

  // 9) Restart: sessions + workspace + reviews survive process death
  await stopServer(server);
  const restarted = await startServer();
  server = restarted.child;

  r = await request('GET', '/api/auth/me', { cookie });
  assert(r.status === 200 && r.json?.user?.id === user.id, 'session survives server restart');
  r = await request('GET', '/api/library', { cookie });
  assert(
    r.status === 200 &&
      r.json?.version === 2 &&
      r.json?.library?.['dune-part-two']?.status === 'watching' &&
      r.json?.library?.['dune-part-two']?.rating === 10 &&
      r.json?.customLists?.length === 1,
    'workspace survives server restart with version intact',
  );
  r = await request('GET', '/api/reviews?movieId=dune-part-two', { cookie });
  assert(
    (r.json?.reviews ?? []).some((review: { id: string }) => review.id === reviewId),
    'posted review survives server restart',
  );
  const seededCount = await testPool.query('SELECT count(*)::int AS count FROM reviews');
  assert(seededCount.rows[0]?.count === 6, 'no duplicate seed reviews after restart');

  // 10) Multi-device conflict via two live sessions
  r = await request('POST', '/api/auth/login', { body: { email, password } });
  assert(r.status === 200 && Boolean(r.setCookie), 'login from second device succeeds');
  const secondCookie = cookiePair(r.setCookie);
  assert(secondCookie !== cookie, 'each login issues a distinct session token');

  r = await request('PUT', '/api/library', {
    cookie: secondCookie,
    body: { ...firstPayload, library: {}, version: 2 },
  });
  assert(r.status === 200 && r.json?.version === 3, 'second device writes from version 2 -> version 3');

  r = await request('PUT', '/api/library', {
    cookie,
    body: { ...firstPayload, version: 2 },
  });
  assert(
    r.status === 409 && r.json?.workspace?.version === 3,
    'first device using stale version 2 -> 409 with version 3',
  );

  // 11) Lockout + wrong password
  r = await request('POST', '/api/auth/login', { body: { email, password: 'WrongPassword!99' } });
  assert(r.status === 401, 'wrong password is rejected');
  r = await request('POST', '/api/auth/login', { body: { email, password } });
  assert(r.status === 200, 'successful login still works below lockout threshold');

  // 12) Expired sessions are rejected
  const expiredRaw = crypto.randomBytes(32).toString('hex');
  await testPool.query(
    `INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() - interval '1 minute')`,
    [crypto.createHash('sha256').update(expiredRaw).digest('hex'), user.id],
  );
  r = await request('GET', '/api/library', {
    cookie: `kaze_session=${expiredRaw}`,
  });
  assert(r.status === 401, 'expired session is rejected with 401');

  // 13) Logout deletes server-side session row and invalidates cookie
  r = await request('POST', '/api/auth/logout', { cookie: secondCookie });
  assert(r.status === 200 && /Max-Age=0/i.test(r.setCookie ?? ''), 'logout clears cookie');
  r = await request('GET', '/api/library', { cookie: secondCookie });
  assert(r.status === 401, 'logged-out session token is rejected immediately');
  const remaining = await testPool.query('SELECT 1 FROM sessions WHERE token_hash = $1', [
    crypto.createHash('sha256').update(secondCookie.slice('kaze_session='.length)).digest('hex'),
  ]);
  assert(remaining.rowCount === 0, 'logout deletes the session row from PostgreSQL');

  // 14) Passwordless demo shortcut cannot log in
  r = await request('POST', '/api/auth/login', {
    body: { email: 'preview@kaze.app', password: 'not-the-demo' },
  });
  assert(r.status === 401, 'no passwordless/demo login shortcut exists');

  // 15) Delete account: password re-entry required, cascades, sessions die
  r = await request('POST', '/api/auth/delete-account', {
    cookie,
    body: { password: 'WrongPassword!99' },
  });
  assert(
    r.status === 401 && String(r.json?.error ?? '').includes('Current password is incorrect'),
    'delete-account rejects a wrong current password',
  );

  r = await request('POST', '/api/auth/delete-account', {
    cookie,
    body: { password },
  });
  assert(
    r.status === 200 && r.json?.deleted === true && /Max-Age=0/i.test(r.setCookie ?? ''),
    'delete-account with the correct password deletes and clears the cookie',
  );

  r = await request('GET', '/api/auth/me', { cookie });
  assert(r.status === 401, 'deleted account session is rejected immediately');

  r = await request('POST', '/api/auth/login', { body: { email, password } });
  assert(r.status === 401, 'deleted account can no longer sign in');

  const deletedUser = await testPool.query('SELECT 1 FROM users WHERE id = $1', [user.id]);
  const deletedWorkspace = await testPool.query(
    'SELECT 1 FROM user_workspaces WHERE user_id = $1',
    [user.id],
  );
  const orphanedReview = await testPool.query(
    'SELECT author_id FROM reviews WHERE id = $1',
    [reviewId],
  );
  assert(
    deletedUser.rowCount === 0 &&
      deletedWorkspace.rowCount === 0 &&
      orphanedReview.rowCount === 1 &&
      orphanedReview.rows[0]?.author_id === null,
    'delete cascades workspace+sessions, user review survives with author_id NULL',
  );

  console.log(`\nAll ${passed} integration checks passed.`);
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.stack ?? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    if (activeServer) await stopServer(activeServer);
    if (aiStub) {
      await new Promise<void>((resolve) => aiStub?.close(() => resolve()));
    }
    if (mailStub) {
      await new Promise<void>((resolve) => mailStub?.close(() => resolve()));
    }
    await testPool.end().catch(() => undefined);
  });
