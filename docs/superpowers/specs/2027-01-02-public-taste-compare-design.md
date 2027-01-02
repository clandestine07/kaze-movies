# Public Taste Compare — Design

Date: 2027-01-02
Status: Approved in conversation (user approved the taste-compare link approach and asked to plan and implement, 2027-01-02)

## Intent

Turn every taste comparison into a public invite. A shared link carries one
person's 3–5 favorite films. A friend opens it without an account, picks
their own 3–5 favorite films, and immediately sees a compatibility score,
a plain-English explanation, and films both of them would love. The result
prompts the visitor to save their taste profile and lets them copy their own
compare link so the next friend can compare against them.

It should feel like a film-first invitation, not a form, and it should make
Kaze's explainable matching engine tangible before anyone signs in.

## Constraints and non-goals

- No new dependencies, no server routes, no database migrations, no stored
  share links. Links carry only curated catalog film IDs.
- Taste scoring uses only the hand-curated, taste-ready catalog
  (`filterTasteReadyCatalog`). Live TMDB results have placeholder vectors and
  never appear in Compare.
- Every comparison is deterministic and symmetric: swapping the two sides
  produces the same score and the same both-would-love list.
- Existing signed-in data is never reset. Saving Compare picks merges them
  into the account's taste profile (`favoriteMovieIds`, max 6 server limit),
  keeping every picked film first.
- Visual system stays as approved: red `#e5484d` lines/fills via existing
  tokens inside `src/index.css`, no gradients, flat solid `bg-black/70`
  strips on artwork, single fallback poster style, Lucide-only icons,
  two-font stack, 44px targets, no horizontal overflow at 320px, visible
  focus outlines.
- Four primary navigation tabs stay unchanged. Compare is reachable from a
  Discover invite band, the footer, and direct links.
- `.env` and other secrets are never read or printed. `docs/devops/` and
  `.unslop-anything/` stay out of commits.

## Routes

| URL | Purpose |
|---|---|
| `/compare` | Create your own compare link: pick 3–5 films, then copy `/compare/<ids>`. |
| `/compare/<ids>` | Open a shared invite. `<ids>` is a comma-separated list of 1–5 catalog slug IDs. With 3–5 valid curated IDs it shows "Their picks" and the visitor's picker; with fewer than 3 valid curated IDs it shows a friendly incomplete-link panel and a "Start a new compare" action. |
| `/compare/<ids>?you=<ids>&save=1` | Sign-in handoff from the guest "Save your taste profile" CTA. Carries the visitor's 3–5 picks so the signed-in workspace saves them once, then replaces the URL with the clean `/compare/<ids>` path. |

Routing rules (`parseRoute` / `routeToPath`):

- COMPARE parser validates each ID against `/^[a-z0-9]+(?:-[a-z0-9]+)*$/i`
  and max length 64, dedupes, and caps each list at `COMPARE_CONFIG.maxFavorites` (5).
- Path segments accept both raw commas and `%2C` separators; unsafe or malformed
  IDs fall through to Discover like other unknown paths. `/compare/` canonicalizes to `/compare`.
- Query `you` uses the same ID-list parser; `save` is true only when `save=1`.
- Unknown but syntactically valid catalog slugs remain in the route so the view
  can show the incomplete-link experience instead of silently redirecting.
- `safeNextPath` continues to guard `next`; compare handoff paths stay internal
  and well under the 512-character limit.

New route shape:

```ts
| { view: 'compare'; ids: string[]; you: string[]; save: boolean }
```

`AppView` gains `'compare'` so existing navigation callbacks can open `/compare`.
`routeNavView` returns `null` for Compare (no primary tab is active).

## Matching engine (`src/utils/compare.ts`)

Config in `src/config/app.config.ts`:

```ts
export const COMPARE_CONFIG = {
  minFavorites: 3,
  maxFavorites: 5,
  bothLoveLimit: 4,
} as const;
```

### Resolving films and profiles

- `resolveCompareFavorites(catalog, ids)` filters to `filterTasteReadyCatalog`,
  keeps the caller's order, removes duplicates, drops unknown IDs, caps at 5.
- `buildCompareProfile(catalog, ids)` builds a `TasteProfile` from resolved
  picks: `favoriteMovieIds` = resolved IDs, `axes` = mean of each film's
  pacing/tone/scale/style rounded to 2 decimals, empty exclusions, no runtime
  cap, `calibratedAt: null`. Returns `null` when no valid films resolve.
- `mergeFavoritePicks(existingIds, pickIds)` returns deduped picks first, then
  existing favorites not already included, capped at
  `TASTE_PROFILE_CONFIG.favoriteMovieIdsMaxLength` (6).
- `computeTasteCompare(catalog, leftIds, rightIds)` returns `null` unless both
  sides resolve to 3–5 valid films.

### Compatibility score

`computeTasteCompare` computes four 0–100 components:

1. **Stories** — average cosine similarity of genre count vectors, theme count
   vectors, and mood count vectors across each side's picks.
2. **Tone** — `1 - (|tone diff| * 0.6 + |style diff| * 0.4)` from the mean
   axes of each side.
3. **Pacing** — `1 - (|pacing diff| * 0.65 + |scale diff| * 0.35)`.
4. **Shared favorites** — Jaccard similarity of the two film-ID sets.

Total compatibility = rounded weighted sum:
`stories * 0.38 + tone * 0.25 + pacing * 0.22 + sharedFavorites * 0.15`.
Identical sets score 100. Rounding happens only for display values.

Headline bands: `>= 90` "Same wavelength", `>= 75` "Strong film twins",
`>= 55` "Plenty of common ground", otherwise "Different lanes, good double feature".

The result also carries:

- `summary`: plain-English sentence(s) naming up to two shared genres and a
  shared wavelength phrase derived from the averaged axes (for example
  "slow-burn, intimate films" + "dark, grounded edge"). When genres do not
  overlap it says so and still names the shared wavelength.
- `breakdown`: `{ stories, tone, pacing, sharedFavorites }` percentages for bars.
- `sharedFilms`: resolved film objects both sides picked, in left-side order.
- `sharedGenres`, `sharedThemes`: vocab intersection, sorted by combined
  frequency descending then alphabetically.
- `sharedMoods`: mood-key intersection in `MOODS` order.
- `reasons`: up to four plain-English shared-ground lines (favorite overlap,
  shared genres, shared themes, shared moods).
- `differenceNote`: the biggest axis split when any axis differs by at least
  0.18, otherwise "No big splits — your taste vectors sit close together."
- `leftProfile`, `rightProfile`: derived `TasteProfile`s.
- `bothWouldLove`: see below.

### Films both would love

For each taste-ready catalog film not picked by either side:

- Score the candidate against each derived profile with
  `recommendForProfile([candidate], profile, {}, { limit: 1 })`.
- Total = rounded average of both side scores; breakdown fields are rounded
  averages of the two matches.
- Reason: `"Hits <Genres> for both of you."` when the candidate shares genres
  with both sides' genre vocabularies; else `"Shares <Themes> themes you both
  like."`; else `"Sits right between both of your tastes."`
- Sort by total desc, then lower of the two side scores desc, then catalog
  score desc; return the top `COMPARE_CONFIG.bothLoveLimit` (4) as
  `{ movie, match }` where `match.reasons` has the single combined reason.

## UI and flows

### Shared picker (`src/components/ComparePicker.tsx`)

- Search field filtering the curated catalog with `matchesCatalogQuery`.
- Status line (`aria-live="polite"`): "Pick 3–5 films you love." then
  "N of 5 picked", and at 5 "5 of 5 picked — remove one to swap."
- Selected chips (min-h-11) with title + X; clicking removes that pick.
- Poster grid (2 cols mobile, 3 sm, 5 lg) with 2:3 posters, title/year text,
  order badge (1–5) on selected posters, `aria-pressed`, border-accent
  selected state, and unselected cards disabled at 5 picks (selected cards
  remain clickable to remove). No tile is clickable via div; buttons only.
- No results state for search: "No films match that search."

### Compare view (`src/components/CompareView.tsx`)

- Uses taste-ready catalog, resolves route IDs, and keeps `selectedIds` state
  initialized once:
  - signed-in with 3–5 valid `you` query IDs → those picks;
  - otherwise signed-in → valid `favoriteMovieIds` from the saved taste
    profile capped at 5;
  - guest → empty.
- Auto-save handoff: signed-in CompareView with `route.save` and 3–5 valid
  `you` picks calls `onSaveTasteProfile(picks)` once, clears `you`/`save` from
  the URL via `onReplaceRoute`, and shows saved state from the updated
  `tasteProfile`. No effect loop on route updates.
- Mode 1 — **create** (`route.ids` empty):
  - Heading "Find your film twin", short explanation, picker.
  - Below 3 picks: "Pick N more film(s) to unlock your compare link."
  - At 3–5 picks: link panel showing `/compare/<ids>` in a read-only input
    plus Copy button; copy feedback "Copied!" / an inline error input fallback.
  - Signed-in prefill comes from the taste profile; guests start empty.
- Mode 2 — **invite** (`route.ids` non-empty):
  - Fewer than 3 valid inviter films: incomplete-link panel with explanation
    and "Start a new compare" button.
  - Valid invite: header ("Are you film twins?" style invite), "Their picks"
    poster rail (buttons open the film detail sheet), then:
    - Pick phase: picker + action line; at 3–5 picks "See our match" button
      reveals the result and scrolls the result heading into view.
    - Result phase: `CompareResult` with "Change picks" returning to the picker.
  - Result view (`src/components/CompareResult.tsx`):
    - Score hero: "Your film twin score", big `NN%`, headline, summary.
    - Four labelled bars (Stories, Tone, Pacing, Shared favorites) with numeric
      values, accessible text labels; bars are aria-hidden decoration.
    - Shared ground reasons list; difference note.
    - "You both picked" mini poster list when there are shared films.
    - "Films both of you would love" grid of up to 4 cards: poster, flat
      `bg-black/70` score strip, title, year, combined reason; poster/title
      buttons open film details.
    - Action panel "Save your taste profile":
      - Guest: primary button "Save your taste profile" → `onSignInFor`
        with next path
        `/compare/<inviter ids>?you=<picks>&save=1` (internal path, passes
        `safeNextPath`; AuthGate shows "Sign in to save the films you picked.").
      - Signed-in: if all picks are already in `tasteProfile.favoriteMovieIds`,
        show success status "Saved to your taste profile." + "Open For You";
        otherwise primary button "Save to my taste profile" calls
        `onSaveTasteProfile(picks)`.
      - Secondary "Copy my compare link" copies `/compare/<your picks>`;
        success shows "Copied!" for 2.5s; failure shows a selectable read-only
        input with the link.
- Clipboard helper: try `navigator.clipboard.writeText`, fall back to a
  temporary textarea + `document.execCommand('copy')`, return boolean.

### App wiring

- `GuestShell` renders CompareView when `contentRoute.view === 'compare'`:
  passes `CATALOG`, route, `isSignedIn={false}`, default profile,
  `onSelectMovie={openFilm}`,
  `onSignInFor={(next) => navigate({ view:'signin', next: safeNextPath(next) })}`,
  and `onNavigate={navigateToView}`.
- `Workspace` renders CompareView when `contentRoute.view === 'compare'`:
  passes `tasteCatalog`, route, signed-in profile, `onSelectMovie={openFilm}`,
  `onSaveTasteProfile={handleSaveComparePicks}`,
  `onReplaceRoute={(next) => navigate(next, { replace: true })}`,
  and `onNavigate={navigateToView}`.
- `handleSaveComparePicks(pickIds)` in Workspace updates
  `tasteProfile.favoriteMovieIds` via `mergeFavoritePicks` and toasts
  `Saved N films to your taste profile.` Existing debounced cloud sync handles
  persistence.
- Film detail opened from Compare uses existing film route history state;
  closing the film sheet returns to Compare with picks preserved because the
  CompareView behind the modal is not unmounted.
- `viewRoute('compare')` returns the clean compare route.

### Entry points

- Discover: a slim full-width invite band (border-y, no card chrome) after
  the Mood shelves with eyebrow "Taste Compare", heading "Find your film
  twin", one-line explanation, and a "Compare with a friend" button using
  `Users` icon (Lucide) → `onNavigate('compare')`.
- Footer: "Compare" link in both guest and signed-in link lists.
- Primary header/mobile nav remains four tabs.

### Auth handoff

- `AuthGate` `describeNext` adds: for `next` starting `/compare`, return
  "Sign in to save the films you picked." when it includes `save=1`, otherwise
  "Sign in to keep comparing films."
- After authentication, existing `handleAuthenticated` / redirect logic sends
  the user to `routeFromPath(next)`. Workspace mounts CompareView, auto-saves
  picks, clears `save`/`you`, and shows the saved state.

## Edge cases

- Link with unknown catalog IDs or fewer than 3 valid IDs → incomplete-link
  panel, no crash.
- Link with duplicates or >5 IDs → parser dedupes/caps, canonical URL
  rewrites to the clean form.
- Fewer than 3 picks → no score, no link; 6th pick blocked while 5 selected.
- Saving picks never removes any picked film from the profile; older anchors
  fill any remaining slots up to 6.
- Sign-in handoff runs once per mount/signature even if callbacks re-render.
- Copy failure shows the raw link input; feedback resets when picks change.
- Guest opens film detail from Compare and closes it → picks retained.
- Empty both-would-love result (only possible if catalog has no unpicked
  titles) shows a short empty message instead of a blank section.

## Verification

- Unit tests: `src/utils/compare.test.ts`, extended `src/utils/routing.test.ts`.
- `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run test:integration`.
- Unslop detector on `src index.html`: 0 findings; existing accepted
  exceptions only.
- Focused CDP browser audit script (desktop + 390/320 mobile, light/dark):
  - guest create flow (under-min disabled link, 3 picks link ready, cap at 5,
    copy, selectable link), guest invite flow, result values/bars/reasons,
    both-love cards exclude picks, film detail open/close retains state,
    guest save CTA → signin `next` and AuthGate hint;
  - signed-in prefill, save to profile updates profile (and sync),
    sign-in handoff auto-save once and clean URL, copy own link;
  - invalid/incomplete invite link; no console errors; no horizontal overflow;
    screenshot evidence in `.unslop-anything/evidence/2027-01-02-compare/`.
- Update the audit/design report with the Compare change and verification.
