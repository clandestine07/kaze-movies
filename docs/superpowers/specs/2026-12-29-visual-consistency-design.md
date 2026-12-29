# Kaze Movies — Visual Consistency Design

Date: 2026-12-29
Status: Approved by user (accent / overlay / fallback choices, 2026-12-29)

## Intent and why

The site looks inconsistent: the same UI is built from hard-coded hex
values scattered across components, every movie carries its own
`bgFrom`/`bgTo`/`accent` palette, five places use CSS gradients, fallback
posters render differently from real TMDB posters, and icon
size/fill/color varies. This change makes one color system, one flat
(non-gradient) image treatment, one text/image pattern, and one icon
family apply everywhere, so the site reads as a single product.

## Goals

1. One brand accent everywhere: existing red `#e5484d` becomes a theme
   token; all UI chrome (backgrounds, surfaces, text, muted text,
   borders, accent + hover) is defined once in `src/index.css` (`@theme`)
   and referenced by token classes instead of repeated hard-coded hex.
2. No gradients anywhere in `src/`: no `bg-gradient-*`, no
   `linear-gradient(...)` in inline styles or CSS.
3. Consistent text/image treatment: text over images sits on a flat
   solid semi-transparent strip (`bg-black/70`-style), identical in
   hero, cards, collections, and detail modal. Movies without a poster
   image get one fallback style for all: same solid background, same
   Lucide `Film` icon, same title/year/runtime text layout and sizes in
   every variant (poster/hero/banner/compact).
4. One icon family: `lucide-react` only (already the only icon package).
   Standardize to outline style, fixed sizes (16px inline, 20px in
   buttons), currentColor/token color; the rating star is filled in the
   accent color instead of a separate gold.

## Non-goals

- No rebrand: red `#e5484d` stays the accent.
- Real TMDB poster/backdrop artwork is unchanged (a movie's own poster
  art cannot be recolored); only UI chrome, fallbacks, and overlays
  become uniform.
- No backend, API, database, routing, or behavior changes. No new
  dependencies.
- `DECISION.md` / `FLOW.md` stay local and off GitHub (unchanged).

## Constraints

- Existing tests must keep passing (`npm run test`, typecheck, build).
- Dark mode must keep working with the new tokens (light + dark values
  per token).
- Per-movie `palette` data in `src/data/catalog.ts` and
  `src/data/collections.ts` is body data also used by seeding/scripts;
  removing/changing it must be checked against server/seed usage before
  editing. UI must stop depending on per-movie colors regardless.

## Approaches considered

- **A (chosen): Tokenize existing palette, flatten images.** Keep red,
  define tokens once, replace hard-coded hex, delete all gradients,
  flat solid strips, single fallback poster style, standardized Lucide
  icons. Lowest risk, no rebrand, enforceable against future drift.
- **B: Adopt a new brand color.** Same work as A plus a rebrand decision;
  changes screenshots/resume look. Rejected by user.
- **C: Minimal sweep only.** Delete gradients, leave hard-coded colors
  and per-movie palettes. Fastest, but inconsistency returns. Rejected.
- Overlay alternatives considered: text below image (layout change in
  four places) and no strip (readability risk on bright posters);
  user chose the flat solid strip.
- Fallback alternative considered: keep per-movie motif on a solid
  background; user chose one style for all.

## Decided parts (user-approved, 2026-12-29)

- Brand accent: keep `#e5484d`.
- Image overlays: flat solid strip, no fade.
- Fallback posters: one solid style for all movies.

## Left to the builder

- Exact token names/values for light+dark surfaces and borders,
  derived from the current hard-coded values (no visual redesign
  beyond removing gradients/inconsistency).
- How far to strip the now-unused per-movie `palette` fields (UI must
  not use them; data-file changes only if server/seed don't depend on
  them, otherwise leave data and remove UI usage).
- Whether success/warning status colors (toast, alerts) fold into the
  accent/grey or remain minimal semantic colors — must be uniform and
  tokenized either way; builder picks the simpler option (fold star
  into accent as decided above; keep error = accent so status colors
  don't multiply).
