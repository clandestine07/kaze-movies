# Kaze — Complete System Architecture & Request Flows

This document explains how the Kaze anime platform works end to end: frontend, API, authentication, PostgreSQL persistence, workspace sync, reviews, live search, and failure handling. It is written so the complete system can be explained in an interview with the help of the Mermaid diagrams.

> **Current implementation stage:** Phase 1 — durable PostgreSQL foundation with sign-in-first authentication, default-deny APIs, workspace persistence with optimistic concurrency, session hashing, review persistence, migrations, seeding, and integration tests.
>
> **Planned next stages:** Phase 2 adds Redis, shared limits/cache, and launch hardening; Phase 3 adds replicas/scale features only when metrics require them.

---

## 1. What Kaze does

Kaze is an anime discovery and taste-intelligence web application.

- **Discover:** editorial spotlight, mood atlas, curated collections, and recommendations derived from a user's taste profile and library.
- **Browse:** search and filter the curated catalog, with optional live AniList/Jikan search.
- **Matcher:** interactive taste calibration across four axes (pacing, tone, scale, style), plus mood and constraints.
- **Library:** track watch status, episode progress, ratings, favorites, notes, custom lists, import/export.
- **Insights:** reading statistics and taste insights from the tracked library.
- **Reviews:** community reviews attached to anime titles, with spoiler flags.
- **Accounts:** every user has private, cloud-persisted data. The app is usable only after sign-in/registration.

### Non-functional goals

1. **Private by default:** no app content or protected API calls while signed out.
2. **Durable:** accounts, sessions, workspaces, and reviews survive server restarts.
3. **Consistent:** no silent workspace overwrites across devices.
4. **Secure:** hashed passwords, hashed session tokens, HttpOnly cookies, same-origin checks, bounded/sanitized input, strict security headers.
5. **Resilient to upstream failure:** live search depends on external APIs, but core features do not.
6. **Simple to operate:** one modular Express service, one PostgreSQL database, no premature distributed systems.

---

## 2. Technology stack

| Layer | Technology | Responsibility |
|---|---|---|
| UI | React 19, TypeScript, Tailwind CSS v4, Lucide icons | SPA views, modals, forms, themes |
| Build | Vite 8 | Dev middleware and production bundle (`dist/`) |
| API | Node.js, Express 4, TypeScript via `tsx` | Auth, library, reviews, live search proxy, static serving |
| Database | PostgreSQL 16 target (verified locally on 18) | System of record |
| DB driver | `pg` (`node-postgres`) | Pooled connections, parameterized SQL, transactions |
| Password hashing | Node `crypto.scrypt` | Salted, memory-hard password hashes |
| Session token | Node `crypto.randomBytes(32)` + SHA-256 | Opaque 256-bit cookie token; only hash stored in DB |
| Migrations | Plain SQL files + custom Node runner | Ordered schema changes with advisory lock |
| Tests | `node:test` via `tsx --test`; real-Postgres integration script | Unit + end-to-end API/restart verification |
| Local infrastructure | Docker Compose (optional); native PostgreSQL works too | Dev DB and disposable test DB |

---

## 3. High-level architecture

```mermaid
flowchart LR
    subgraph Client["User's Browser"]
        UI["React SPA<br/>Discover, Browse, Matcher, Library, Insights"]
        Gate["Auth Gate<br/>Sign In / Create Account"]
        Cache["localStorage<br/>account-scoped workspace cache<br/>theme"]
        Cookie["HttpOnly Cookie<br/>kaze_session<br/>not readable by JS"]
    end

    subgraph Server["Single Express Process (stateless API logic)"]
        Static["Static / Vite Middleware<br/>serves SPA bundle"]
        Security["Security Layer<br/>CSP + headers, same-origin check,<br/>rate limiters, no-store"]
        Public["Public API Allowlist<br/>health, register, login, me, logout"]
        Auth["requireAuth<br/>cookie token -> SHA-256 -> sessions JOIN users"]
        Private["Protected API<br/>library, reviews, posters, live search"]
        NotFound["Unknown /api -> 401 or 404 JSON"]
        Memory["Process-local ephemeral state<br/>login lockouts, rate buckets,<br/>search/poster caches"]
    end

    subgraph Data["Durable Infrastructure"]
        PG[("PostgreSQL<br/>users<br/>sessions<br/>user_workspaces JSONB<br/>reviews")]
        Mig["Explicit deploy scripts<br/>npm run db:migrate<br/>npm run db:seed"]
    end

    subgraph Upstream["External Services"]
        AniList["AniList GraphQL<br/>primary live search + posters"]
        Jikan["Jikan / MyAnimeList<br/>fallback live search"]
    end

    UI -->|"fetch same-origin /api"| Security
    Gate -->|"auth requests"| Security
    Cache -.->|"hydrate after server load"| UI
    Cookie -->|"sent automatically"| Security
    Security --> Static
    Security --> Public
    Security --> Auth
    Auth -->|"valid session"| Private
    Auth -->|"no/invalid session"| NotFound
    Public -->|"auth + health DB lookups"| PG
    Auth -->|"session + user lookup"| PG
    Private -->|"SQL queries / transactions"| PG
    Private -->|"timeouts + fallback"| AniList
    Private -->|"fallback only"| Jikan
    Private -.-> Memory
    Mig -->|"schema + seed"| PG
```

### Why this shape

- **Stateless API logic:** account/session/workspace/review state lives in PostgreSQL, so any API process could handle the next request.
- **One origin:** the SPA and API are served by the same Express app. This keeps cookies same-origin and removes CORS complexity.
- **Default-deny:** Express middleware order makes private routes private unless explicitly placed in the public allowlist.
- **PostgreSQL is the system of record:** caches and lockout counters may be lost without losing user data.
- **External APIs are at the edge:** failure there degrades live search only; login, library, and reviews continue.

---

## 4. Repository map

```text
kaze-source/
├── server.ts                     Express app, security middleware, all API routes
├── server/
│   ├── db.ts                     pg Pool, query/transaction helpers, pool shutdown
│   ├── migrate.ts                Advisory-locked SQL migration runner
│   └── seed.ts                   Idempotent editorial review seeding
├── db/
│   └── migrations/
│       └── 001_initial.sql       users, sessions, user_workspaces, reviews
├── scripts/
│   ├── migrate.ts                npm run db:migrate
│   ├── seed.ts                   npm run db:seed
│   └── integration-test.ts       npm run test:integration (real PG + restart)
├── docker-compose.yml            Local postgres + optional postgres-test
├── .env.example                  Runtime configuration template
├── src/
│   ├── App.tsx                   Auth state machine + hydrated keyed Workspace
│   ├── components/
│   │   ├── AuthGate.tsx          Full sign-in/register gate
│   │   ├── TopBar.tsx            Navigation + account menu + sign out
│   │   ├── AnimeDetailModal.tsx  Details, tracking, lists, reviews UI
│   │   ├── BrowseView.tsx        Catalog + filters + live search
│   │   ├── DiscoverView.tsx      Spotlight, mood atlas, collections
│   │   ├── MatcherView.tsx       Taste calibration + recommendations
│   │   ├── LibraryView.tsx       Tracking, lists, import/export
│   │   ├── InsightsView.tsx      Library insights + server health
│   │   └── ...
│   ├── data/
│   │   ├── catalog.ts            Curated anime + editorial seed reviews
│   │   └── collections.ts        Defaults, mood definitions
│   ├── types/anime.ts            Shared domain + API types
│   └── utils/
│       ├── api.ts                Typed fetch wrapper + central 401 handler
│       ├── storage.ts            Account-scoped localStorage cache
│       ├── validation.ts         Input sanitization + validation helpers
│       ├── recommender.ts        Matching + recommendations + insights
│       └── ...
├── DECISION.md                   Architecture decision record
└── FLOW.md                       This document
```

---

## 5. Frontend architecture

```mermaid
flowchart TD
    Root["main.tsx<br/>createRoot -> App"] --> App

    App["App.tsx<br/>theme state<br/>authStatus: checking | signedOut | signedIn"]
    App -->|"checking"| Check["SessionCheckScreen<br/>spinner + theme toggle"]
    App -->|"signedOut"| Gate["AuthGate<br/>login / register form<br/>notice or error"]
    App -->|"signedIn + user + hydrated workspace"| Workspace

    Gate -->|"onAuthenticated(user)"| Hydrate["hydrateAccount(account)<br/>GET /api/library<br/>setStorageScope(user_id)<br/>build WorkspaceSeed"]
    Hydrate -->|"success"| App
    Hydrate -->|"failure shown inside gate"| Gate

    Workspace["Workspace key=user.id<br/>state: library, customLists,<br/>tasteProfile, reviews, version refs"] --> TopBar
    Workspace --> Views
    Workspace --> Modals
    Workspace --> Sync["Sync engine<br/>localStorage cache<br/>900ms debounce<br/>serialized PUT /api/library<br/>version + 409 handling"]
    Workspace --> Logout["handleLogout<br/>final queued flush -> POST logout"]

    Views["Views<br/>DiscoverView, BrowseView, MatcherView,<br/>LibraryView, InsightsView"]
    Modals["AnimeDetailModal, CollectionModal,<br/>Toast, Footer"]
```

### Frontend state machine

```mermaid
stateDiagram-v2
    [*] --> Checking: page load
    Checking --> SignedOut: /api/auth/me returns 401
    Checking --> SignedOut: network or other error (notice shown)
    Checking --> Hydrating: /api/auth/me returns 200
    Hydrating --> SignedIn: /api/library returns 200
    Hydrating --> SignedOut: hydration error
    SignedOut --> Hydrating: login or register success
    SignedIn --> SignedOut: logout success ("Signed out safely.")
    SignedIn --> SignedOut: protected API returns 401 ("Your session expired...")
```

### Key frontend decisions

1. **Auth gate is outside the workspace.**
   `Workspace` is not mounted while signed out, so none of its effects run: no poster fetch, no review fetch, no library sync.

2. **Hydrate before mount.**
   `hydrateAccount()` loads `GET /api/library` and sets the account-scoped local storage scope before `Workspace` mounts. `Workspace` initializes its state from that server seed, so local/old data cannot overwrite the server.

3. **Keyed workspace.**
   `Workspace` uses `key={user.id}`. Switching accounts unmounts all previous account state and refs, preventing cross-account leakage.

4. **Account-scoped local cache.**
   Library, lists, taste profile, and cached reviews are stored under keys like `kaze_user_user_usr_<id>_library_v1`. Theme is global (`kaze_theme_v1`). The local cache is a convenience, never the authority.

5. **Central 401 handling.**
   `apiFetch` in `src/utils/api.ts` invokes a single unauthorized handler for protected calls returning `401`, except `/api/auth/*` calls (so a wrong login password does not trigger a session-expired flow).

6. **Review cache merge.**
   When a detail modal opens, the app fetches reviews for that anime from the server and merges by review ID into the local review cache without duplicates.

7. **No guest or demo code.**
   There is no demo account, demo endpoint, guest viewer label, or guest workspace path.

---

## 6. Data model

```mermaid
erDiagram
    USERS {
        text id PK "usr_<uuid>"
        text name
        text email "unique on lower(email)"
        text password_hash "scrypt hash"
        text salt "random per user"
        timestamptz created_at
    }

    SESSIONS {
        text token_hash PK "SHA-256(raw token)"
        text user_id FK
        timestamptz expires_at
        timestamptz created_at
    }

    USER_WORKSPACES {
        text user_id PK "also FK -> users.id"
        jsonb library "bounded map of entries"
        jsonb custom_lists "bounded array"
        jsonb taste_profile "axes, favorites, exclusions"
        bigint version "optimistic concurrency"
        timestamptz updated_at
    }

    REVIEWS {
        text id PK "rev-<uuid> or seed id"
        text anime_id
        text author_id FK "nullable for seed reviews"
        text author_name "denormalized snapshot"
        smallint rating "1..10"
        text body "10..1200 chars"
        boolean contains_spoilers
        integer helpful_count ">= 0"
        timestamptz created_at
    }

    USERS ||--o{ SESSIONS : "has many (cascade delete)"
    USERS ||--|| USER_WORKSPACES : "owns one (cascade delete)"
    USERS ||--o{ REVIEWS : "writes many (set null on user delete)"
```

### Table responsibilities

| Table | Ownership | Notes |
|---|---|---|
| `users` | PostgreSQL | `UNIQUE (lower(email))` enforces case-insensitive uniqueness. Passwords are never stored in plaintext. |
| `sessions` | PostgreSQL | One row per login/device. Stores SHA-256 of the raw cookie token plus expiry. Indexed by user and expiry. |
| `user_workspaces` | PostgreSQL | One row per user. JSONB aggregate for bounded workspace data. `version` prevents lost updates. |
| `reviews` | PostgreSQL | Normalized rows for querying/listing. User reviews get `author_id`/`author_name` from the session; seeded editorial reviews have `author_id = NULL`. |
| `schema_migrations` | PostgreSQL | Created by migration runner; records applied SQL filenames. |

### Workspace JSONB shape

```jsonc
// library
{
  "frieren": {
    "animeId": "frieren",
    "status": "watching",       // watching | plan_to_watch | completed | on_hold | dropped
    "episodesWatched": 7,       // 0..2000
    "rating": 10,               // null or 1..10
    "favorite": true,
    "notes": "…",               // max 600 chars
    "updatedAt": "ISO timestamp"
  }
}

// custom_lists
[
  {
    "id": "list_…",
    "name": "…",
    "description": "…",
    "animeIds": ["frieren", "…"],
    "createdAt": "ISO timestamp",
    "updatedAt": "ISO timestamp"
  }
]

// taste_profile
{
  "favoriteAnimeIds": ["frieren"],       // max 6
  "excludedGenres": ["Horror"],          // max 30
  "axes": { "pacing": 0.5, "tone": 0.5, "scale": 0.5, "style": 0.5 },
  "maxEpisodes": 200,                    // null or 1..2000
  "calibratedAt": "ISO timestamp or null"
}
```

Server-side bounds on every write:

- Library: max 200 entries.
- Custom lists: max 25; each list's `animeIds` max 100.
- Taste axes clamped to `0..1`; favorite IDs max 6; excluded genres max 30; max episodes clamped to `1..2000`.
- Prototype-pollution keys are skipped.
- Notes sanitized and capped at 600 characters.

---

## 7. API surface

### Public allowlist (registered before `requireAuth`)

| Method | Path | Auth | Behavior |
|---|---|---|---|
| `GET` | `/api/health` | Optional | Anonymous: `{ "status": "ok" }` only. Valid session: full telemetry including `database: "postgresql"`. |
| `POST` | `/api/auth/register` | Public | Validate input, hash password, create user + workspace + session transactionally, set cookie. `201` / `400` / `409`. |
| `POST` | `/api/auth/login` | Public | Verify credentials with lockout protection, create session row, set cookie. `200` / `400` / `401` / `429`. |
| `GET` | `/api/auth/me` | Cookie if present | Restore current account; `200` or `401`. |
| `POST` | `/api/auth/logout` | Cookie if present | Delete session row if token exists, clear cookie, always `200 { ok: true }`. |

### Protected routes (after `app.use('/api', requireAuth)`)

| Method | Path | Purpose | Responses |
|---|---|---|---|
| `GET` | `/api/library` | Load workspace aggregate + version | `200 { library, customLists, tasteProfile, syncedAt, version }` |
| `PUT` | `/api/library` | Validate + optimistic-concurrency update | `200 { syncedAt, version }`, `400`, `409 { error, workspace }` |
| `GET` | `/api/reviews?animeId=…` | List recent or per-title reviews | `200 { reviews }` |
| `POST` | `/api/reviews` | Create review as session user | `201 { review }`, `400`, `429` |
| `POST` | `/api/anime/posters` | Batch poster lookup (AniList) | `200 { posters }`, `400` |
| `GET` | `/api/anime/search?q=…&genre=…` | Live search with fallback | `200 { results, source }`, `400` |
| `*` | unknown `/api/*` | JSON 404 only when authenticated | Anonymous: `401`; authenticated: `404 { error }` |

All `/api` responses carry `Cache-Control: no-store`.

### Middleware order in `server.ts`

```mermaid
flowchart TD
    Req["Incoming HTTP request"] --> Headers["Security headers middleware<br/>CSP, X-Frame-Options, nosniff,<br/>Referrer-Policy, Permissions-Policy, HSTS if HTTPS"]
    Headers --> IsApi{"Path starts with /api?"}
    IsApi -->|"No"| Frontend["Vite middleware in dev<br/>or express.static + SPA fallback in prod"]
    IsApi -->|"Yes"| Origin["verifySameOrigin<br/>(mutating methods with Origin header)"]
    Origin -->|"Origin mismatch"| E403["403 JSON"]
    Origin --> Rate["Global /api rate limiter<br/>120 requests / minute / IP"]
    Rate -->|"Exceeded"| E429["429 JSON"]
    Rate --> NoStore["Cache-Control: no-store"]
    NoStore --> Public{"Matches public allowlist?"}
    Public -->|"GET /api/health"| Health["Health handler<br/>minimal or full telemetry"]
    Public -->|"register / login"| AuthLimiter["Auth limiter 20/min + JSON body parser"]
    AuthLimiter --> AuthRoutes["Register / Login handlers"]
    Public -->|"me / logout"| MeLogout["Me / Logout handlers"]
    Public -->|"No"| RequireAuth["requireAuth<br/>parse kaze_session cookie<br/>SHA-256 -> sessions JOIN users<br/>expires_at > now()"]
    RequireAuth -->|"Missing / invalid / expired"| E401["401 JSON<br/>Sign in required."]
    RequireAuth -->|"Valid"| Protect["res.locals.user = account<br/>JSON body parser 100kb"]
    Protect --> Private["Protected routes<br/>library, reviews, posters, search"]
    Private --> Unknown{"Matched route?"}
    Unknown -->|"No"| E404["404 JSON<br/>API route not found."]
    Unknown -->|"Yes"| Handler["Async route handler"]
    Handler --> Err["Central Express error middleware<br/>400 malformed body, 413 too large,<br/>500 generic message + server log"]
```

**Why public auth routes parse JSON at the route level:** protected `/api` routes parse body only after `requireAuth`, so unauthenticated callers cannot make the server parse large bodies for private endpoints. Malformed JSON on public auth routes still returns JSON `400`.

---

## 8. Session and cookie model

### Cookie attributes

```text
Set-Cookie: kaze_session=<raw 64-hex-char token>;
            HttpOnly;
            Path=/;
            SameSite=Lax;
            Max-Age=86400
            [; Secure when HTTPS / COOKIE_SECURE=true]
```

- Raw token = 32 random bytes from `crypto.randomBytes(32)`, hex encoded (256 bits of entropy).
- Server stores only `sha256(rawToken)` in `sessions.token_hash`.
- `HttpOnly`: JavaScript (`document.cookie`) cannot read it.
- `SameSite=Lax`: browser does not send the cookie on most cross-site subrequests; combined with same-origin verification on mutating requests.
- `Secure` is added when `req.secure` (direct TLS or `X-Forwarded-Proto: https` via trusted proxy) or `COOKIE_SECURE=true`.
- No `Authorization: Bearer` fallback is accepted. The cookie is the only session carrier.

### Session lifecycle

- **Login/register:** insert session with `expires_at = now + 24h`.
- **Every authenticated request:** hash cookie token, join `sessions` to `users`, require `expires_at > now()`.
- **Logout:** delete matching session row, clear cookie. Idempotent.
- **Expiry:** rejected immediately at lookup. Startup + hourly cleanup deletes expired rows.
- **Server restart:** session rows remain in PostgreSQL, so valid cookies still work.
- **Multi-device:** each login creates a distinct session row; logging out one device does not log out the other.

---

## 9. End-to-end flows

### 9.1 Page load / session bootstrap

```mermaid
sequenceDiagram
    autonumber
    participant B as Browser
    participant SPA as React App
    participant API as Express API
    participant DB as PostgreSQL

    B->>SPA: Load index.html + JS
    SPA->>SPA: Render SessionCheckScreen
    SPA->>API: GET /api/auth/me (cookie auto-sent)
    API->>API: getRequestToken -> hash SHA-256
    API->>DB: sessions JOIN users WHERE token_hash=$1 AND expires_at>now()
    alt No valid session
        DB-->>API: 0 rows
        API-->>SPA: 401 { error: "Not authenticated." }
        SPA->>SPA: authStatus = signedOut
        SPA->>B: Render AuthGate only (no workspace, no protected calls)
    else Valid session
        DB-->>API: user row
        API-->>SPA: 200 { user }
        SPA->>API: GET /api/library
        API->>DB: SELECT workspace WHERE user_id=$1
        DB-->>API: JSONB workspace + version
        API-->>SPA: 200 { library, customLists, tasteProfile, version, syncedAt }
        SPA->>SPA: setStorageScope("user_<id>")<br/>build seed, set authStatus = signedIn
        SPA->>B: Mount Workspace key=user.id
    end
```

### 9.2 Registration

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant Gate as AuthGate
    participant API as Express API
    participant DB as PostgreSQL

    U->>Gate: Fill display name, email, password
    Gate->>API: POST /api/auth/register
    API->>API: verifySameOrigin + global/auth rate limit + JSON parse
    API->>API: Validate strict email (syntax, reserved/disposable domains) + password policy (personal context)
    API->>API: hashPassword: scrypt(password, randomSalt)
    API->>DB: BEGIN
    API->>DB: INSERT users (id, name, email, password_hash, salt)
    API->>DB: INSERT user_workspaces (user_id, {}, [], defaultTaste, version=1)
    API->>DB: INSERT sessions (SHA-256(token), user_id, expires_at)
    alt All succeed
        API->>DB: COMMIT
        API-->>Gate: 201 { user } + Set-Cookie kaze_session (HttpOnly, SameSite=Lax)
        Gate->>API: GET /api/library (after onAuthenticated)
        API-->>Gate: empty workspace at version 1
        Gate->>U: Workspace opens
    else Duplicate email (unique lower(email))
        DB-->>API: PostgreSQL error 23505
        API->>DB: ROLLBACK
        API-->>Gate: 409 { error: "An account with this email already exists." }
        Gate->>U: Show error, stay on gate
    else Other failure
        API->>DB: ROLLBACK
        API-->>Gate: 500 generic error
    end
```

Important: the password hash is computed before opening the transaction so the transaction stays short. If the unique index rejects the email, the transaction rolls back all three inserts.

### 9.3 Login

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant Gate as AuthGate
    participant API as Express API
    participant DB as PostgreSQL

    U->>Gate: Enter email + password
    Gate->>API: POST /api/auth/login
    API->>API: Validate loose email input (legacy-safe) + password length
    API->>API: Check per-IP+email lockout map
    alt Locked out
        API-->>Gate: 429
    else Not locked
        API->>DB: SELECT ... FROM users WHERE lower(email)=$1
        alt User not found
            API->>API: scrypt against dummy hash (timing equalization)
            API->>API: Increment failure counter for IP+email
            API-->>Gate: 401 Invalid email or password.
        else User found
            API->>API: scrypt(password, stored salt) + timingSafeEqual
            alt Wrong password
                API->>API: Increment failure counter; lock after 5 failures
                API-->>Gate: 401 Invalid email or password.
            else Correct password
                API->>API: Clear failure counter
                API->>DB: INSERT INTO sessions (SHA-256(token), user_id, expires_at)
                DB-->>API: committed
                API-->>Gate: 200 { user } + Set-Cookie
                Gate->>API: GET /api/library
                API-->>Gate: hydrated workspace
                Gate->>U: Workspace opens
            end
        end
    end
```

### 9.4 Authenticated API request and default-deny

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant MW as Middleware Chain
    participant RA as requireAuth
    participant DB as PostgreSQL
    participant H as Route Handler

    C->>MW: Request /api/library (or any /api/*)
    MW->>MW: Security headers, same-origin, global rate limit, no-store
    MW->>RA: Not in public allowlist -> requireAuth
    RA->>RA: Parse kaze_session cookie -> SHA-256
    RA->>DB: SELECT u.* FROM sessions s JOIN users u ... WHERE token_hash=$1 AND expires_at>now()
    alt Missing/expired/unknown token
        DB-->>RA: no row
        RA-->>C: 401 { error: "Sign in required." }
    else Valid
        DB-->>RA: user row
        RA->>RA: res.locals.user = mapped account
        RA->>H: next()
        H->>DB: handler-specific query/update
        DB-->>H: rows
        H-->>C: 200 JSON (no-store)
    end
```

This is why an unknown route such as `GET /api/nope` behaves differently by auth state:

- Anonymous → `requireAuth` runs first → `401`.
- Authenticated → `requireAuth` passes → no route matches → JSON `404`.

### 9.5 Workspace sync and optimistic concurrency

```mermaid
sequenceDiagram
    autonumber
    participant UI as Workspace state
    participant Timer as 900ms debounce
    participant Queue as Serialized sync chain
    participant API as PUT /api/library
    participant DB as PostgreSQL

    UI->>Timer: library / lists / tasteProfile changed
    Timer->>Queue: enqueueSync(latestPayload)
    Queue->>API: PUT { library, customLists, tasteProfile, version: v }
    API->>API: requireAuth + validate/sanitize/clamp payload
    API->>DB: UPDATE user_workspaces SET ..., version=version+1<br/>WHERE user_id=$1 AND version=$5 RETURNING version, updated_at
    alt version matched
        DB-->>API: new version v+1
        API-->>Queue: 200 { syncedAt, version: v+1 }
        Queue->>Queue: versionRef = v+1; clear error flags
    else version stale (another device wrote first)
        DB-->>API: 0 rows
        API->>DB: SELECT latest workspace
        DB-->>API: latest row (version > v)
        API-->>Queue: 409 { error, workspace: latest }
        Queue->>UI: Show once: "This workspace changed on another device. Reload..."
        Note over Queue,API: No retry with stale data; server data is never overwritten
    else network/server failure (not 401)
        API-->>Queue: 5xx / network error
        Queue->>UI: Show once: "Cloud sync failed... saved on this device and will retry."
    else 401 session expired
        API-->>Queue: 401
        Queue->>UI: apiFetch unauthorized handler -> sign-in gate
    end
```

Why client sync is serialized:

- The debounce cancels **pending** writes, but a request already in flight cannot be unsent.
- A promise chain ensures the next `PUT` starts only after the previous one resolves and updates `versionRef`.
- That prevents two in-flight writes from racing each other with the same version and causing a false self-conflict.
- A real `409` means another tab/device wrote first. The client stops overwriting until reload, preserving the newer server state.

### 9.6 Logout

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant W as Workspace
    participant Q as Sync queue
    participant API as Express API
    participant DB as PostgreSQL

    U->>W: Click Sign Out
    W->>W: Cancel pending sync timer
    W->>Q: enqueue final workspace PUT and await chain
    Q->>API: Final PUT /api/library with latest version
    API->>DB: Save latest workspace (or 409; never overwrites newer data)
    W->>API: POST /api/auth/logout (cookie)
    API->>DB: DELETE FROM sessions WHERE token_hash=SHA-256(token)
    API->>API: clearSessionCookie (Max-Age=0)
    API-->>W: 200 { ok: true }
    W->>U: onSignedOut("Signed out safely.") -> AuthGate
    Note over U,DB: Reusing the old cookie now returns 401
```

If logout's network request fails (not 401), the app keeps the user signed in and shows an error so local state is not abandoned while the server session is still live.

### 9.7 Session expiry / central 401 recovery

```mermaid
sequenceDiagram
    autonumber
    participant Comp as Any protected component
    participant Fetch as apiFetch (src/utils/api.ts)
    participant App as Outer App
    participant Gate as AuthGate

    Comp->>Fetch: Protected request (not /api/auth/*)
    Fetch-->>Comp: Response 401
    Fetch->>App: unauthorizedHandler()
    App->>App: Clear user + workspace, signedInRef=false
    App->>App: authNotice = "Your session expired. Sign in again to continue."
    App->>Gate: Render AuthGate with notice
    Note over App: Workspace unmounts; all timers cleaned up
```

`/api/auth/*` responses are excluded from the unauthorized handler, so a failed login (`401`) displays an inline error on the gate instead of triggering a “session expired” notice.

### 9.8 Posting a review

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant Modal as AnimeDetailModal
    participant App as Workspace
    participant API as POST /api/reviews
    participant DB as PostgreSQL

    U->>Modal: Write review, choose rating, submit
    Modal->>Modal: Client-side check (length, rating)
    Modal->>App: onSubmitReview({ animeId, rating, body, containsSpoilers })
    App->>API: POST (no authorName/authorId sent)
    API->>API: requireAuth -> res.locals.user
    API->>API: reviewLimiter + validateReviewPayload (rating 1-10, body 10-1200)
    API->>DB: INSERT reviews (id, anime_id, author_id=user.id,<br/>author_name=user.name, rating, body, spoilers)
    DB-->>API: inserted row
    API-->>App: 201 { review }
    App->>App: Insert/replace review in local review cache
    App->>U: Toast "Review posted."
```

Spoofing test: if a client sends `authorName: "Spoofed Admin"` or `authorId: "usr_spoofed"`, the server ignores those fields. The persisted review is authored by the authenticated account.

### 9.9 Reviews listing and merge

1. Opening a detail modal triggers `GET /api/reviews?animeId=<id>`.
2. Server returns the latest 40 reviews for that anime ordered by `created_at DESC, id DESC`.
3. Client merges by review `id` into its local review cache; existing local entries are not duplicated.
4. Server-backed reviews win when the same ID is returned; local cache is also persisted under the account-scoped key.

Index used: `reviews_anime_id_created_at_idx (anime_id, created_at DESC, id DESC)`.

### 9.10 Live search and poster hydration

```mermaid
flowchart TD
    Start["Client calls GET /api/anime/search?q&genre"] --> Auth["requireAuth + searchLimiter (30/min/IP)"]
    Auth --> Validate{"q length >= 2 or genre >= 2?"}
    Validate -->|"No"| E400["400 JSON"]
    Validate -->|"Yes"| CacheHit{"Fresh in-memory search cache?"}
    CacheHit -->|"Yes"| CacheRes["200 { results, source: cache }"]
    CacheHit -->|"No"| Filter["Compute curatedMatches from local CATALOG"]
    Filter --> AniList["Try AniList GraphQL (5s timeout)"]
    AniList -->|"Results"| SaveA["Cache result 5 min<br/>source: anilist"]
    AniList -->|"Empty / error"| Jikan["If q >= 2: try Jikan (4.5s timeout)"]
    Jikan -->|"Results"| SaveJ["Cache result 5 min<br/>source: jikan"]
    Jikan -->|"Empty / error"| Curated["Fallback curatedMatches<br/>source: curated"]
    SaveA --> Res["200 JSON"]
    SaveJ --> Res
    Curated --> Res
```

- Live API results are mapped to Kaze's `Anime` shape with strict output sanitization.
- If a live result matches a curated title by MyAnimeList ID, Kaze keeps the curated slug + taste metadata and merges fresh artwork, preventing duplicate library entries.
- Live-only titles are flagged `isLiveResult` and excluded from taste scoring until calibrated.
- Search cache: max 80 keys, 5-minute TTL. Poster cache: 6-hour TTL, batched up to 50 MAL IDs.
- External URLs pass `sanitizeExternalUrl` (http/https only).

---

## 10. PostgreSQL connection and transaction layer

`server/db.ts` exposes:

| Function | Purpose |
|---|---|
| `getPool()` | Lazily creates one `pg.Pool` using `DATABASE_URL`, `PG_POOL_MAX` (default 10, clamped 1..50), optional `DATABASE_SSL`, connection timeout 5s, idle timeout 30s. |
| `query()` | Convenience wrapper around the pool (available for scripts/modules). |
| `withTransaction(work)` | Checks out one client, runs `BEGIN`, commits on success, rolls back on error, always releases the client. |
| `checkDatabaseConnection()` | Startup `SELECT 1` readiness check. |
| `closePool()` | Ends the pool gracefully. |

Pool `error` events are logged so idle connection termination does not crash the process.

### Registration transaction boundary

```mermaid
flowchart LR
    Start["Registration validated + password hashed"] --> Begin["BEGIN"]
    Begin --> U["INSERT users"]
    U --> W["INSERT user_workspaces"]
    W --> S["INSERT sessions"]
    S --> Commit["COMMIT"]
    U -.->|"any failure"| Rollback["ROLLBACK"]
    W -.->|"any failure"| Rollback
    S -.->|"any failure"| Rollback
```

### Workspace write atomicity

The workspace update is a single SQL statement:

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

Because PostgreSQL executes the version check and increment atomically on the row, two concurrent writers with the same version cannot both succeed. One updates the row; the other gets `0 rows` and the API returns `409`.

---

## 11. Migrations and seeding flows

### Migration runner (`server/migrate.ts`)

```mermaid
flowchart TD
    Start["npm run db:migrate"] --> Pool["Create pg Pool from DATABASE_URL"]
    Pool --> Connect["Checkout dedicated client"]
    Connect --> Lock["SELECT pg_advisory_lock(728193461)"]
    Lock --> Table["CREATE TABLE IF NOT EXISTS schema_migrations"]
    Table --> List["Read db/migrations/*.sql sorted"]
    List --> Applied{"File already in schema_migrations?"}
    Applied -->|"Yes"| Skip["Record as already applied"]
    Applied -->|"No"| Begin["BEGIN"]
    Begin --> Run["Execute SQL file"]
    Run --> Record["INSERT INTO schema_migrations (id)"]
    Record --> Commit["COMMIT"]
    Commit --> Next["Next file"]
    Run -.->|"error"| Rollback["ROLLBACK + throw"]
    Skip --> Next
    Next --> Done{"More files?"}
    Done -->|"Yes"| Applied
    Done -->|"No"| Unlock["pg_advisory_unlock + release client"]
    Unlock --> End["Print applied list + close pool"]
```

Properties:

- Lexical filename order (`001_...`, `002_...`, …).
- Concurrent runners serialize on the advisory lock.
- Each migration is all-or-nothing in its own transaction.
- Re-running is safe and prints “Database is up to date.”
- Migrations are **not** auto-run by `server.ts`; they are a controlled deploy step.

### Seeding (`server/seed.ts`)

- Inserts the 5 editorial reviews from `src/data/catalog.ts`.
- Uses `INSERT ... ON CONFLICT (id) DO NOTHING`.
- Seeded reviews have `author_id = NULL`.
- Re-running reports “nothing to insert.”

### Deploy / startup sequence

```mermaid
flowchart LR
    Install["npm ci"] --> Env["Configure .env<br/>DATABASE_URL etc."]
    Env --> Migrate["npm run db:migrate"]
    Migrate --> Seed["npm run db:seed (idempotent)"]
    Seed --> Build["npm run build"]
    Build --> Start["npm start<br/>server.ts --prod"]
    Start --> Check{"Startup SELECT 1<br/>+ prune expired sessions"}
    Check -->|"Fail"| Exit["Log clear error, exit 1"]
    Check -->|"OK"| Listen["Listen on 0.0.0.0:PORT<br/>serve dist + /api"]
```

### Local development setup

```mermaid
flowchart TD
    A["Copy .env.example -> .env"] --> B["docker compose up -d postgres"]
    B --> C["npm install"]
    C --> D["npm run db:setup<br/>(migrate + seed)"]
    D --> E["npm run dev<br/>Express + Vite middleware"]
    E --> F["Open http://localhost:3000"]

    G["Optional test DB:<br/>docker compose --profile test up -d postgres-test"] --> H["Set TEST_DATABASE_URL to port 5433/kaze_test"]
    H --> I["npm run test:integration"]
```

If Docker is unavailable, point `DATABASE_URL` at any local/managed PostgreSQL database and run the same scripts.

---

## 12. Reliability and failure behavior

```mermaid
flowchart TD
    Fault{"What failed?"} --> DB["PostgreSQL unavailable"]
    Fault --> Upstream["AniList/Jikan down or slow"]
    Fault --> Redis["Redis (Phase 2) unavailable"]
    Fault --> Instance["One API instance dies"]
    Fault --> Session["Session expired / revoked"]
    Fault --> SyncConflict["Another device wrote first"]

    DB --> DB1["Auth/private calls return 500 generic error<br/>startup fails fast with clear log<br/>managed restore/PITR (Phase 2 ops)"]
    Upstream --> U1["Curated catalog fallback for search<br/>poster calls simply return no new art<br/>core library and reviews unaffected"]
    Redis --> R1["Bypass cache + local fallback limiter<br/>app continues using PostgreSQL"]
    Instance --> I1["Load balancer routes to remaining instances<br/>sessions live in PostgreSQL so no re-login"]
    Session --> S1["401 -> central handler -> AuthGate<br/>session-expired notice"]
    SyncConflict --> C1["409 -> client keeps local cache<br/>stops overwriting, asks reload<br/>server data remains authoritative"]
```

### Error response behavior

- Malformed JSON: `400 { error: "Malformed request body." }`.
- Body over 100kb: `413 { error: "Request body is too large." }`.
- Cross-origin mutation: `403 { error: "Cross-origin request blocked." }`.
- Rate limit exceeded: `429` with `Retry-After`.
- Auth failures: `400` validation, `401` invalid credentials/session, `409` duplicate email, `429` lockout.
- Unexpected server/DB error: logged server-side with details; client receives `500 { error: "Unexpected server error." }`.

### What survives what

| Event | Accounts | Sessions | Workspace | Reviews | Local cache | In-memory lockouts/rate limits/search cache |
|---|---|---|---|---|---|---|
| Page reload | ✅ | ✅ cookie persists | ✅ | ✅ | ✅ | N/A |
| Server process restart | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ reset |
| API instance crash (multi-instance Phase 2) | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ per instance |
| Browser cookie cleared | ✅ | ❌ | ✅ | ✅ | ✅ until scope change | N/A |
| Logout | ✅ | ❌ row deleted | ✅ | ✅ | ✅ remains scoped on device | N/A |
| Expired session | ✅ | ❌ rejected + cleaned | ✅ | ✅ | ✅ | N/A |

---

## 13. Security controls map

```mermaid
flowchart LR
    subgraph Browser
        HttpOnly["HttpOnly SameSite=Lax cookie"]
        NoTokenJS["No token in localStorage"]
        GateOnly["No protected API calls while signed out"]
    end

    subgraph EdgeAPI["API boundary"]
        Headers["CSP, X-Frame-Options DENY,<br/>nosniff, Referrer-Policy,<br/>Permissions-Policy, HSTS on HTTPS"]
        Origin["Same-origin check on mutations"]
        Limits["Body 100kb + rate limiters"]
        DefaultDeny["Default-deny /api"]
    end

    subgraph Identity
        Scrypt["scrypt + per-user salt<br/>timingSafeEqual + dummy hash"]
        TokenHash["SHA-256 session tokens in DB"]
        Lockout["Per-IP+email login lockout"]
        Author["Review author from session only"]
    end

    subgraph DataSafety
        Sanitize["Sanitize + clamp + prototype-key guard"]
        Constraints["DB constraints: unique email,<br/>rating/body bounds, FK cascade"]
        Version["Workspace version prevents lost updates"]
        NoStore["API Cache-Control: no-store"]
    end

    Browser --> EdgeAPI --> Identity --> DataSafety
```

| Threat | Control |
|---|---|
| XSS steals session token | Cookie is `HttpOnly`; strict CSP in production (`script-src 'self'`). |
| CSRF | `SameSite=Lax` cookie + `verifySameOrigin` on mutating APIs. |
| Session token theft from DB dump | Only SHA-256 hashes stored. |
| Password cracking after DB leak | Per-user salt + memory-hard `scrypt`. |
| Credential stuffing / brute force | Auth limiter + per-IP+email lockout + dummy scrypt timing. |
| Email enumeration by registration | Duplicate returns 409 (accepted trade-off for UX); login returns generic 401. |
| Account takeover via impersonated review | Author ID/name derived from session, never body. |
| Unauthorized API access | Default-deny middleware after minimal allowlist. |
| SQL injection | All values passed as parameterized `$1..$n`; no string interpolation of user data. |
| Prototype pollution on workspace JSON | Forbidden keys skipped; payloads bounded. |
| Stored XSS via review/notes | Sanitized, length-capped, rendered as text by React. |
| Huge payload DoS | 100kb JSON limit + array/object caps. |
| Lost update across devices | `version` check + `409`. |
| Sensitive API caching by browser/proxy | `Cache-Control: no-store` on `/api`. |
| Clickjacking / MIME sniffing | `X-Frame-Options: DENY`, CSP `frame-ancestors 'none'`, `nosniff`. |

---

## 14. Testing architecture

```mermaid
flowchart TD
    Unit["npm test<br/>19 unit tests<br/>validation + recommender"] --> CI["Verification"]
    Build["npm run build<br/>Vite production bundle"] --> Int
    Int["npm run test:integration<br/>spawns real server --prod<br/>against TEST_DATABASE_URL"] --> A
    A["Reset test DB objects"] --> B["Run migrations twice<br/>+ seed twice"]
    B --> C["Start server child process"]
    C --> D["Verify default-deny, auth,<br/>hash storage, workspace versioning,<br/>review authorship, cross-origin, logout"]
    D --> E["Kill and restart server"]
    E --> F["Verify sessions, workspace,<br/>and reviews survived restart"]
    F --> G["Verify multi-device version conflict<br/>+ expired session + logout deletion"]
    G --> CI
    Type["npm run typecheck"] --> CI
```

The integration test refuses to run unless:

- `TEST_DATABASE_URL` is set, and
- its database name contains `test`, and
- it differs from `DATABASE_URL`.

This prevents accidentally wiping a development or production database.

At the time of writing, the suite passes:

- **19/19 unit tests**
- **62/62 integration assertions**
- Production build succeeds
- Earlier browser verification: register → save title → wait for sync → reload restores from DB → logout flushes state → login restores completed status.

---

## 15. Scaling evolution (DDIA-style)

```mermaid
flowchart LR
    P1["Phase 1 — Now<br/>1 Express instance<br/>1 PostgreSQL<br/>in-memory rate/cache"] --> P2["Phase 2 — Launch hardening<br/>2 stateless API instances<br/>managed PostgreSQL HA + PITR<br/>Redis shared cache + limits<br/>CDN static assets<br/>metrics/logs/alerts"]
    P2 --> P3["Phase 3 — Scale on evidence<br/>read replicas for public reads<br/>connection pooler if needed<br/>cursor pagination everywhere<br/>background cleanup workers"]
    P3 --> P4["Phase 4 — Only if metrics demand<br/>partition reviews<br/>shard by user_id<br/>multi-region or event streams"]
```

Why each step is deferred until justified:

- **Redis before multiple instances:** per-process limits/caches are not shared, so Redis becomes necessary when scaling horizontally.
- **Read replicas before sharding:** read-heavy traffic can be served by replicas; sharding adds major routing and rebalance complexity.
- **No Kafka/microservices/Elasticsearch early:** the bottleneck is external live-search reliability and basic persistence, not event throughput or search-engine scale.

Read-your-own-writes consistency rule for the future replica stage: route all account/workspace/session reads and writes to the primary; send only tolerant public read workloads (e.g., editorial/public review listings) to replicas.

---

## 16. Interview walkthrough (2-minute version)

> “Kaze is a React + Express anime taste platform. In Phase 1 I moved it from in-memory maps to PostgreSQL and made the app sign-in-first.
>
> The database has four tables: users, sessions, a JSONB user_workspaces aggregate with an optimistic version column, and normalized reviews. The workspace is a bounded per-user aggregate, so JSONB gives one-row reads and writes; reviews and accounts are relational, so they get foreign keys and indexes.
>
> Authentication uses 256-bit random session tokens in an HttpOnly SameSite=Lax cookie. Only the SHA-256 hash is stored in PostgreSQL, so logout deletes the row and revokes access immediately. Passwords use salted async scrypt. The API uses default-deny middleware: only health, register, login, me, and logout are public; every other /api route requires a session.
>
> Registration creates the user, empty workspace, and first session in one transaction. Email uniqueness is a database unique index on lower(email). Workspace saves use optimistic concurrency: the client sends its version, the SQL UPDATE checks it atomically, and a stale version gets a 409 with the latest workspace instead of overwriting newer data. The client serializes sync requests and never sends author names for reviews; review authorship comes from the session.
>
> On the frontend, the app boots by checking /api/auth/me. While signed out it renders only the auth gate, so no protected fetches happen. After auth it hydrates the workspace from the server before mounting a keyed Workspace, and caches data locally per account.
>
> Phase 2 is Redis for shared rate limits and cache plus multi-instance deployment; Phase 1 deliberately stays a simple modular monolith with PostgreSQL as the system of record. I verified it with 19 unit tests and a 62-assertion integration test that restarts the real server and checks sessions, workspaces, and reviews persist.”

### Likely follow-up questions

**Q: Why not JWT?**
With server-side sessions, logout is immediate revocation, the cookie is HttpOnly so JS cannot read it, and a database leak only exposes hashes. JWTs would need a denylist to get the same revocation.

**Q: Why store JSONB instead of separate tables for library entries?**
The workspace is always loaded/saved as one bounded aggregate. JSONB avoids multi-table joins and keeps the update atomic. Reviews are separate because they are queried independently and need relational constraints.

**Q: How do you prevent lost updates with two tabs?**
Each workspace row has a version. The UPDATE includes `WHERE version = $expected` and increments in the same statement. The loser gets zero rows and a 409 with the latest workspace. The client stops overwriting and asks to reload.

**Q: What happens if two people register the same email at once?**
Both may pass an application check, but the unique index on `lower(email)` lets only one INSERT commit. The other gets PostgreSQL error `23505`, which maps to 409, and its transaction rolls back.

**Q: How are sessions invalidated?**
Logout deletes the session row and clears the cookie. Expired rows are rejected by `expires_at > now()` and removed at startup and hourly.

**Q: Where is data stored?**
Accounts, session hashes, workspaces, and reviews are in PostgreSQL. The browser only stores an HttpOnly cookie for the session and a per-account local cache of workspace data (no passwords or tokens readable by JavaScript).

**Q: What is still in memory?**
Login lockout counters, rate-limit buckets, and live search/poster caches. They are process-local, acceptable for Phase 1, and move to Redis in Phase 2 when multiple API instances are introduced.
