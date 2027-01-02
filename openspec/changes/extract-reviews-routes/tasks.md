# Tasks

## 1. Shared HTTP helpers

- [x] 1.1 Create `server/http.ts` and move `asyncHandler` and `createRateLimiter` out of `server.ts` unchanged; verify `server/http.ts` exports both helpers and `npm.cmd run typecheck` passes after updating `server.ts` to import them.
- [x] 1.2 Confirm `server.ts` has no remaining local definitions of `asyncHandler` or `createRateLimiter`; verify with a repository search and `npm.cmd run typecheck`.

## 2. Reviews router module

- [x] 2.1 Create `server/routes/reviews.ts` exporting an Express router factory that owns `ReviewRow`, `mapReviewRow`, the review limiter built from `RATE_LIMIT_CONFIG.review`, and the existing `GET`/`POST` review handlers with unchanged SQL, validation, status codes, and response shapes; verify `npm.cmd run typecheck` passes.
- [x] 2.2 Mount the reviews router in `server.ts` at `/api/reviews` in the exact position of the removed inline routes (after `requireAuth` and `jsonBody`, before TMDB routes and the `/api` 404 fallback); verify the route registration order is unchanged and `npm.cmd run typecheck` passes.
- [x] 2.3 Remove the moved review code and any imports in `server.ts` that are now unused (for example review-only types/validators only if no other route group uses them); verify no duplicate `/api/reviews` handlers remain and `npm.cmd run typecheck` passes.

## 3. Verification

- [x] 3.1 Run `npm.cmd test` and verify all existing unit tests pass.
- [x] 3.2 Run `npm.cmd run build` and verify the production build completes successfully.
- [x] 3.3 Run `npm.cmd run test:integration` and verify the integration suite passes, including review listing, creation, authorship, validation, rate limiting, and deletion flows.

## Workflow follow-up

- Review the diff to confirm only `server.ts`, `server/http.ts`, and `server/routes/reviews.ts` changed for this change, keeping unrelated working-tree changes untouched and unstaged.
- Archive the change after implementation and review; verify with `openspec status` and `openspec list`.
- Plan the auth/security foundation extraction as a separate follow-up OpenSpec change after this one lands.
