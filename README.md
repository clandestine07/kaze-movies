# 🎬 Kaze Movies 

A full-stack movie discovery app that combines a curated catalog with live
TMDB search, a personal watchlist/library, an explainable taste-matching
engine, and an AI copilot that plans your movie nights around your mood,
free time and viewing history.

**🌐 Live Demo:** https://kaze-movies.onrender.com  
*(Free tier sleeps when idle — the first load after a break can take 30–60 seconds to wake up.)*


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

Key design decisions (schema, sessions, JSONB workspace, optimistic
concurrency, validation, hosting shape) and request/data flows are documented
in internal architecture notes maintained locally by the project owner:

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



*Kaze Movies — explainable movie taste intelligence. Built with React,
Express, PostgreSQL, TMDB and (optionally) Gemini/Groq + Resend.*
