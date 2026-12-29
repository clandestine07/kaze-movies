# Visual Consistency (One Color, No Gradients, One Icon Family) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Kaze Movies use one tokenized color system (existing red accent), zero gradients in `src/`, one flat image/text treatment with a single fallback-poster style, and standardized Lucide icons — with no behavior, routing, or database change.

**Architecture:** Define semantic color tokens once in `src/index.css` (`@theme inline` mapping `--color-*` to `--kaze-*` variables, with `:root` light values and `.dark` dark values), then mechanically replace every hard-coded hex class in `.tsx` files with token classes. Replace each gradient with the pinned flat treatment, rebuild `PosterArt`'s fallback as one solid `bg-surface-raised` style with a Lucide `Film` icon, and delete the now-unused per-movie `palette` data end-to-end (types, catalog, collections, and the one assignment in `server.ts` `mapTmdbToMovie`).

**Tech Stack:** React 19 + TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), `lucide-react`, Vite build. Windows/PowerShell: use `npm.cmd`.

**Spec:** `docs/superpowers/specs/2026-12-29-visual-consistency-design.md`

## Global Constraints

- Brand accent stays `#e5484d` (user-approved). Accent hover: light `#cf393e`, dark `#ff6b6f`.
- Zero gradients in `src/`: no `bg-gradient-*`, no `linear-gradient(...)`.
- Text on images sits on a flat solid strip: `bg-black/70` (user-approved).
- Movies without a poster get ONE fallback style for all (user-approved): solid `bg-surface-raised`, Lucide `Film` icon, same text layout.
- Icons: `lucide-react` only. Sizes: `h-4 w-4` inline, `h-5 w-5` standalone/button icons. Builder refinement: the rating `Star` glyph is fixed at `h-3.5 w-3.5` filled accent color EVERYWHERE (single size, per surface) — it is a text-row glyph, not a general icon.
- Real TMDB poster/backdrop artwork is unchanged; only UI chrome, fallbacks, overlays change.
- No new dependencies. No routing/behavior/database changes. Only backend touch: removing the unused `palette` field from `Movie` objects in `server.ts` `mapTmdbToMovie` (the SPA is the only API consumer and deploys together with the server; nothing persisted stores `palette`).
- Every task ends green: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build` must pass. Never read/print/commit `.env` values.
- `DECISION.md` / `FLOW.md` stay local and off GitHub (unchanged, do not stage them).

## Review Focus

- A bright TMDB poster with white text and no strip underneath becomes unreadable — every text-on-image spot must get the flat strip (Task 3 owns this; visual check on hero, collection card, detail banner, card match chip).
- A token defined for `:root` but missing under `.dark` (or vice versa) makes a surface invisible/wrong in one mode — Task 1 defines every `--kaze-*` in both, values pinned in the task.
- A live TMDB result (not in curated catalog) reaching `PosterArt` without `palette` crashes if any `movie.palette` dereference survives — Task 4 deletes all readers/writers and typecheck covers `server.ts` (tsconfig excludes only `dist`).
- A posterless movie in a `decorative` slot (collection cover, detail banner) must still render a solid block under the strip, not an empty/collapsed box — Task 4 keeps the decorative div full-size with `bg-surface-raised`.
- Long `editorialNote` / `originalTitle` text inside a flat strip on a narrow mobile hero can overflow — strips are auto-height and keep `line-clamp-2`; check at mobile width in Task 6.

## File Structure

- Modify: `src/index.css` — token definitions + slider/focus colors via vars. The single source of color truth.
- Modify (Token proof, Task 1): `src/App.tsx`, `src/components/TopBar.tsx`, `src/components/Footer.tsx`, `src/components/Toast.tsx`.
- Modify (hex sweep, Task 2): `src/components/AuthGate.tsx`, `BrowseView.tsx`, `CollectionModal.tsx`, `DeleteAccountModal.tsx`, `DiscoverView.tsx`, `InsightsView.tsx`, `LibraryView.tsx`, `MatcherView.tsx`, `MovieBriefingPanel.tsx`, `MovieCard.tsx`, `MovieDetailModal.tsx`, `TasteDnaPanel.tsx`, `TastePilotPanel.tsx`.
- Modify (flat strips, Task 3): `DiscoverView.tsx` (hero + collections), `MovieCard.tsx`, `MovieDetailModal.tsx`, `TasteDnaPanel.tsx`.
- Modify (fallback + palette removal, Task 4): `src/components/PosterArt.tsx`, `src/types/movie.ts`, `src/data/catalog.ts` (24 movies), `src/data/collections.ts` (4 collections), `server.ts` (`mapTmdbToMovie`, ~line 1608).
- Modify (icon sizes, Task 5): only files the audit in Task 5 identifies (`MovieCard`, `DiscoverView`, `LibraryView`, `MovieDetailModal`, `BrowseView`, `MatcherView`, `TasteDnaPanel`, `TastePilotPanel` expected).
- Plan/spec docs themselves are committed with Task 1.

Token mapping applied in Tasks 1–2 (old class hex → token; `dark:` variant classes disappear because the token var switches):

| Old (light / dark) | Token class |
|---|---|
| `bg-[#faf9f6]` / `dark:bg-[#0b0c0e]` | `bg-bg` |
| `text-[#141518]` / `dark:text-[#f5f3ee]` | `text-ink` |
| `text-[#474c54]` / `dark:text-[#b4b9c0]` | `text-ink-soft` |
| `text-[#2f333a]` / `dark:text-[#d0d4da]` | `text-ink-soft` |
| `text-[#5d626b]` / `dark:text-[#9ba1a6]` | `text-muted` |
| `text-[#696f78]` / `dark:text-[#868d96]`, `placeholder:text-[#7c828b]` | `text-faint` / `placeholder:text-faint` |
| `bg-white` / `dark:bg-[#111318]`, `#13151b`, `#14171e`, `#15181e`, `#161920`, `#12141a` | `bg-surface` |
| `dark:bg-[#171a22]`, `#1b1f28`, `#1e222b`, `#20242e` (inputs/menus) | `bg-surface-raised` |
| `bg-[#e5484d]`, `text-[#e5484d]`, `border-[#e5484d]`, `accent-[#e5484d]`, `fill-[#e5484d]` (+ `/10`, `/30` opacities) | `accent` equivalent with same prefix |
| `hover:bg-[#cf393e]`; dark-only `hover:text-[#ff6b6f]` / `[#ff8a8e]` / `[#ff7b7f]` | `accent-hover` equivalent |
| `text-[#c8353a]` / `dark:text-[#ff8c90]` | `text-accent-fg` |
| `#2ea043`, `#1a7f37`, dark `#56d364` | `success` equivalent |
| `text-[#8a6412]` / `dark:text-[#f0c46c]` | `warning` equivalent |
| Star `fill-[#d9a441] text-[#d9a441]` | `fill-accent text-accent` |
| `bg-[#e8e5df]` (card placeholder) | `bg-surface` |

Alpha utilities (`border-black/10`, `bg-black/70`-style blacks/whites) stay as-is — they are already one system.

---

### Task 1: Color tokens foundation + proof migration

**Files:**
- Modify: `src/index.css`, `src/App.tsx`, `src/components/TopBar.tsx`, `src/components/Footer.tsx`, `src/components/Toast.tsx`
- Commit also: `docs/superpowers/specs/2026-12-29-visual-consistency-design.md`, `docs/superpowers/plans/2026-12-29-visual-consistency.md`

**Interfaces:**
- Consumes: nothing.
- Produces: CSS vars `--kaze-bg, --kaze-surface, --kaze-surface-raised, --kaze-ink, --kaze-ink-soft, --kaze-muted, --kaze-faint, --kaze-accent, --kaze-accent-hover, --kaze-accent-fg, --kaze-success, --kaze-warning`, each defined under `:root` AND `.dark`; Tailwind utilities `bg-bg, bg-surface, bg-surface-raised, text-ink, text-ink-soft, text-muted, text-faint, bg-accent, text-accent, border-accent, accent-accent, fill-accent, bg-accent-hover, text-accent-hover, text-accent-fg, text-success, border-success, text-warning, bg-warning` (with opacity modifiers). Later tasks consume exactly these names.

- [ ] **Step 1: Verify the starting state (failing check)**

Run: `rg -n "#[0-9a-fA-F]{3,8}" src/App.tsx src/components/TopBar.tsx src/components/Footer.tsx src/components/Toast.tsx`
Expected: many matches (hard-coded hex still present).

- [ ] **Step 2: Add tokens to `src/index.css`**

After the existing `@theme` font block, add (values are the consolidation of today's repeated hexes; light values first):

```css
@theme inline {
  --color-bg: var(--kaze-bg);
  --color-surface: var(--kaze-surface);
  --color-surface-raised: var(--kaze-surface-raised);
  --color-ink: var(--kaze-ink);
  --color-ink-soft: var(--kaze-ink-soft);
  --color-muted: var(--kaze-muted);
  --color-faint: var(--kaze-faint);
  --color-accent: var(--kaze-accent);
  --color-accent-hover: var(--kaze-accent-hover);
  --color-accent-fg: var(--kaze-accent-fg);
  --color-success: var(--kaze-success);
  --color-warning: var(--kaze-warning);
}

:root {
  --kaze-bg: #faf9f6;
  --kaze-surface: #ffffff;
  --kaze-surface-raised: #ffffff;
  --kaze-ink: #141518;
  --kaze-ink-soft: #474c54;
  --kaze-muted: #5d626b;
  --kaze-faint: #696f78;
  --kaze-accent: #e5484d;
  --kaze-accent-hover: #cf393e;
  --kaze-accent-fg: #c8353a;
  --kaze-success: #2ea043;
  --kaze-warning: #8a6412;
}

.dark {
  --kaze-bg: #0b0c0e;
  --kaze-surface: #111318;
  --kaze-surface-raised: #171a22;
  --kaze-ink: #f5f3ee;
  --kaze-ink-soft: #b4b9c0;
  --kaze-muted: #9ba1a6;
  --kaze-faint: #868d96;
  --kaze-accent: #e5484d;
  --kaze-accent-hover: #ff6b6f;
  --kaze-accent-fg: #ff8c90;
  --kaze-success: #2ea043;
  --kaze-warning: #f0c46c;
}
```

Also in `src/index.css` replace the hard-coded `#e5484d` (focus outline, slider thumbs) with `var(--kaze-accent)` and the thumb border `#f5f3ee` with `var(--kaze-surface)`. After this step, hex literals exist ONLY in the token blocks above.

- [ ] **Step 3: Migrate the four proof files to token classes**

Apply the mapping table. Examples: `text-[#141518] dark:text-[#f5f3ee]` → `text-ink`; `bg-[#faf9f6] dark:bg-[#0b0c0e]` → `bg-bg`; `text-[#e5484d]` → `text-accent`; `hover:border-black/30` etc. stay. In `Toast.tsx` the success icon `text-[#2ea043]` → `text-success`, error accent stays `text-accent`.

- [ ] **Step 4: Verify**

Run: `rg -n "#[0-9a-fA-F]{3,8}" src/App.tsx src/components/TopBar.tsx src/components/Footer.tsx src/components/Toast.tsx`
Expected: no matches.
Run: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`
Expected: all pass; built CSS contains `--kaze-bg`.

- [ ] **Step 5: Commit**

```bash
git add src/index.css src/App.tsx src/components/TopBar.tsx src/components/Footer.tsx src/components/Toast.tsx docs/superpowers/specs/2026-12-29-visual-consistency-design.md docs/superpowers/plans/2026-12-29-visual-consistency.md
git commit -m "feat(ui): semantic color tokens; migrate app shell"
```

### Task 2: Hex sweep in all remaining components

**Files:**
- Modify: `src/components/AuthGate.tsx`, `BrowseView.tsx`, `CollectionModal.tsx`, `DeleteAccountModal.tsx`, `DiscoverView.tsx`, `InsightsView.tsx`, `LibraryView.tsx`, `MatcherView.tsx`, `MovieBriefingPanel.tsx`, `MovieCard.tsx`, `MovieDetailModal.tsx`, `TasteDnaPanel.tsx`, `TastePilotPanel.tsx`

**Interfaces:**
- Consumes: token utilities from Task 1.
- Produces: zero hex literals in any `src/**/*.tsx`. Special cases consumed by Task 3 must already be token classes (gradient stops too): e.g. `TasteDnaPanel` gradient stops become token stops here and are removed in Task 3.

- [ ] **Step 1: Verify starting state**

Run: `rg -n "#[0-9a-fA-F]{3,8}" src/components`
Expected: many matches.

- [ ] **Step 2: Apply the mapping table file by file**

Mechanical replace per the table (same prefix: `bg-`, `text-`, `border-`, `fill-`, `accent-`, `placeholder:`, `hover:`, `dark:hover:`; keep `/opacity` suffixes like `border-accent/30`, `bg-accent/10`). Pinned special cases:
  - `MovieDetailModal.tsx` match bars (~lines 205–207): the `{ color: '#e5484d' }` / `{ color: '#d9a441' }` / `{ color: '#6e8ca0' }` objects become `backgroundColor: 'var(--kaze-accent)'`, `'var(--kaze-warning)'`, `'var(--kaze-muted)'` respectively (rename the field if it is named `color`).
  - Form controls `accent-[#e5484d]` → `accent-accent`.
  - `placeholder:text-[#7c828b]` → `placeholder:text-faint`.
  - Star `fill-[#d9a441] text-[#d9a441]` → `fill-accent text-accent` (size normalization is Task 5).

- [ ] **Step 3: Verify**

Run: `rg -n "#[0-9a-fA-F]{3,8}" src --glob "*.tsx"`
Expected: no matches.
Run: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`
Expected: all pass.

- [ ] **Step 4: Commit**

```bash
git add src/components
git commit -m "refactor(ui): replace hard-coded hex with color tokens"
```

### Task 3: Flat strips — remove gradients except PosterArt fallback

**Files:**
- Modify: `src/components/DiscoverView.tsx`, `src/components/MovieCard.tsx`, `src/components/MovieDetailModal.tsx`, `src/components/TasteDnaPanel.tsx`

**Interfaces:**
- Consumes: tokens from Tasks 1–2 (`bg-surface` for TasteDna). Produces: no `gradient` text in these four files.

- [ ] **Step 1: Verify starting state**

Run: `rg -ni gradient src/components/DiscoverView.tsx src/components/MovieCard.tsx src/components/MovieDetailModal.tsx src/components/TasteDnaPanel.tsx`
Expected: 5 usages (Discover hero, Discover collections, MovieCard, MovieDetailModal banner, TasteDnaPanel card).

- [ ] **Step 2: Replace each gradient with the pinned flat treatment**

  - `MovieCard.tsx`: delete the `bg-gradient-to-t from-black/70 via-black/25 to-transparent` div. The `% match` label keeps its absolute position and gains `rounded-md bg-black/70 px-1.5 py-0.5`.
  - `DiscoverView.tsx` hero (~line 190): delete the gradient div AND merge the separate text overlay div into one strip: `absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-black/70 px-5 py-3` containing the editorial-note `<p>` (keep `line-clamp-2`) and the original-title `<span>`.
  - `DiscoverView.tsx` collections (~line 364): delete the gradient div; change the card button class from `... justify-end p-6 ...` to `... justify-end ...` (remove `p-6`), and the text wrapper from `relative z-10` to `relative z-10 mt-auto w-full bg-black/70 px-6 py-4`.
  - `MovieDetailModal.tsx` banner (~line 140): delete the `bg-gradient-to-t from-[#111318] ...` div; add `bg-black/70` to the title block div (`absolute inset-x-0 bottom-0 p-6 sm:p-8` → `absolute inset-x-0 bottom-0 bg-black/70 p-6 sm:p-8`). Close button keeps its own `bg-black/60`.
  - `TasteDnaPanel.tsx` (~line 134): replace `bg-gradient-to-br from-accent/10 via-surface to-surface dark:from-accent/15 dark:via-surface dark:to-surface` with `bg-surface` (keep `border-accent/30`).

- [ ] **Step 3: Verify**

Run: `rg -ni gradient src`
Expected: only `PosterArt.tsx` lines remain (comment + inline `linear-gradient` style) — fixed in Task 4.
Run: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`
Expected: all pass.

- [ ] **Step 4: Commit**

```bash
git add src/components/DiscoverView.tsx src/components/MovieCard.tsx src/components/MovieDetailModal.tsx src/components/TasteDnaPanel.tsx
git commit -m "refactor(ui): flat solid strips replace image gradients"
```

### Task 4: One fallback poster; remove per-movie palette everywhere

**Files:**
- Modify: `src/components/PosterArt.tsx`, `src/types/movie.ts`, `src/data/catalog.ts`, `src/data/collections.ts`, `server.ts`

**Interfaces:**
- Consumes: `Movie` type (after this task without `palette`); tokens `bg-surface-raised`, `text-ink`, `text-accent`.
- Produces: `PosterArt({ movie, variant = 'poster', compact = false, decorative = false, className = '' })` — same props/signature, same real-image branch; fallback branch renders solid `bg-surface-raised text-ink` with a Lucide `Film` icon (`h-6 w-6 text-accent`, placed above the title in the bottom text block) and the existing year/runtime/originalTitle/title/production text structure and variant sizes. `MotifSvg` is deleted. `PosterPalette` interface deleted; `Movie.palette` and `CuratedCollection.palette` fields deleted.

- [ ] **Step 1: Verify starting state**

Run: `rg -n "palette|bgFrom|bgTo" src server.ts`
Expected: matches in PosterArt, types, catalog (24), collections (4), `server.ts` `mapTmdbToMovie` (~line 1608).

- [ ] **Step 2: Rewrite the PosterArt fallback**

Delete the `MotifSvg` function entirely. In the fallback branch: remove the `style={{ background: linear-gradient(...), color: ... }}` prop and the `<MotifSvg .../>` element; container class gains `bg-surface-raised text-ink`; add `import { Film } from 'lucide-react'` and render `<Film className="mb-2 h-6 w-6 text-accent" aria-hidden="true" />` as the first element of the bottom text block (non-decorative only). Update the `decorative` prop comment (no longer mentions gradient). Real-image branch unchanged.

- [ ] **Step 3: Remove palette from types and data**

  - `src/types/movie.ts`: delete the `PosterPalette` interface and the `palette: PosterPalette;` lines in `Movie` and `CuratedCollection`.
  - `src/data/catalog.ts` and `src/data/collections.ts`: remove every `, palette: { ... }` literal (24 + 4; a regex replace of `, palette: \{[^}]+\}` is safe — palettes contain no nested braces).
  - `server.ts` `mapTmdbToMovie`: remove the `palette: { bgFrom: ..., motif: 'horizon' },` block from the returned live-TMDB object (curated branch spreads `...curated`, which no longer has the field).

- [ ] **Step 4: Verify**

Run: `rg -n "palette|bgFrom|bgTo|MotifSvg" src server.ts` and `rg -ni gradient src`
Expected: no matches in either.
Run: `npm.cmd run typecheck` (covers `server.ts` — tsconfig.exclude is only `dist`), `npm.cmd test`, `npm.cmd run build`
Expected: all pass. (Seed imports only `SEEDED_REVIEWS` from catalog; AI parsers use titles only — typecheck proves no dangling reader.)

- [ ] **Step 5: Commit**

```bash
git add src/components/PosterArt.tsx src/types/movie.ts src/data/catalog.ts src/data/collections.ts server.ts
git commit -m "refactor(ui): single solid fallback poster; drop per-movie palettes"
```

### Task 5: Standardize Lucide icon sizes

**Files:**
- Modify: files found by the audit (expected: `MovieCard.tsx`, `DiscoverView.tsx`, `LibraryView.tsx`, `MovieDetailModal.tsx`, `BrowseView.tsx`, `MatcherView.tsx`, `TasteDnaPanel.tsx`, `TastePilotPanel.tsx`, `AuthGate.tsx`)

**Interfaces:**
- Consumes: accent-filled Star from Task 2. Produces: every icon is `lucide-react`, outline (default stroke), `text-ink/muted/faint/accent/success` colored; sizes per Global Constraints.

- [ ] **Step 1: Audit**

Run: `rg -n "h-[0-9.]+ w-[0-9.]+" src/components src/App.tsx`
Expected: a list including `h-3` stars (MovieCard, LibraryView, BrowseView), `h-4` star in MovieDetailModal, `h-3.5` button icons (Sparkles in TasteDnaPanel/TastePilotPanel), `h-5` standalone icons (correct, keep).

- [ ] **Step 2: Normalize**

  - Every `Star` → `h-3.5 w-3.5 fill-accent text-accent`.
  - Button-inline icons (`h-3.5` next to button text) → `h-4 w-4`.
  - Meta-row icons other than Star at `h-3`/`h-3.5` → `h-4 w-4` (keep layout from breaking: these rows are `text-xs` mono rows; `h-4` is the spec size).
  - Standalone/header icons already `h-5 w-5` stay.
  - No other icon changes; do not swap icon glyphs.

- [ ] **Step 3: Verify**

Run: `rg -n "from 'react-icons|from \"react-icons|@mui|@heroicons|fontawesome" src` and `rg -n "fill-\[#|text-\[#d9a441" src`
Expected: no matches.
Run: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`
Expected: all pass.

- [ ] **Step 4: Commit**

```bash
git add src
git commit -m "refactor(ui): standardize Lucide icon sizes"
```

### Task 6: Final verification

**Files:** none (fix-forward only if a check fails, in the owning file from Tasks 1–5).

- [ ] **Step 1: Full-source consistency checks**

Run: `rg -ni gradient src`; `rg -n "#[0-9a-fA-F]{3,8}" src --glob "*.tsx"`; `rg -n "palette|bgFrom|bgTo" src server.ts`
Expected: no matches in all three. (Hex literals remain only inside the token definitions in `src/index.css`.)

- [ ] **Step 2: Test suite**

Run: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`, `npm.cmd run test:integration`
Expected: typecheck clean; unit tests pass; integration 81/81 against local `.env` Postgres (do not print env values).

- [ ] **Step 3: Runtime smoke**

Run: `npm.cmd start` (stop any existing port-3000 process first), then check `http://localhost:3000/api/health` returns `status: ok`. Confirm in the browser, light AND dark, including at mobile width: Discover hero strip readable (long editorial note clamps, nothing overflows), a posterless title (search a TMDB-less result or block images) shows the solid Film fallback, collection cards and detail modal banner text readable, stars are accent-filled at one size.

- [ ] **Step 4: Commit (only if fix-forwards were needed)**

```bash
git add src server.ts
git commit -m "fix(ui): visual consistency fix-forward"
```

No push/deploy in this plan — pushing `main` triggers the Render auto-deploy; that step is the user's call after review.
