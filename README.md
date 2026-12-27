# 🎬 Kaze Movies — Explainable Movie Taste Intelligence

A full-stack movie discovery app that combines a curated catalog with live
TMDB search, a personal watchlist/library, an explainable taste-matching
engine, and an AI copilot that plans your movie nights around your mood,
free time and viewing history.

> **One-line pitch:** movie databases give you endless lists to scroll. Kaze
> learns your taste, explains *why* each recommendation fits you, and plans
> what to watch **tonight**.

---

## Table of Contents

- [Features](#features)
- [How Kaze is different](#how-kaze-is-different)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Repository structure](#repository-structure)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [Database](#database)
- [API reference](#api-reference)
- [Available scripts](#available-scripts)
- [Testing](#testing)
- [Deployment (Render + Neon)](#deployment-render--neon)
- [Security model](#security-model)
- [Troubleshooting](#troubleshooting)
- [Project docs](#project-docs)
- [Roadmap](#roadmap)

---

## Features

### Discovery & catalog

- **Curated editorial catalog** — 24 hand-authored movies with taste axes
  (pacing, tone, scale, style), moods, themes and editorial notes
- **Live TMDB search** through a hardened server proxy with caching and a
  curated fallback (works fully offline of TMDB too)
- **Official posters & backdrops** hydrated at runtime from TMDB, with
  generated gradient artwork as graceful fallback
- Rich browsing: search, multi-genre filters, production-company filter,
  minimum-rating slider, runtime filters, sorting, grid/list views
- Curated collections (“Weekend Epics”, “Midnight Noir & Paranoia”, …)

### Personal library

- Watchlist / Watching / Watched / Paused / Dropped statuses
- 1–10 personal ratings, favorites, private notes
- Custom themed lists with add/remove from any detail page
- **Cloud sync with optimistic concurrency** — every workspace save carries a
  `version`; stale tabs/devices get a `409` with the latest data instead of
  silently overwriting newer changes
- JSON/CSV export (formula-injection-safe) and JSON import with prototype
  pollution guards

### Explainable taste engine

- Every recommendation shows **why**: theme overlap, tone/pacing fit,
  director/production match, quality — no black-box scores
- Blend two anchor movies, calibrate your own taste axes manually, or let
  the engine derive your profile from highly rated/favorited titles
- Mood-based discovery vectors and surprise picks
- Insights dashboard: watch time, completion rate, rating distribution,
  genre distribution, most-watched productions, derived taste vector

### AI Copilot (optional, provider-configured)

All AI features are **server-side only**, structured-JSON validated, cached,
rate-limited per user, and degrade gracefully to the built-in recommender.

| Feature | What it does |
|---|---|
| **TastePilot** | You give time + mood + energy (+ optional free text); AI returns an ordered watch plan (double feature welcome) with per-pick reasons, confidence and a fallback pick. Feedback buttons (“Too slow”, “Too sad”) shape the next plan. |
| **Taste DNA Card** | A shareable personality card generated from your *real* library statistics (server-computed numbers, AI-written archetype/traits) with PNG download and native share. |
| **Movie Briefing** | Spoiler-light briefing for a saved-but-unwatched title: what it is, why it fits you, runtime and cautions — generated only from official overview metadata. |

AI movie IDs are always resolved against the real catalog — the model can
never invent titles, posters or metadata.

### Reviews

- Community reviews tied to a movie, authored **only** from the session
  (client-supplied author names/IDs are ignored — impersonation-proof)
- Seeded editorial reviews plus your own; spoiler flags; helpful counts

### Accounts & security-first auth

- Sign-up with **strict email validation** (syntax, length caps, valid
  domain/TLD, placeholder and disposable-domain rejection) and a strict
  password policy (10–200 chars, upper+lower, number, symbol, no spaces,
  common-password and name/email-content blocks) — enforced in the form
  *and* authoritatively on the server
- **Optional email OTP at signup** (6-digit code, HMAC-stored, 10-minute
  expiry, attempt/cooldown/hourly limits) delivered via Resend
- Passwords hashed with **async scrypt + per-user salt**; login uses dummy
  hashing for unknown emails and per-IP+email lockouts
--Opaque session tokens: only the SHA-256 hash is stored; HttpOnly,
  SameSite=Lax, Secure-in-production cookies; logout revokes server-side
- **Delete account** with current-password re-entry: cascades sessions +
  workspace, reviews survive with author link nulled
- Default-deny API: only health/auth routes are public; everything else
  requires a session

---

## How Kaze is different

| Typical movie databases | Kaze |
|---|---|
| Popularity-sorted endless lists | Recommendations explained against *your* taste axes |
| Static “because you watched” rails | TastePilot plans a session around time, mood and energy |
| Ratings without context | Personal library + predicted fit with transparent reasons |
| No viewing intelligence | Derived taste vector, DNA identity card, watch-time analytics |
| Account = bookmark list | Workspace sync with optimistic concurrency across devices |

---

## Tech stack

| Layer | Choice |
|---|---|
| Frontend | React 19 + TypeScript + Vite + Tailwind CSS 4 |
| Backend | Node.js + Express 4 (TypeScript via `tsx`, modular monolith) |
| Database | PostgreSQL via `pg` — raw SQL, migrations, JSONB workspace aggregate |
| Auth | scrypt password hashing, opaque HttpOnly cookie sessions |
| Live data | TMDB API through a rate-limited, cached server proxy |
| AI (optional) | Gemini / Groq-compatible endpoints via one provider adapter |
| Mail (optional) | Resend HTTPS API for signup OTP codes |
| Testing | Node test runner (unit) + real-PostgreSQL integration suite |
| Deployment | Render (web service) + Neon (managed PostgreSQL) — free-tier friendly |

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser
      SPA[React SPA<br/>library · reviews · AI panels]
    end
    subgraph Server["Single Express process"]
      API[API routes<br/>default-deny auth]
      AUTH[Auth + OTP<br/>scrypt · sessions]
      REC[Explainable recommender]
      AI[AI client<br/>validated JSON]
      PROXY[TMDB proxy<br/>search + posters + cache]
      MAIL[Resend mailer]
    end
    PG[(PostgreSQL<br/>users · sessions · workspaces · reviews · email_otps)]
    TMDB[TMDB API]
    LLM[Gemini / Groq]
    RESEND[Resend]

    SPA -->|HTTPS + HttpOnly cookie| API
    API --> AUTH --> PG
    API --> PG
    API --> REC
    API --> AI --> LLM
    API --> PROXY --> TMDB
    AUTH --> MAIL --> RESEND
```

Key design decisions (full rationale in [`DECISION.md`](./DECISION.md),
request/data flows in [`FLOW.md`](./FLOW.md)):

- **Modular monolith, one process** — serves the API and the built SPA.
  Perfectly matches free-tier hosting (single instance, no Redis needed yet).
- **JSONB workspace aggregate** — a user's library, lists and taste profile
  are one bounded row, saved atomically with a `version` column for
  optimistic concurrency. Accounts/sessions/reviews stay relational.
- **Database is the authority** — unique index on `lower(email)`, FK
  cascades, CHECK constraints; app validation is the first line, not the last.
- **AI proposes, the server decides** — models return IDs + short reasons;
  the server resolves real catalog objects, drops anything else.

---

## Repository structure

```text
.
├── server.ts                  # Express app: auth, library, reviews, TMDB proxy, AI routes
├── server/
│   ├── config.ts              # Server-only config (env, rate limits, caches, AI/TMDB/mail)
│   ├── db.ts                  # pg Pool + transaction helpers
│   ├── migrate.ts             # Advisory-locked migration runner
│   ├── seed.ts                # Editorial review seeding
│   ├── ai.ts                  # Provider-agnostic AI client + prompt/response validators
│   └── email.ts               # OTP generation/HMAC + Resend delivery
├── src/
│   ├── config/app.config.ts   # Frontend + shared config (branding, auth policy, limits)
│   ├── data/
│   │   ├── catalog.ts         # Curated movie catalog + seeded library/reviews
│   │   └── collections.ts     # Moods, curated collections, default taste profile
│   ├── components/            # AuthGate, Browse/Discover/Matcher/Library/Insights,
│   │                          # MovieDetailModal, TastePilotPanel, TasteDnaPanel,
│   │                          # MovieBriefingPanel, DeleteAccountModal, ...
│   ├── types/                 # movie.ts (domain model), ai.ts (AI contracts)
│   └── utils/                 # api.ts, validation.ts, recommender.ts, storage.ts
├── db/migrations/             # 001 initial schema · 002 email OTPs · 003 movie pivot
├── scripts/                   # migrate / seed / integration-test entrypoints
├── docker-compose.yml         # Local Postgres (+ optional test profile on :5433)
├── DECISION.md · FLOW.md      # Architecture decision record + request-flow atlas
└── .env.example               # Every environment variable, documented
```

---

## Quick start

### Prerequisites

- **Node.js 20+** (22 LTS recommended)
- **PostgreSQL 16+** — either a local install, Docker Compose (below), or a
  free Neon database

### 1. Install & configure

```powershell
git clone https://github.com/clandestine07/kaze-movies.git
cd kaze-movies
npm install
copy .env.example .env
```

Edit `.env` — at minimum `DATABASE_URL`:

```ini
DATABASE_URL=postgresql://kaze:kaze_dev_password@localhost:5432/kaze
```

> Windows note: use pipe-filtered commands carefully with `$` variables in
> PowerShell; `npm.cmd` is the reliable binary name in PowerShell.

### 2. Database (Docker option)

```powershell
docker compose up -d            # Postgres 16 on :5432, db/user/pass = kaze/kaze/kaze_dev_password
docker compose --profile test up -d   # optional: kaze_test on :5433 for integration tests
```

### 3. Migrate + seed

```powershell
npm run db:migrate     # applies 001 → 002 → 003 in order, idempotent
npm run db:seed        # inserts the 5 editorial reviews (idempotent)
```

### 4. Run

```powershell
npm run dev            # development (Vite middleware + HMR) → http://localhost:3000
# or production:
npm run build
npm start              # serves dist/ + API on $PORT (default 3000)
```

Create an account in the browser and you're in. Health check:
`GET /api/health` → `{"status":"ok"}` for anonymous callers.

### Optional integrations (all degrade gracefully when unset)

| Feature | What to set | Effect when unset |
|---|---|---|
| Live TMDB search/posters | `TMDB_API_KEY` (free, themoviedb.org → Settings → API) | Curated catalog + generated artwork |
| AI Copilot | `AI_API_KEY` (Gemini via AI Studio, or Groq) | AI endpoints return 503; UI falls back to the recommender |
| Email OTP signup | `MAIL_OTP_REQUIRED=true` + `MAIL_API_KEY` (Resend) + `EMAIL_OTP_SECRET` | Direct registration (no code step) |

---

## Configuration

Two files control the whole app — change values there, not scattered code:

- **`src/config/app.config.ts`** — branding, feature toggles (registration,
  live search, each AI feature), auth/password/email policy, library/list/
  review limits, search and recommendation defaults, storage keys. Imported
  by both the browser bundle and the server, so one edit updates both.
- **`server/config.ts`** — server-only settings: port/host, DB pool defaults,
  session TTL/cookie, scrypt parameters, login lockout, rate limits, caches,
  security headers/CSP, TMDB upstream, AI provider/model, mail provider.
  Deployment secrets still come from env (see below) — never hardcode them.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | PostgreSQL connection string |
| `PORT` | host-set | HTTP port (default `3000` locally; hosts inject it) |
| `PG_POOL_MAX` | – | Pool size per process (default 10) |
| `DATABASE_SSL` / `DATABASE_SSL_REJECT_UNAUTHORIZED` | prod | TLS for managed Postgres (Neon: `true`) |
| `TRUST_PROXY` | prod | Proxy hops for correct client IP (Render: `1`) |
| `COOKIE_SECURE` | prod | Force `Secure` session cookie (`true`) |
| `AI_PROVIDER` / `AI_API_KEY` / `AI_MODEL` / `AI_BASE_URL` | optional | AI Copilot provider (Gemini default, Groq/OpenAI-compatible supported) |
| `TMDB_API_KEY` (or `TMDB_ACCESS_TOKEN`) | optional | TMDB v3 key (or v4 bearer token) for live search/posters |
| `MAIL_OTP_REQUIRED` | optional | `true` enables email OTP at signup |
| `MAIL_PROVIDER` / `MAIL_API_KEY` / `MAIL_FROM` | when OTP on | Resend delivery (`RESEND_API_KEY` also accepted) |
| `EMAIL_OTP_SECRET` | when OTP on | HMAC secret for OTP codes — long random string, keep private |
| `TEST_DATABASE_URL` | tests only | Disposable `*_test` database for `test:integration` |

Full annotated list: [`.env.example`](./.env.example).

---

## Database

PostgreSQL is the system of record. Migrations are plain SQL files applied
in order by an advisory-locked runner (`npm run db:migrate`):

| Migration | Contents |
|---|---|
| `001_initial.sql` | `users`, `sessions`, `user_workspaces`, `reviews` + indexes/FKs |
| `002_email_otps.sql` | `email_otps` (HMAC code, attempts, expiry, consumed-at) |
| `003_movie_domain.sql` | Pivot to movies: `reviews.anime_id → movie_id`, fresh library reset |

| Table | Notes |
|---|---|
| `users` | id, name, unique `lower(email)`, scrypt hash + salt — never plaintext |
| `sessions` | SHA-256 token hash + expiry; logout deletes the row |
| `user_workspaces` | One JSONB aggregate per user (library, custom lists, taste profile) + `version` for optimistic concurrency |
| `reviews` | Author derived from session; `author_id ON DELETE SET NULL` |
| `email_otps` | Pending signup codes (HMAC only, single-use) |

---

## API reference

Public (allowlist only):

| Route | Purpose |
|---|---|
| `GET /api/health` | Liveness (`{status:"ok"}` anonymous; telemetry when signed in) |
| `GET /api/auth/otp-status` | Whether email OTP is enabled |
| `POST /api/auth/register/request-otp` | Send a signup verification code |
| `POST /api/auth/register` | Create account (+ workspace + session atomically) |
| `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me` | Session lifecycle |

Authenticated (everything else — default-deny):

| Route | Purpose |
|---|---|
| `GET /api/library` · `PUT /api/library` | Read/write workspace with `version` check (`409` on stale) |
| `GET /api/reviews?movieId=` · `POST /api/reviews` | List / post reviews (author from session only) |
| `GET /api/movies/search?q=&genre=` | TMDB live search with curated fallback (cached) |
| `POST /api/movies/posters` | Batch TMDB poster/backdrop hydration |
| `POST /api/ai/plan` | TastePilot watch plan |
| `POST /api/ai/taste-dna` | Taste DNA personality card |
| `POST /api/ai/briefing` | Spoiler-light briefing for a saved title |
| `POST /api/auth/delete-account` | Delete own account (password re-entry required) |

---

## Available scripts

| Script | What it does |
|---|---|
| `npm run dev` | Dev server with Vite middleware on `:3000` |
| `npm run build` | Production frontend build into `dist/` |
| `npm start` | Production server (`tsx server.ts --prod`) |
| `npm run typecheck` / `npm run lint` | `tsc --noEmit` |
| `npm test` | Unit tests (validation + recommender) |
| `npm run test:integration` | Build + spawn the real server against a disposable test DB (81 checks: auth, OTP, workspace versioning, reviews, AI stubs, delete-account, restart persistence) |
| `npm run db:migrate` / `db:seed` / `db:setup` | Migrations, editorial seed reviews, both |
| `npm run clean` | Remove `dist/` build output |

---

## Testing

```powershell
npm test                          # 19 unit tests
npm run test:integration          # needs TEST_DATABASE_URL (name must contain "test")
```

The integration suite uses a **real PostgreSQL** (never mocks): it wipes the
test DB, applies migrations twice, seeds twice, spawns the production
server, and exercises registration/OTP (with a stub mail provider), cookie
flags, hashed-token/OTP storage, workspace optimistic concurrency, review
authorship, cross-origin blocking, the AI endpoints (stub provider), session
expiry, logout, account deletion — then **restarts the server** and proves
sessions, workspaces and reviews survived.

---

## Deployment (Render + Neon)

The app is a single Node process + PostgreSQL, which maps cleanly to free
tiers:

1. **Neon** — create a free Postgres project; copy the **direct**
   (non-pooler) connection string.
2. **Migrate once** from your machine with that URL in a temporary env:
   ```powershell
   $env:DATABASE_URL = '<neon-direct-url>'
   $env:DATABASE_SSL = 'true'
   npm run db:migrate
   npm run db:seed
   Remove-Item Env:DATABASE_URL, Env:DATABASE_SSL
   ```
3. **Render** — New Web Service from this repo:
   - Build: `npm ci --include=dev && npm run build`
   - Start: `npm start`
   - Health check path: `/api/health`
   - Env: `DATABASE_URL` (Neon direct), `DATABASE_SSL=true`,
     `COOKIE_SECURE=true`, `TRUST_PROXY=1`, `PG_POOL_MAX=5`, plus
     `AI_API_KEY`, `TMDB_API_KEY`, and the mail/OTP vars if enabled.
     Do **not** set `PORT` — Render provides it.
4. Verify `/api/health`, register, save a movie, reload, log out/in —
   data persists in Neon across Render restarts.

Free-tier notes: Render free services sleep after idle (first hit is slow);
run a **single instance** — rate limits/caches are per-process by design in
this phase. See [`DECISION.md`](./DECISION.md) for the Phase-2 Redis path.

---

## Security model

- Passwords: async **scrypt** + per-user salt, timing-safe verification,
  dummy hashing for unknown emails; login lockouts scoped per IP+email
- Sessions: 256-bit random tokens, **SHA-256 hashes at rest**, HttpOnly +
  SameSite=Lax (+Secure in prod) cookies, immediate revocation on logout/delete
- Signup OTP codes: **HMAC-signed** with a server secret, single-use,
  expiring, attempt-limited — never stored in plaintext
- Default-deny middleware: new `/api` routes are private until allowlisted
- Same-origin check on mutations, strict CSP/security headers, `no-store`
  API caching, 100kb JSON limit, parameterized SQL everywhere
- Input is sanitized/bounded at the API boundary *and* backed by DB
  constraints (uniqueness, ranges, FK cascades)

---

## Troubleshooting

| Symptom | Fix |
|---|---|
| `EADDRINUSE … 0.0.0.0:3000` | An old server is still running. Stop the process listening on 3000 first, then start again. |
| `DATABASE_URL is not set` | Copy `.env.example` → `.env` and set a real `DATABASE_URL`; restart the server (env is read at startup). |
| AI buttons error / `503` | `AI_API_KEY` missing or provider/model wrong — check server env and restart. The app falls back to the built-in recommender meanwhile. |
| OTP email `400` from provider | Mail key invalid, or sender domain unverified. For testing, the shared Resend sender only delivers to your account email; verify your domain for real users. |
| TMDB search/posters empty | `TMDB_API_KEY` unset (curated fallback is active). Set the key and restart. Model/key 404s usually mean a retired model name — update the env value. |
| Changed `.env` but nothing happened | Restart the server — env values are loaded once at startup. |
| `npm start` shows old UI | Hard-refresh the browser (Ctrl+F5) so the new bundle is fetched. |

---

## Project docs

- [`DECISION.md`](./DECISION.md) — architecture decision record: every major
  choice, alternatives rejected, and why (schema, sessions, JSONB workspace,
  optimistic concurrency, validation, hosting shape)
- [`FLOW.md`](./FLOW.md) — full request/data-flow atlas with diagrams,
  threat model, testing architecture and scaling evolution

## Roadmap

- Public shareable Taste DNA links and friend compatibility
- Group Watch: room codes to find a movie everyone in the group likes
- Episode-level/arc mood intelligence as richer metadata becomes available
- Redis-backed shared rate limits/caches for multi-instance serving, then
  a paid always-on deployment tier

---

*Kaze Movies — explainable movie taste intelligence. Built with React,
Express, PostgreSQL, TMDB and (optionally) Gemini/Groq + Resend.*
