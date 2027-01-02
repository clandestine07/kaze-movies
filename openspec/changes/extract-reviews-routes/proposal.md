# Proposal

## Why

`server.ts` is a large composition file that mixes app setup, middleware, auth, library sync, AI, reviews, and TMDB proxy logic. Extracting the reviews group first proves an incremental route-module pattern on an isolated slice before tackling the security-critical auth foundation and other route groups.

## What Changes

- Extract shared HTTP middleware helpers (`asyncHandler` and `createRateLimiter`) into `server/http.ts`.
- Extract the review row type, row mapper, review rate limiter, and `GET`/`POST /api/reviews` handlers into `server/routes/reviews.ts` as a mounted router.
- Update `server.ts` to mount the reviews router in the same middleware position and remove the moved review code and unused imports.
- Preserve API paths, request/response shapes, status codes, validation, rate-limit behavior, authentication requirements, and database behavior unchanged.

## Capabilities

### New Capabilities

None. This is a behavior-preserving refactor with no spec-level behavior changes; the change opts out of specs via `skip_specs: true`.

### Modified Capabilities

None.

## Impact

- `server.ts`
- New `server/http.ts`
- New `server/routes/reviews.ts`
- No changes to client code, API contracts, database schema, migrations, or dependencies. Existing integration tests cover the review flows.
