# Public Taste Compare Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a public, no-signup taste comparison link: pick 3–5 favorite films, share `/compare/<ids>`, let a friend pick theirs, and show a compatibility score, shared ground, and films both would love — with a one-click save to their taste profile.

**Architecture:** Add a `/compare` route family to the existing History API router, a pure scoring engine in `src/utils/compare.ts` built on `recommendForProfile`, and presentational components (`ComparePicker`, `CompareResult`, `CompareShareLink`, `CompareView`) wired into `GuestShell` and `Workspace` in `src/App.tsx`. Sign-in handoff carries the visitor's picks in `?you=<ids>&save=1`; the signed-in workspace merges them into the taste profile via `mergeFavoritePicks` and existing debounced cloud sync. No server, database, or dependency changes.

**Tech Stack:** React 19, TypeScript, Tailwind v4 tokens, lucide-react, Node `tsx --test` unit tests, CDP browser audit scripts.

**Spec:** `docs/superpowers/specs/2027-01-02-public-taste-compare-design.md`

---

### Task 1: Compare config, routing, and route tests

**Files:**
- Modify: `src/config/app.config.ts`
- Modify: `src/utils/routing.ts`
- Modify: `src/utils/routing.test.ts`
- Modify: `src/types/movie.ts` (`AppView` adds `'compare'`)

**Interfaces:**
- Produces: `COMPARE_CONFIG = { minFavorites: 3, maxFavorites: 5, bothLoveLimit: 4 } as const`
- Produces: `Route` gains `{ view: 'compare'; ids: string[]; you: string[]; save: boolean }`
- Produces: `parseRoute` / `routeToPath` / `routeFromPath` / `routeNavView` support Compare. `routeNavView` returns `null` for Compare.
- Produces: `AppView = 'discover' | 'browse' | 'compare' | 'forYou' | 'library' | 'tasteDna'`

- [ ] **Step 1: Write failing routing tests** in `src/utils/routing.test.ts`:
  - `/compare` → `{ view: 'compare', ids: [], you: [], save: false }`; `/compare/` canonicalizes to the same route.
  - `/compare/interstellar,parasite,inception` → ordered ids; `%2C` separators decode to the same ids; duplicates removed; 6 ids capped at 5.
  - `/compare/interstellar,parasite,inception?you=whiplash,past-lives,the-holdovers&save=1` → `you` list and `save: true`; `save=0` false; invalid query ids dropped.
  - Unknown but slug-valid `/compare/made-up-film` stays as `ids: ['made-up-film']`.
  - Malformed paths (`/compare/a/b`, `/compare/Bad_ID`, `/compare/a,,b`) fall back to `{ view: 'discover' }`.
  - `routeToPath` round-trips create, invite, and handoff routes, and `routeNavView` returns `null` for Compare.
  - `safeNextPath('/compare/interstellar,parasite,inception?you=whiplash,past-lives,the-holdovers&save=1')` returns the path.
- [ ] **Step 2: Run `npm.cmd test`** and confirm the new routing tests fail before implementation.
- [ ] **Step 3: Implement** `COMPARE_CONFIG`, `AppView` addition, and routing helpers (`isCompareId`, path/query ID list parsing) in `src/utils/routing.ts`. Update the canonical-route comment. Keep query parsing forgiving (drop malformed ids) and path parsing strict (malformed → Discover). Cap and dedupe at `COMPARE_CONFIG.maxFavorites`; max id length 64; slug regex `/^[a-z0-9]+(?:-[a-z0-9]+)*$/i`.
- [ ] **Step 4: Run `npm.cmd run typecheck` and `npm.cmd test`** — expect routing tests pass; `AppView` consumers still typecheck because no exhaustive switch needs a new branch except `viewRoute` (which defaults to Discover until Task 6).
- [ ] **Step 5: Commit** `feat(routing): add public compare routes and config` including the design doc and plan.

---

### Task 2: Pure comparison engine

**Files:**
- Create: `src/utils/compare.ts`
- Create: `src/utils/compare.test.ts`
- Modify: `package.json` (`test` script adds `src/utils/compare.test.ts`)

**Interfaces:**
```ts
export interface CompareBreakdown {
  stories: number;
  tone: number;
  pacing: number;
  sharedFavorites: number;
}
export interface TasteComparison {
  score: number;
  headline: string;
  summary: string;
  breakdown: CompareBreakdown;
  sharedFilms: Movie[];
  sharedGenres: string[];
  sharedThemes: string[];
  sharedMoods: MoodKey[];
  reasons: string[];
  differenceNote: string;
  leftProfile: TasteProfile;
  rightProfile: TasteProfile;
  bothWouldLove: RecommendationResult[];
}
export function resolveCompareFavorites(catalog: Movie[], ids: string[]): Movie[];
export function buildCompareProfile(catalog: Movie[], ids: string[]): TasteProfile | null;
export function mergeFavoritePicks(existingIds: string[], pickIds: string[]): string[];
export function computeTasteCompare(catalog: Movie[], leftIds: string[], rightIds: string[]): TasteComparison | null;
```
- Consumes: `filterTasteReadyCatalog`, `recommendForProfile` from `./recommender`; `MOODS` from `../data/collections`; `COMPARE_CONFIG`, `TASTE_PROFILE_CONFIG` from `../config/app.config`.

- [ ] **Step 1: Write failing unit tests** in `src/utils/compare.test.ts`:
  - `resolveCompareFavorites` keeps catalog order? No — keeps **caller order**, drops unknown/duplicate/live (`isLiveResult`) titles, caps at 5.
  - `buildCompareProfile` averages axes rounded to 2 decimals, sets favorite ids to resolved picks, empty exclusions, `maxRuntimeMin: null`, `calibratedAt: null`; returns `null` with no valid films.
  - `mergeFavoritePicks` puts picks first (deduped), then existing favorites, capped at 6 (`favoriteMovieIdsMaxLength`), never drops a picked film.
  - `computeTasteCompare` returns `null` when either side has fewer than 3 valid films (or only unknown/live ids).
  - Identical pick sets score `100`, breakdown all `100`, headline `"Same wavelength"`, all picks in `sharedFilms`.
  - Swapping sides keeps score, headline, breakdown, shared genres/themes/moods, shared film set, and both-would-love titles/totals identical.
  - Shared favorites matches Jaccard percentage (e.g. 3 vs 3 sets sharing 1 → `20`).
  - Breakdown values are integers 0–100; score sits in 0–100; headline matches score bands (`>=90`, `>=75`, `>=55`, else).
  - Summary names up to two shared genres when present and names shared wavelength; when genre vocabularies do not overlap, summary says so and still names the wavelength.
  - Reasons cover shared film/genre/theme/mood lines and stay ≤ 4; `differenceNote` names the biggest axis split when any axis differs ≥ 0.18 and is symmetric; identical picks get the no-big-splits line.
  - `bothWouldLove`: ≤ 4 results, excludes every film picked by either side, sorted by combined total desc then lower side score desc then catalog score desc; each `match.reasons` has one combined reason; excludes live catalog entries.
- [ ] **Step 2: Add `src/utils/compare.test.ts` to the `package.json` `test` script and run `npm.cmd test`** — confirm failures before implementation.
- [ ] **Step 3: Implement `src/utils/compare.ts`** per the design:
  - Stories = mean cosine similarity of genre/theme/mood count vectors; Tone = `1 - (|tone diff|*0.6 + |style diff|*0.4)`; Pacing = `1 - (|pacing diff|*0.65 + |scale diff|*0.35)`; Shared favorites = Jaccard of id sets.
  - Score = `Math.round((stories*0.38 + tone*0.25 + pacing*0.22 + shared*0.15) * 100)`, clamped.
  - Shared vocab sorted by combined frequency desc then alphabetically; shared moods in `MOODS` order.
  - Both-would-love: for each unpicked taste-ready candidate, run `recommendForProfile([candidate], profile, {}, { limit: 1 })` for each side, average totals and breakdown fields, combine reason (`Hits <Genres> for both of you.` / `Shares <Themes> themes you both like.` / `Sits right between both of your tastes.`), sort, take 4.
- [ ] **Step 4: Run `npm.cmd run typecheck` and `npm.cmd test`** — all pass.
- [ ] **Step 5: Commit** `feat(compare): add explainable taste comparison engine`.

---

### Task 3: Clipboard helper, share link, and picker

**Files:**
- Create: `src/utils/clipboard.ts`
- Create: `src/components/CompareShareLink.tsx`
- Create: `src/components/ComparePicker.tsx`

**Interfaces:**
- `copyTextToClipboard(text: string): Promise<boolean>` — tries `navigator.clipboard.writeText`, falls back to temporary textarea + `document.execCommand('copy')`, never throws.
- `CompareShareLink({ ids, label, buttonLabel, alwaysShowInput = false }: { ids: string[]; label: string; buttonLabel: string; alwaysShowInput?: boolean })` — derives URL from `window.location.origin + routeToPath({ view: 'compare', ids, you: [], save: false })`; read-only input (`useId`), Copy button; success feedback `Copied!` for 2500ms; failure shows `role="alert"` message and forces the read-only input visible/selectable; state resets when the link changes; timers cleaned up.
- `ComparePicker({ catalog, selectedIds, onToggle }: { catalog: Movie[]; selectedIds: string[]; onToggle: (movieId: string) => void })`.

- [ ] **Step 1: Build `copyTextToClipboard`** (no test harness for DOM; verified in browser audit).
- [ ] **Step 2: Build `CompareShareLink`** with `Copy`/`Check` lucide icons, `min-h-11` button, `bg-black/10`/`dark:bg-white/10` input border tokens, and `aria-live` copied feedback.
- [ ] **Step 3: Build `ComparePicker`**:
  - Search field (`Search` icon, sr-only label) filtering with `matchesCatalogQuery`.
  - `aria-live="polite"` status: `Pick 3–5 films you love.` (0) → `N of 5 picked` → `5 of 5 picked — remove one to swap.`
  - Selected chips as `min-h-11` buttons with title + `X` icon, removing on click.
  - Poster grid `grid-cols-2 sm:grid-cols-3 lg:grid-cols-5`, 2:3 `PosterArt`, order badge 1–5 on selected posters, `aria-pressed`, accent border/ring selected state, `disabled` on unselected tiles at 5 picks, selected tiles still clickable to remove, buttons only. No-results line `No films match that search.` Include title/year text.
- [ ] **Step 4: Run `npm.cmd run typecheck`** — components compile.
- [ ] **Step 5: Commit** `feat(compare): add picker and share link components`.

---

### Task 4: Result view

**Files:**
- Create: `src/components/CompareResult.tsx`

**Interfaces:**
```ts
interface CompareResultProps {
  inviterIds: string[];
  yourIds: string[];
  result: TasteComparison;
  isSignedIn: boolean;
  tasteProfile: TasteProfile;
  onSelectMovie: (movie: Movie) => void;
  onSaveTasteProfile?: (pickIds: string[]) => void;
  onSignInFor?: (nextPath: string) => void;
  onNavigate: (view: AppView) => void;
  onChangePicks: () => void;
}
```
- Consumes: `Route` / `routeToPath` for sign-in `next` (`{ view: 'compare', ids: inviterIds, you: yourIds, save: true }`) and share link; `CompareShareLink`; `PosterArt`.

- [ ] **Step 1: Implement result layout** with the approved visual system:
  - On mount focus `h2#compare-result-heading` ("Your film twin score") with `preventScroll` and `scrollIntoView({ behavior: 'smooth', block: 'start' })`; `scroll-mt-20`.
  - Score hero: huge `NN%`, headline, summary.
  - Four labelled bars (Stories, Tone, Pacing, Shared favorites) with numeric values and `aria-hidden` bar tracks/fills, all `bg-accent`.
  - Shared-ground reasons list (Check icons) and `Where you differ` callout with accent left border; `You both picked` mini poster buttons when `sharedFilms` is non-empty.
  - `Films both of you would love` section: poster cards (2/3), flat `bg-black/70` `% match` strip, title/year buttons, combined reason, up to 4; empty-state copy if zero.
  - `Change picks` secondary button.
  - Action panel:
    - Guest: primary `Save your taste profile` → `onSignInFor(routeToPath(...save: true))`.
    - Signed-in when every pick is in `tasteProfile.favoriteMovieIds`: status `Saved to your taste profile.` + `Open For You` → `onNavigate('forYou')`.
    - Otherwise signed-in: primary `Save to my taste profile` → `onSaveTasteProfile(yourIds)`.
    - `Invite the next friend` column with `CompareShareLink` button label `Copy my compare link`, input shown on copy failure.
- [ ] **Step 2: Run `npm.cmd run typecheck`**.
- [ ] **Step 3: Commit** `feat(compare): add comparison result view`.

---

### Task 5: Compare view orchestration

**Files:**
- Create: `src/components/CompareView.tsx`

**Interfaces:**
```ts
interface CompareViewProps {
  catalog: Movie[];
  route: Extract<Route, { view: 'compare' }>;
  isSignedIn: boolean;
  tasteProfile: TasteProfile;
  onSelectMovie: (movie: Movie) => void;
  onSaveTasteProfile?: (pickIds: string[]) => void;
  onReplaceRoute?: (next: Route) => void;
  onSignInFor?: (nextPath: string) => void;
  onNavigate: (view: AppView) => void;
}
```
- Consumes: `filterTasteReadyCatalog`, `resolveCompareFavorites`, `computeTasteCompare`, `matchesCatalogQuery`, `ComparePicker`, `CompareResult`, `COMPARE_CONFIG`.

- [ ] **Step 1: Implement state and modes**:
  - `tasteCatalog = useMemo(() => filterTasteReadyCatalog(catalog), [catalog])`.
  - `selectedIds` lazy initializer, once per mount: guest → `[]`; signed-in with ≥3 valid `route.you` picks → those; otherwise valid `tasteProfile.favoriteMovieIds` capped at 5.
  - `handoffDoneRef` effect: signed-in + `route.save` + ≥3 valid `you` picks → call `onSaveTasteProfile(youIds)` once, then `onReplaceRoute({ view: 'compare', ids: route.ids, you: [], save: false })`. Guard prevents loops across rerenders/route cleanup.
  - Create mode (`route.ids.length === 0`): eyebrow `Taste Compare`, h1 `Find your film twin`, explanation, picker; below 3 picks show `Pick N more film(s) to unlock your compare link.`; at 3–5 show `CompareShareLink` (`ids={selectedIds}`, `label="Your compare link"`, `buttonLabel="Copy link"`, `alwaysShowInput`).
  - Incomplete invite (`route.ids` non-empty, resolved valid films < 3): friendly panel `This compare link is incomplete`, explanation, `Start a new compare` → `onNavigate('compare')`.
  - Valid invite: h1 `Are you film twins?`, invite copy, `Their picks` poster rail (scrollable buttons open film details via `onSelectMovie`), then picker phase or result phase.
  - Picker phase: `Pick your favorites` heading (id/tabIndex for focus), picker, action row with helper (`Pick N more film(s) to see your match.` / ready copy) and `See our match` button disabled below 3; clicking sets `showResult`.
  - Result phase: `computeTasteCompare(tasteCatalog, inviterIds, selectedIds)`; render `CompareResult` with `onChangePicks={() => { setShowResult(false); focus picker heading after paint }}`.
  - Toggling a pick removes if selected; otherwise adds only when below 5; clear `showResult` only when returning via Change picks.
- [ ] **Step 2: Run `npm.cmd run typecheck`**.
- [ ] **Step 3: Commit** `feat(compare): add public compare view`.

---

### Task 6: App wiring, auth handoff, and entry points

**Files:**
- Modify: `src/App.tsx`
- Modify: `src/components/AuthGate.tsx`
- Modify: `src/components/DiscoverView.tsx`
- Modify: `src/components/Footer.tsx`

**Interfaces:**
- `App.viewRoute('compare')` → `{ view: 'compare', ids: [], you: [], save: false }`.
- `Workspace.handleSaveComparePicks(pickIds: string[])` resolves valid picks, updates `tasteProfile.favoriteMovieIds` with `mergeFavoritePicks`, notifies `Saved N film(s) to your taste profile.`.
- `AuthGate.describeNext`: `/compare` with `save=1` → `Sign in to save the films you picked.`; otherwise `/compare...` → `Sign in to keep comparing films.`

- [ ] **Step 1: Wire `GuestShell`** CompareView:
  - `catalog={CATALOG}`, `route={contentRoute}`, `isSignedIn={false}`, `tasteProfile={DEFAULT_TASTE_PROFILE}`, `key={contentRoute.ids.join(',')}`, `onSelectMovie={openFilm}`, `onSignInFor={(next) => navigate({ view: 'signin', next: safeNextPath(next) })}`, `onNavigate={navigateToView}`.
  - Compare is public: do not add it to the protected redirect effect.
- [ ] **Step 2: Wire `Workspace`**:
  - `handleSaveComparePicks` as above using `setTasteProfile` + `notify` (existing debounced sync persists).
  - Render CompareView with `catalog={tasteCatalog}`, `tasteProfile` (saved profile, not effective), `isSignedIn`, `key={contentRoute.ids.join(',')}`, `onSelectMovie={openFilm}`, `onSaveTasteProfile={handleSaveComparePicks}`, `onReplaceRoute={(next) => navigate(next, { replace: true })}`, `onNavigate={navigateToView}`.
  - Import `mergeFavoritePicks`, `resolveCompareFavorites`, and `CompareView`.
- [ ] **Step 3: Update `viewRoute`** for `'compare'`.
- [ ] **Step 4: Shared-ground copy** in `AuthGate`.
- [ ] **Step 5: Add Discover invite band** after the Mood shelves section: border-y band, eyebrow `Taste Compare`, h2 `Find your film twin`, one-line explanation, `Compare with a friend` button with lucide `Users` calling `onNavigate('compare')`.
- [ ] **Step 6: Add Footer `Compare` link** to guest and signed-in lists using `routeToPath({ view: 'compare', ids: [], you: [], save: false })`; keep TopBar four primary tabs untouched.
- [ ] **Step 7: Run `npm.cmd run typecheck` and `npm.cmd test`** — all pass.
- [ ] **Step 8: Commit** `feat(compare): wire public compare flow and entry points`.

---

### Task 7: Verification, browser audit, and report

**Files:**
- Create (temp): `C:\Users\abhim\AppData\Local\Temp\opencode\kaze-compare-audit.mjs`
- Modify: `.unslop-anything/visits/2027-01-01-2002-full-app.md` (untracked local audit report; never commit `.unslop-anything/` or `docs/devops/`)

- [ ] **Step 1: Static checks:** `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run test:integration`, and unslop detector (`node .../detect.mjs` per `.unslop-anything/detector.json` setup) on `src index.html` — expect 0 findings and all tests passing.
- [ ] **Step 2: Restart dev server on port 3000** (current background dev server may hot-reload; verify health + rebuilt page).
- [ ] **Step 3: Focused CDP browser audit** against `http://localhost:3000`:
  - Guest `/compare`: initial status, 3 picks unlock link, 5 cap disables unselected tiles, selected remove, link path `/compare/<ids>`, Copy feedback or error input, no console errors.
  - Guest invite `/compare/interstellar,parasite,inception`: Their picks rail, pick 3, `See our match`, score headline/bars/reasons/both-love cards exclude picks, film modal open/close preserves picks, `Change picks` returns.
  - Guest save CTA → `/signin?next=...` and AuthGate hint `Sign in to save the films you picked.`
  - Sign in with review account (`kaze.review.20270101@gmail.com` / `Vermilion!Harbor42`), handoff auto-saves once, URL cleans `you`/`save`, profile update persists (verify after reload or API), saved status + Open For You, copy own link.
  - Signed-in `/compare` prefills from profile (3–5 ids); save button updates profile; prefill works after refresh.
  - Invalid/incomplete `/compare/parasite,inception` shows incomplete panel; malformed `/compare/a/b` redirects to Discover.
  - Desktop + 390px + 320px, dark + light: no horizontal overflow, no clipped controls, contrast check; screenshots under `.unslop-anything/evidence/2027-01-02-compare/`.
- [ ] **Step 4: Update audit report** with the Compare change (entry points, flow, verification evidence, any deferred items).
- [ ] **Step 5: Merge to local `main`** with `--no-edit` only after all checks pass; leave `main` unpushed unless the user asks. Confirm `.unslop-anything/` and `docs/devops/` stay untracked.

---

## Self-review checklist

- [ ] Every spec requirement has a task: public create/invite routes, 3–5 picks, compatibility + explanation + both-would-love, save prompt, copy own link, signed-in prefill, guest sign-in handoff, incomplete link, Discover/Footer entry points, four nav tabs untouched, no server/db/deps.
- [ ] Types and names match across tasks (`TasteComparison`, `CompareResultProps`, `CompareViewProps`, `COMPARE_CONFIG`).
- [ ] Tests cover pure engine and routing; browser audit covers component/flow behavior.
- [ ] No secrets read, no private/untracked folders committed, no commit directly on `main`.
