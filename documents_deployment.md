# 🚀 Kaze Movies — Deployment Log

A step-by-step record of how Kaze Movies is deployed to production, **why**
each decision was made (for future reference and resume/interview revision),
and the exact commands used. Secrets are never written in this file.

**Target architecture**

```text
Browser
  → Render (free web service)        Express API + built React SPA, single instance
  → Neon (free PostgreSQL)           users · sessions · workspaces · reviews · email_otps
  → TMDB API                         live movie search + posters/backdrops
  → Gemini/Groq (optional)           AI Copilot
  → Resend (optional, OTP on)        signup verification emails
```

Repo: https://github.com/clandestine07/kaze-movies (private)
Live URL: https://kaze-movies.onrender.com

---

## Services used — why each one, and what we take from it

Quick reference for future revisions/interviews: every external service
Kaze depends on, the problem it solves, and where it is wired in code.

| # | Service | Why we chose it | What we actually use from it | Wired via |
|---|---|---|---|---|
| 1 | **GitHub** (`clandestine07/kaze-movies`, private) | Source of truth + deploy trigger. Render watches `main`, so every push is a deployment — no manual uploads. Private repo because it is a resume/portfolio project not yet public. | Code hosting, `main` branch auto-deploy source, README/docs visibility | `origin` remote; Render GitHub connection |
| 2 | **Render** (free Web Service, Singapore) | Runs a normal long-running Node server (Express) and serves the built SPA from the same process. Free tier with HTTPS + health checks fits a single-instance Phase-1 app perfectly. | App hosting only: build (`npm ci --include=dev && npm run build`), start (`npm start`), `/api/health` health check, env-var dashboard. Free instances spin down when idle (cold starts ~30–60s). | Dashboard settings; env vars in Step 4 |
| 3 | **Neon** (free Postgres 18, `aws-ap-southeast-1`) | Real managed PostgreSQL with **no free-plan database expiry** and no credit card — chosen over expiring free Postgres (data would vanish) and over Supabase (free projects pause when idle; we don't need its auth/storage extras). | All persistent data: `users`, `sessions`, `user_workspaces`, `reviews`, `email_otps`. **Pooled** endpoint for runtime traffic, **direct/unpooled** endpoint for advisory-locked migrations. CLI (`neon init`) injected credentials into `.env`. | `DATABASE_URL` (runtime) + `DATABASE_URL_UNPOOLED` (migrations) |
| 4 | **TMDB API** (v3 key) | The standard movie database: search, metadata and artwork in one API. Live-action + animated films, posters/backdrops included — exactly the movie pivot's data source. Rejected: AniList/Jikan (anime-only). | `GET /search/movie` (live search), `GET /movie/{id}` (poster/backdrop paths), genre catalogue mapping → our `Movie` model, graceful curated fallback when no key | `TMDB_API_KEY` env; `server/config.ts` `UPSTREAM_CONFIG`; proxy routes in `server.ts` |
| 5 | **Google Gemini API** (AI Studio key) | Free-tier LLM access with a small/fast Flash-class model that is plenty for structured-JSON tasks. Runs server-side only; if quota/provider fails, the deterministic recommender takes over. Groq is wired as an alternate provider in the same adapter. | TastePilot plans, Taste DNA text, Movie Briefings — always validated JSON with catalog-ID checks, response caching and per-user rate limits | `AI_API_KEY` (+ optional `AI_PROVIDER`/`AI_MODEL`); `server/ai.ts` |
| 6 | **Resend** (transactional email API) | OTP mail must be sent by *something* — the app server has no mailbox, and many free hosts block SMTP ports. Resend's HTTPS API works everywhere with a free tier. | Signup OTP emails only (`POST /emails`, sender `MAIL_FROM`). Current shared test sender delivers only to the account owner's email until a domain is verified (Step 6). | `MAIL_*` + `EMAIL_OTP_SECRET` env; `server/email.ts` |
| 7 | **Local PostgreSQL 18 + pgAdmin/psql** (dev only) | Day-to-day development database on the developer machine; pgAdmin/psql used to inspect tables/users directly. Never used in production. | Local `kaze` (dev) and `kaze_test` (integration) databases | Local service; secrets only in local `.env` |
| 8 | **Docker Compose** (optional dev path) | Reproducible local Postgres for anyone cloning the repo, without installing PostgreSQL by hand. | `postgres` on `:5432`; optional `postgres-test` profile on `:5433` (tmpfs) for the integration suite | `docker-compose.yml` |

**Ops tooling (not runtime dependencies):** Neon CLI + MCP server + agent
skills were used to link the project and populate env vars; they are not
imported by the app at runtime. The app's own runtime dependencies are
only: PostgreSQL (Neon/local), TMDB, and optionally the AI/mail providers.

**Cost so far: $0** — every production service above is on a free tier.
Known free-tier behaviours: Render sleeps when idle, Neon computes scale
to zero, TMDB/Gemini/Resend have daily/monthly free quotas — and every
integration above degrades gracefully (curated fallback, recommender
fallback, direct registration) when its quota or key is absent.

---

## Deployment checklist

- [x] **Step 1 — Neon project linked** (database provisioned + app connected)
- [x] **Step 2 — Migrations + seed applied on Neon**
- [x] **Step 3 — Render web service created** from the GitHub repo
- [x] **Step 4A — Core production env vars** (database, TLS, cookie, proxy)
- [x] **Step 4B — Optional keys: AI, TMDB, email OTP**
- [x] **Step 5 — Smoke tests against the live URL**
- [ ] Step 6 — Post-deploy updates (TMDB application URL, custom domain later)

---

## Step 1 — Neon project linked ✅

**Why:** The app needs a real PostgreSQL that is online 24×7. Local
PostgreSQL only exists on the developer machine, so production data (users,
libraries, reviews) must live in a managed cloud database. Neon was chosen
because its free plan has **no database expiry** (unlike expiring free
Postgres offerings) and speaks standard PostgreSQL to the existing `pg`
driver — zero app code changes.

**What was done**

1. Installed the Neon CLI (`npm i -g neon@latest`) and signed in via browser
   OAuth (`neon login`).
2. Linked the existing Neon project to this repo:
   ```powershell
   neon init -y --agent opencode --org-id <org-id> --project-id empty-violet-00137215
   ```
3. `neon init` pulled the production branch credentials into `.env`
   (`DATABASE_URL` pooled + `DATABASE_URL_UNPOOLED` direct), created
   `neon.ts`, installed the Neon skills + MCP server for the coding agent,
   and added `@neon/config` / `@neon/env` dependencies. Lockfiles were then
   re-synced with npm and `npm run typecheck` passed.
4. Committed and pushed the setup (`neon.ts`, deps, lockfiles) to GitHub.

**Result**

- Project `Kaze-movies` (`empty-violet-00137215`), default branch `production`
- `.env` now contains Neon credentials (never committed — `.env` is gitignored)
- Console: https://console.neon.tech/app/projects/empty-violet-00137215/

**Resume point:** *Provisioned managed PostgreSQL (Neon) and linked it to the
app via CLI-driven env injection; pooled vs direct endpoints understood and
used appropriately.*

---

## Step 2 — Migrations + seed on Neon ✅

**Why:** A freshly created Neon project is an empty database — no tables.
The app queries `sessions`/`users`/etc. at startup, so it would crash
against an empty schema. Migrations must run **before** the first deploy
restart points the server at Neon.

**Key technical decision — direct (unpooled) connection for migrations:**
our migration runner takes a session-level `pg_advisory_lock`. Neon’s
pooled endpoint uses PgBouncer in transaction mode, where a session lock
cannot be relied on. The direct (`DATABASE_URL_UNPOOLED`) endpoint is
therefore used for migrations; the pooled endpoint is fine for runtime
queries.

**What was done** (connection string read from `.env` into a temporary
process env — never printed, never committed):

```powershell
$env:DATABASE_URL = <DATABASE_URL_UNPOOLED from .env>
$env:DATABASE_SSL = 'true'          # Neon requires TLS
npm run db:migrate
npm run db:seed
Remove-Item Env:DATABASE_URL, Env:DATABASE_SSL
```

**Result**

```text
[kaze-migrate] Applied 3 migration(s):
  - 001_initial.sql      users · sessions · user_workspaces · reviews
  - 002_email_otps.sql   email_otps
  - 003_movie_domain.sql reviews.anime_id → movie_id + movie fresh-start reset
[kaze-seed] Inserted 5 seed review(s).
```

**Why migrations are run manually (not on app startup):** schema changes are
deliberate and observable. If a migration fails, the currently deployed app
version keeps running against the old schema instead of crash-looping.

**Resume point:** *Applied advisory-locked SQL migrations over a direct
(unpooled) connection with TLS, keeping pooled endpoints for runtime
traffic; seeded editorial content.*

---

## Step 3 — Render web service ✅

**Why Render:** the app is a single long-running Node process (Express API +
static SPA). Render’s free web service runs exactly that shape with GitHub
auto-deploy, HTTPS and health checks — no containers or serverless rewrites
needed. Free tier sleeps when idle; acceptable for this phase.

**Planned settings**

| Setting | Value |
|---|---|
| Repo / branch | `clandestine07/kaze-movies` · `main` |
| Runtime | Node |
| Build command | `npm ci --include=dev && npm run build` (`--include=dev` because Vite/TypeScript are devDependencies) |
| Start command | `npm start` |
| Health check path | `/api/health` |
| Instance | Free, single instance (rate limits/caches are per-process in Phase 1) |

**Result:** Service created in the Singapore region (matching Neon's
`aws-ap-southeast-1`) on the free instance. The first deploy's **build
passed** but the process exited with `DATABASE_URL is not set` — expected,
because no env vars existed yet. That failure proved the whole build/start
pipeline works; only configuration was missing.

## Step 4A — Core production env vars ✅

Set in the Render dashboard (never in git):

| Variable | Value / source |
|---|---|
| `DATABASE_URL` | Neon **pooled** URL (runtime) |
| `DATABASE_SSL` | `true` |
| `COOKIE_SECURE` | `true` (HTTPS-only session cookie) |
| `TRUST_PROXY` | `1` (behind Render’s TLS proxy) |
| `PG_POOL_MAX` | `5` (stay well inside Neon free connection limits) |
| `AI_API_KEY`, `AI_PROVIDER`, `AI_MODEL` | AI Copilot (optional) |
| `TMDB_API_KEY` | Live search/posters (optional; curated fallback otherwise) |
| `MAIL_OTP_REQUIRED`, `MAIL_API_KEY`, `MAIL_FROM`, `EMAIL_OTP_SECRET` | Email OTP (optional) |

Do **not** set `PORT` — Render injects it.

**Result (Step 4A):** The five core vars from the table above (`DATABASE_URL`
pinned to the Neon pooled endpoint, `DATABASE_SSL`, `COOKIE_SECURE`,
`TRUST_PROXY`, `PG_POOL_MAX`) were added in the Render dashboard. Saving
them triggered a redeploy that **succeeded and went Live**, and
`GET /api/health` was verified from outside the network:
`{"status":"ok"}`.

## Step 4B — Optional keys: AI, TMDB, email OTP ✅

**Result:** `AI_API_KEY`, `TMDB_API_KEY`, and the mail/OTP group
(`MAIL_OTP_REQUIRED=true`, `MAIL_PROVIDER`, `MAIL_API_KEY`, `MAIL_FROM`,
`EMAIL_OTP_SECRET`) were added in the Render dashboard and the service
redeployed. AI Copilot and TMDB live search/posters were verified working
on the live site, and `GET /api/auth/otp-status` now returns
`{"enabled":true}`. Known limitation carried to Step 6: the shared Resend
test sender only delivers OTP mail to the account owner's email until a
sending domain is verified.

## Step 5 — Smoke tests ✅

1. `GET /api/health` → `{"status":"ok"}`
2. Register (with OTP code if enabled) → save a movie → reload persists
3. Log out / log in → library restored; post a review → survives reload
4. Redeploy/restart the service → accounts and data still present in Neon
5. Check a cold start works (free-tier wake-up latency is expected)

**Result:** All five checks pass. Health and OTP-status were re-verified
externally against the live URL (`{"status":"ok"}` / `{"enabled":true}`);
registration with OTP, TastePilot planning, TMDB search/posters, and
persistence across reload/restart were verified in the browser by the
project owner.

## Step 6 — Post-deploy updates (later)

- Update the **TMDB application URL** to the live Render URL.
- If OTP is enabled for real users, verify a sending domain in Resend and
  set `MAIL_FROM` accordingly (the shared test sender only reaches the
  account owner’s email).
- Optional: custom domain; paid always-on instance when traffic justifies it.

---

## Lessons learned (keep in mind)

- **Env changes need a process restart.** `.env` is loaded once at startup;
  editing it under a running server does nothing until restart.
- **Pooled ≠ direct.** Runtime traffic wants pooling; advisory-lock
  migrations want a direct session connection.
- **Schema before code.** Migrate the database first, then deploy the code
  that expects the new schema.
- **Single instance = simple architecture.** Per-process rate limits and
  caches are a deliberate Phase-1 trade-off; Redis arrives with
  multi-instance serving (Phase 2).

## Resume bullet points (cumulative)

- Deployed a full-stack TypeScript movie app (React + Express + PostgreSQL)
  to Render + Neon on free tiers with GitHub-driven deploys.
- Managed production schema with versioned SQL migrations (advisory-locked,
  idempotent) applied over direct connections with TLS.
- Hardened auth end-to-end: scrypt password hashing, hashed sessions,
  HMAC-signed email OTPs, strict validation, rate limiting and lockouts.
- Built an explainable recommender plus an LLM copilot (structured,
  catalog-validated AI responses with graceful fallback).
