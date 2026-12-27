# Kaze — Architecture Decision Record

This document records the main engineering decisions made while building Kaze, especially **Phase 1: the PostgreSQL persistence foundation**. Each entry explains the context, the chosen option, the alternatives rejected, and why the choice fits Kaze.

---

## 0. Product and system context

Kaze is an anime discovery and taste-intelligence web app:

- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS SPA.
- **Backend:** Express + TypeScript running from `server.ts`.
- **Catalog:** curated editorial data in `src/data/catalog.ts`, with live AniList/Jikan search as an optional upstream.
- **User data:** account identity, library entries, progress, ratings, notes, custom lists, taste calibration, and reviews.
- **Access model:** sign-in-first; all user data APIs are private by default.

Load characteristics driving the design:

- Read-heavy, low-write workload.
- Small per-user workspace (bounded to 200 library entries, 25 lists, and one taste profile).
- Strong consistency matters for accounts, sessions, reviews, and “my library”.
- External live-search APIs are slower and less reliable than the core app, so they must be isolated and allowed to degrade.

---

## 1. Use PostgreSQL as the system of record, not MongoDB

**Decision:** Store users, sessions, workspaces, and reviews in PostgreSQL.

**Alternatives considered:**
- In-memory `Map` arrays (the earlier prototype).
- MongoDB collections.
- SQLite.

**Why PostgreSQL is the best fit here:**

1. **Core data is relational.** Reviews belong to users, sessions belong to users, and workspaces belong to users. Foreign keys and unique constraints express these rules directly, so invalid or leaked records cannot be created easily.
2. **We still get document flexibility where it helps.** The workspace is a single user-owned aggregate, so `library`, `custom_lists`, and `taste_profile` are stored as JSONB. This avoids join-heavy reads without giving up ACID transactions.
3. **Atomic multi-step operations are straightforward.** Registration inserts the user, creates the empty workspace, and creates the first session in one transaction.
4. **Integrity is enforced by the database, not only by application code.** For example, `UNIQUE (lower(email))` makes duplicate accounts impossible even under concurrent registration requests.
5. **Managed operations are simple.** Neon, Supabase, Railway, RDS, and local Docker all provide reliable PostgreSQL hosting, backups, and point-in-time recovery.

**Why not MongoDB:** The data model is naturally relational, and Kaze needs constraints, joins in auth lookup, and strong multi-row transactions more than schema-free documents. MongoDB could work, but it would add relational integrity work that PostgreSQL gives us directly.

**Why not SQLite:** SQLite is excellent for a single-process local tool, but it is weaker for multiple API instances, concurrent writes from multiple devices, and managed production hosting.

**Why not keep in-memory storage:** Restarting the server deleted every account, session, workspace, and review. That is not acceptable for a real product.

---

## 2. Use raw `pg` + SQL migrations, not an ORM

**Decision:** Use `pg` with parameterized SQL, explicit SQL migration files, and small database helper modules.

**Alternatives considered:**
- Prisma.
- Drizzle ORM.
- An in-house query-builder abstraction.

**Why raw `pg` is better for this project right now:**

- The schema is small: four application tables plus `schema_migrations`.
- Every important query is easy to read and audit.
- There is no generated client or migration-engine lock-in.
- Parameterized SQL prevents SQL injection without hiding what queries actually run.
- The query surface is intentionally tiny: auth lookup, session issue/delete/verify, workspace read/write, review insert/list.

**Why not Prisma:** Prisma adds a schema language, code generation, and a runtime/adapter layer that is valuable for large teams but unnecessary overhead for four tables and a handful of queries.

**Why not Drizzle:** Drizzle is a good typed query builder and a valid future option, but raw `pg` keeps the data layer transparent and dependency-light for Phase 1. Drizzle can be introduced later without changing the schema.

**Trade-off accepted:** More SQL is written by hand. To control that, all queries are centralized in `server.ts`, `server/db.ts`, `server/migrate.ts`, and `server/seed.ts`.

---

## 3. Keep a modular monolith, not microservices

**Decision:** Keep the SPA, API, auth, library, reviews, and live search in one deployable Express application, structured into clear modules.

**Alternatives considered:**
- Separate auth, library, review, and search services.
- Event-driven architecture with a message bus.
- Serverless functions per endpoint.

**Why a modular monolith is best for Kaze now:**

- The product has one small team-sized domain and one database.
- A single process avoids network calls between services for operations that should be one transaction, such as registration.
- Local development and deployment stay simple.
- We can still split modules later if a specific scaling bottleneck appears.

**Why not microservices:** They would introduce distributed transactions, service discovery, multiple deployment pipelines, and more failure modes before Kaze has the load to justify them.

---

## 4. Store each user's workspace as JSONB, not as many normalized tables

**Decision:** One row in `user_workspaces` per account, with `library`, `custom_lists`, and `taste_profile` stored as JSONB.

**Alternatives considered:**
- Fully normalized tables (`library_entries`, `custom_lists`, `custom_list_items`, `taste_profiles`).
- One giant JSON blob per user for everything, including reviews.

**Why JSONB is the best fit for the workspace:**

- A workspace is always read and written as one complete aggregate by the app.
- `GET /api/library` is one primary-key lookup.
- `PUT /api/library` is one atomic row update.
- The workspace is bounded and validated server-side, so JSONB cannot grow without limit.
- Schema changes to the taste profile do not require a migration for every new preference field.
- The workspace is isolated from reviews, which remain normalized because reviews are queried, listed, and related to accounts independently.

**Why not fully normalized:** Every workspace load would need multiple joins and every save would need multiple upserts/deletes. That adds code and transaction complexity without giving Kaze a query pattern that needs it yet.

**Why not pure document storage for everything:** Reviews benefit from columns, constraints, foreign keys, indexes, and cursor-friendly ordering. Keeping reviews relational is safer and easier to grow.

---

## 5. Add optimistic concurrency (`version`) to workspace writes

**Decision:** `user_workspaces.version` starts at `1`. Every successful `PUT /api/library` must send the version it read from, and the database updates only when that version still matches:

```sql
UPDATE user_workspaces
SET library = $2::jsonb,
    custom_lists = $3::jsonb,
    taste_profile = $4::jsonb,
    version = version + 1,
    updated_at = now()
WHERE user_id = $1 AND version = $5
RETURNING version, updated_at;
```

If no row is updated, the API returns:

```json
{
  "error": "Workspace changed elsewhere. Reload to sync the latest version.",
  "workspace": { "...latest server workspace...": true }
}
```

with HTTP `409`.

**Alternatives considered:**
- Last-write-wins: each write overwrites the previous state.
- Pessimistic row locks held across user think-time.
- Automatic complex merge on the server.

**Why optimistic concurrency is best here:**

- Users may have two tabs, a phone, and a laptop open simultaneously.
- Last-write-wins would silently erase a library update made on another device.
- Pessimistic locks are wrong for human-paced editing: holding a database lock while someone edits notes or ratings does not scale.
- Optimistic concurrency needs no long-lived locks and detects the conflict only when two writes actually collide.
- Returning the latest workspace in the `409` response gives the client the data needed for a future merge or reload UX.

**Client behavior:** `src/App.tsx` serializes workspace sync requests through a promise chain, sends the last known version, and advances its version only from a successful response. After a `409`, it stops overwriting and asks the user to reload. The server never accepts a stale write.

**Why not merge automatically yet:** A robust merge needs a product decision for every field (e.g., notes edited on both devices, list membership conflicts). Phase 1 prevents data loss; a richer merge UI can be built later.

---

## 6. Use server-side sessions with hashed tokens, not JWTs

**Decision:** The browser receives a random 256-bit opaque session token in an `HttpOnly`, `SameSite=Lax` cookie. PostgreSQL stores only the SHA-256 hash of that token in `sessions.token_hash`.

**Alternatives considered:**
- JWT access tokens in `localStorage`.
- JWTs in cookies.
- Storing raw session tokens in the database.

**Why hashed opaque sessions are best:**

1. **Immediate revocation.** Logout deletes the session row. A JWT cannot be revoked before expiry without maintaining a denylist, which is effectively another session store.
2. **XSS resistance.** The cookie is `HttpOnly`, so page JavaScript cannot read it. Tokens in `localStorage` are exposed to any successful XSS.
3. **No replayable credentials in the database.** A leaked database snapshot contains only hashes, not live cookie values.
4. **Simple server model.** Authentication is one indexed lookup joining `sessions` and `users`, and it works from any API instance.
5. **Same-origin security.** `SameSite=Lax` plus the server's same-origin check on mutating requests reduces CSRF risk. No bearer-token fallback exists.

**Why not JWT in localStorage:** XSS becomes account takeover, logout is not truly server-side, and the application has no need for third-party token verification.

**Trade-off accepted:** Every authenticated request makes one indexed database read. At Kaze's scale this is cheap; later, a short-lived in-process cache or Redis lookup can be added if necessary, while PostgreSQL remains the source of truth.

---

## 7. Store passwords with async `scrypt`, never with reversible encryption or a browser hash

**Decision:** Passwords are hashed with Node's `crypto.scrypt` using a per-user random salt. The database stores `password_hash` and `salt`.

- Password input is length-capped at 200 characters.
- Registration enforces a 10–200 character password with uppercase and lowercase letters, a number, and a symbol; spaces, common/repetitive sequences, and passwords containing the account's display name or email are rejected.
- Verification uses `crypto.timingSafeEqual`.
- Unknown emails still perform dummy `scrypt` work so timing does not trivially reveal whether an email exists.

**Alternatives considered:**
- Plain SHA-256.
- Client-side hashing only.
- A native dependency such as bcrypt/argon2.

**Why this is best for Kaze now:**

- `scrypt` is memory-hard and built into Node, so it adds no native build dependency.
- Async hashing avoids blocking the event loop during registration or login.
- The salt is unique per account, defeating precomputed rainbow tables.
- Dummy hashing equalizes timing between unknown-email and wrong-password responses.

**Why not plain hashing:** Fast hashes are unsuitable for passwords because GPUs can test them at enormous rates.

---

## 8. Use default-deny API middleware with a tiny public allowlist

**Decision:** Only these `/api` routes are public:

- `GET /api/health` — anonymous callers receive only `{ "status": "ok" }`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/auth/me`
- `POST /api/auth/logout`

After those routes, `app.use('/api', requireAuth)` rejects every remaining `/api/*` request with `401` unless a valid session exists. Unknown API routes return `404` JSON only after authentication.

**Why default-deny is best:**

- A new endpoint is private by default; forgetting to add a guard cannot accidentally expose user data.
- Public surface area is auditable at a glance.
- Anonymous probing cannot distinguish missing, protected, or future endpoints: all return `401`.
- Full `/api/health` telemetry is available only to authenticated callers.
- JSON body parsing for protected routes happens after authentication, so unauthenticated large bodies are rejected early.

**Alternatives considered:**
- Adding `requireAuth` manually to each private route. One forgotten route becomes a data leak.
- Making `/api/health` fully public. It leaks cache, uptime, and topology details.

---

## 9. Derive review authorship from the session, never from request JSON

**Decision:** For `POST /api/reviews`, `author_id` and `author_name` are read from the authenticated session user. Client-supplied `authorName`, `authorId`, or similar fields are ignored.

**Why:** Otherwise any signed-in user could impersonate another account or an editor by editing the request body. Identity is a server-side fact, not a client claim.

**Seed reviews:** Editorial seed reviews have `author_id = NULL` because no registered account owns them. User reviews always have both `author_id` and `author_name` copied from the session at write time.

---

## 10. Sign-in-first frontend; remove guest/demo flows completely

**Decision:** The app renders a session-check screen while it asks `GET /api/auth/me`. If there is no session, it renders only `AuthGate` (login/register). The protected `Workspace` mounts only after both the account and its server workspace have been loaded.

**Alternatives considered:**
- Keep a demo/guest workspace visible without login.
- Show the app shell and then redirect to login.
- Start protected fetches optimistically while checking auth.

**Why sign-in-first is best for Kaze:**

- No app content or protected API calls occur while signed out.
- The user cannot accidentally edit a local-only guest library that is later discarded.
- Server hydration completes before the workspace mounts, so stale local/guest state cannot overwrite cloud data.
- The demo account and all demo-related routes/UI/roles were removed, leaving one clear authentication path.

**Local cache scoping:** Browser `localStorage` is scoped per signed-in account (`kaze_user_<userId>_*`). It is only a cache and offline convenience; PostgreSQL is authoritative.

---

## 11. Put account registration and first session in one transaction

**Decision:** Registration performs these steps atomically:

1. Insert `users`.
2. Insert an empty `user_workspaces` row with default taste profile and `version = 1`.
3. Insert the first session.
4. Commit.

If any step fails, all steps roll back.

**Why:** There should never be an account without a workspace, a partial session, or a workspace belonging to no account. The database transaction makes that invariant absolute, even if the process crashes mid-request.

**Duplicate email handling:** The database unique index on `lower(email)` is the source of truth. A PostgreSQL error code `23505` is translated to HTTP `409`. This avoids race conditions between “check if email exists” and “insert user”.

---

## 12. Run migrations explicitly instead of automatically inside the server process

**Decision:** Migrations live in `db/migrations/*.sql` and are applied by `npm run db:migrate`, not implicitly on every server start.

**Alternatives considered:**
- Auto-migrate when `server.ts` boots.
- ORM-generated migrations.

**Why explicit migrations are safer:**

- Multiple API instances starting at once will not race each other with schema changes.
- Deploys can run migrations as a controlled step before rolling out new code.
- The migration runner uses a PostgreSQL advisory lock so even concurrent deploy jobs serialize safely.
- Each migration file runs in its own transaction and is recorded in `schema_migrations`.
- A failed migration rolls back cleanly and stops the deploy.

**Seed data:** Editorial review seeding is also explicit and idempotent (`npm run db:seed`). It uses `ON CONFLICT (id) DO NOTHING`, so it is safe to run repeatedly.

---

## 13. Fail fast at startup if the database is unavailable

**Decision:** `startServer()` checks `SELECT 1` and prunes expired sessions before serving traffic. If PostgreSQL is unreachable or migrations have not run, the server logs a clear message and exits.

**Why:** A server that accepts requests while its database is missing would return confusing `500` errors for every login. Failing fast makes deployment and local setup mistakes obvious immediately.

**Session cleanup:** Expired sessions are pruned at startup and then hourly by a background interval. The interval is `unref()`'d so it does not keep a shutting-down process alive.

**Graceful shutdown:** On `SIGINT`/`SIGTERM`, the HTTP server stops accepting new connections, waits for in-flight requests, closes the PostgreSQL pool, and exits. A 10-second safety timer forces exit if a connection hangs.

---

## 14. Keep ephemeral concerns in memory during Phase 1, plan Redis for Phase 2

**Decision:** These remain process-local for now:

- Login failure/lockout counters.
- Rate-limit buckets.
- Live search and poster caches.

**Why not add Redis in Phase 1:**

- With a single API instance, in-process data is sufficient and avoids another service to operate.
- PostgreSQL is the only new infrastructure required to make accounts and user data durable.
- Adding Redis prematurely increases setup and failure complexity without changing correctness of accounts, sessions, workspaces, or reviews.

**When Redis becomes necessary:** As soon as Kaze runs more than one API instance, rate limits and caches must be shared. Phase 2 moves these to Redis while keeping PostgreSQL as the system of record. If Redis is down, the app must still work using PostgreSQL plus local fallback limiters.

**Trade-off documented honestly:** Lockouts and rate limits are per process today, and search caches are not shared across instances. This is acceptable for Phase 1 and explicitly listed as Phase 2 work.

---

## 15. Keep live external search as an isolated upstream, with curated fallback

**Decision:** `GET /api/anime/search` tries AniList first, falls back to Jikan, and finally falls back to the curated local catalog. Live results are cached for 5 minutes in memory (up to 80 entries). Poster hydration is batched and cached separately for 6 hours.

**Why:**

- AniList/Jikan can be slow, rate-limited, or down.
- Kaze's core library, reviews, and recommendations should remain usable even when live search fails.
- Curated titles retain their rich local taste metadata and stable IDs; live API results map back to those IDs where possible.
- SSRF safety: external URLs/images are validated and only HTTPS/http URLs are allowed.

**Phase 2:** Move caches to Redis, add concurrency caps, timeouts, jittered TTLs, and a circuit breaker around upstream calls.

---

## 16. Preserve existing validation and bounded payloads at the database boundary

**Decision:** Sanitization remains in the API layer before writing to PostgreSQL:

- Registration emails are trimmed/lowercased and validated strictly: practical RFC 5322 syntax, 64-character local part, 254-character total, valid domain labels/TLD, and rejection of placeholder/reserved domains (`example.com`, `.test`, `.invalid`, `.local`) plus a static list of common disposable inbox domains. This is syntax/domain validation, not mailbox ownership verification or MX lookup.
- The email + password policy is enforced on the server as well as in the signup form. Login deliberately uses a looser email-input check so legacy accounts can still sign in, while still requiring the matching scrypt hash.
- Library capped at 200 entries per user.
- Custom lists capped at 25, each capped at 100 anime IDs.
- Taste profile axes clamped to `0..1`.
- Favorite anime IDs capped at 6; excluded genres at 30; max episodes between 1 and 2000.
- Notes capped at 600 characters; review body validated at 10–1200 characters; rating 1–10.
- Prototype-pollution keys (`__proto__`, `constructor`, `prototype`) are skipped.
- Cross-origin mutating requests are rejected with `403`.
- JSON body size is limited to `100kb`.
- API responses use `Cache-Control: no-store`.

**Why:** Persistence should not weaken the earlier security hardening. PostgreSQL constraints back up the application checks (rating range, body length, non-negative helpful count, unique email, cascading user deletion).

---

## 17. Test with real PostgreSQL, not mocks

**Decision:** Add `scripts/integration-test.ts` and `npm run test:integration`. It:

1. Requires a dedicated `TEST_DATABASE_URL` whose database name contains `test`.
2. Refuses to run if it equals `DATABASE_URL`.
3. Resets the test database objects, applies migrations twice (idempotency check), seeds reviews twice.
4. Spawns the real production server (`server.ts --prod`) as a child process.
5. Exercises public/protected routes, strict registration email/password rejection, registration, cookie flags, hashed token storage, duplicate email, workspace sync, optimistic concurrency, review author spoofing, cross-origin blocking, session expiry, logout deletion, and passwordless demo rejection.
6. **Kills and restarts the server**, then verifies sessions, workspaces, and reviews survived.

**Why real PostgreSQL matters:** Mocks cannot catch SQL syntax errors, constraint names, JSONB behavior, transaction rollback issues, timestamptz/bigint serialization, or restart persistence.

**Verification result at the time of writing:** 19/19 unit tests and 62/62 integration assertions passed, plus production build.

---

## 18. Local development with Docker Compose, verified here with native PostgreSQL

**Decision:** Ship `docker-compose.yml` with:

- `postgres` on port `5432` for development.
- optional `postgres-test` profile on port `5433` for integration tests.

**Why Docker Compose:** It gives contributors a reproducible local database with one command and no host installation requirements.

**Note from this build environment:** Docker was not available on the build machine. Verification therefore used a native local PostgreSQL 18 instance and the same `DATABASE_URL`/`TEST_DATABASE_URL` protocol. The schema, migration runner, server, and tests are database-version agnostic within supported PostgreSQL versions (target image: PostgreSQL 16).

---

## 19. Decision summary table

| Area | Chosen approach | Main alternative rejected | Why chosen |
|---|---|---|---|
| Database | PostgreSQL | MongoDB / in-memory | Relational integrity + JSONB + ACID + managed hosting |
| Data access | `pg` + raw SQL | Prisma / Drizzle | Small schema, transparent queries, low overhead |
| Architecture | Modular monolith | Microservices | Simplicity, single transaction, low operational cost |
| Workspace storage | JSONB aggregate | Fully normalized tables | One-row read/write for bounded user aggregate |
| Concurrent sync | `version` + `409` | Last-write-wins | Prevents silent lost updates across devices |
| Authentication | Opaque cookie session | JWT in localStorage | HttpOnly, revocable, no replayable token in DB |
| Session storage | SHA-256 token hash | Raw token | DB leak cannot be replayed as a cookie |
| Passwords | Async `scrypt` + salt | Fast hash / plaintext | Memory-hard, built-in, salted, timing-safe |
| Registration validation | Strict email + password policy (server + form) | Loose regex / 8-char minimum | Rejects placeholder/disposable emails and weak/personal passwords |
| API protection | Default-deny middleware | Guard per route | New endpoints are private by default |
| Review identity | Derived from session | Trusting request body | Blocks impersonation |
| Frontend access | Sign-in-first gate | Guest/demo workspace | No signed-out content or protected API calls |
| Migrations | Explicit SQL + advisory lock | Auto-migrate on boot | Safe concurrent deploys, controlled rollback |
| Ephemeral state | In-memory (Phase 1) | Redis now | Fewer moving parts; Redis planned for multi-instance |
| External search | Isolated with fallbacks | Direct dependency | Core app stays usable when upstream fails |
| Tests | Real PostgreSQL integration | Mocked DB tests | Catches real SQL, constraints, and restart persistence |

---

## 20. What Phase 1 deliberately does not include

These are intentionally left for later phases so Phase 1 stays focused and reviewable:

- Redis-backed shared rate limiting/caching and multi-instance deployment tuning.
- Read replicas, partitioning, or sharding.
- Automatic conflict merging UI for workspace `409` responses.
- Email verification, password reset, and OAuth providers.
- Full observability stack (OpenTelemetry, metrics backend, alerting).
- Catalog editor UI or moving the curated catalog into PostgreSQL.
- Background job queue for session cleanup or analytics.

The architecture is designed so each can be added without rewriting the data model or authentication boundary.
