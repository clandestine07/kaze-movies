# Design

## Context

See proposal.md for motivation. `server.ts` currently defines `asyncHandler` and `createRateLimiter`, creates a `reviewLimiter`, defines the review row mapper, and registers `GET`/`POST /api/reviews` inline after the protected middleware boundary. Reviews are self-contained: their row type, mapper, limiter, and handlers are not used by other route groups in `server.ts`.

## Goals / Non-Goals

**Goals:**
- Establish a minimal route-module pattern that keeps Express middleware ordering explicit.
- Move reviews out of `server.ts` without altering request handling or SQL.
- Extract only the shared HTTP primitives required by the new route module.

**Non-Goals:**
- Extracting auth, security middleware, library, AI, or TMDB routes.
- Changing the middleware chain, rate-limit configuration, or response contracts.
- Adding new dependencies or test frameworks.

## Decisions

- **Create `server/http.ts` for `asyncHandler` and `createRateLimiter`.** Review routes and the remaining `server.ts` middleware both need these helpers. A shared module avoids a circular import between the route module and `server.ts`. Alternatives: pass both helpers into a route factory (noisier and temporary) or extract all middleware now (deferred to the auth/security change).
- **Export an Express Router from `server/routes/reviews.ts`.** The module owns `ReviewRow`, `mapReviewRow`, the review limiter, and the two handlers. `server.ts` mounts it with `app.use('/api/reviews', createReviewsRouter())` at the current review route location, after `requireAuth` and `jsonBody` and before TMDB routes and the `/api` 404 fallback. Alternative: register absolute paths directly on the app via a `registerReviewRoutes(app)` function; a Router keeps the route group self-contained and easier to move later.
- **Keep the review limiter with the reviews module.** Only reviews use the review bucket, so creating it inside `createReviewsRouter()` using the same `RATE_LIMIT_CONFIG.review` values removes review-specific construction from `server.ts`. The limiter is still created once per app startup.
- **Preserve SQL and validation calls verbatim.** `validateReviewPayload`, `getPool()`, `sanitizeTextInput`, and response shapes move unchanged. Existing integration tests remain the regression guard.

## Risks / Trade-offs

- [Mounting the router in the wrong middleware position could change auth/body parsing or path matching] → Mount it at the exact location of the removed inline routes, after `requireAuth` and `jsonBody`, before `/api` 404; verify with typecheck/build/integration tests.
- [Moving `Review` / `REVIEW_CONFIG` / `validateReviewPayload` imports could leave dangling references] → Remove only imports proven exclusive to reviews and run typecheck.
- [No new dedicated test file is added] → Existing integration tests cover GET/POST reviews, auth, authorship, and deletion paths; behavior is intentionally unchanged.

## Migration Plan

Behavior-preserving code refactor with no schema or data migration. Deploy with the normal build. Roll back by reverting the three-file change (`server.ts`, `server/http.ts`, `server/routes/reviews.ts`).
