# Public Taste Compare Popup Dialogs — Design

Date: 2027-01-02
Status: Approved in conversation (user asked for the compare link and recipient result to be top-layer popups like the filter overlays, then said "implement", 2027-01-02)

## Intent

Move the Public Taste Compare sharing and result moments out of the page flow
and into the same blurred-backdrop overlay dialogs used by Browse and For You
filters. The creator should see "Your compare link is ready" as a popup when it
unlocks, not as a panel below the poster grid. The recipient should see the
comparison result as a popup over their picks, not inline below "Their picks".

## Behavior

### Creator (`/compare`)

- A compact top bar above the picker replaces the old below-grid panel.
  - Below 3 picks it says `Pick N more film(s) to unlock your compare link.`
  - At 3–5 picks it says `Your compare link is ready.` with a `Share link`
    button (Lucide `Share2`) that reopens the popup.
- Selecting the 3rd film auto-opens the share popup. Initial signed-in prefills
  with 3+ picks do not auto-open on page load; they show the top bar button.
- The share popup uses `OverlayDialog` (blurred backdrop, bottom sheet on
  mobile, Escape/backdrop/X close, focus trap, scroll lock, focus restore):
  - Title `Your compare link is ready`, description unchanged.
  - Contains the existing `CompareShareLink` input/copy control and the note
    `Your link carries only the films you pick. Nothing else.`
  - Footer action `Keep picking` closes the popup.
  - Initial focus lands on the read-only link input.
- Closing and reopening always renders the current selected picks. Removing
  back below 3 picks then reaching 3 again auto-opens once more.

### Recipient (`/compare/<ids>`)

- The page keeps the header, `Their picks` rail, and picker visible.
- After 3–5 picks, clicking `See our match` opens the full comparison result in
  an `OverlayDialog` over the picker instead of swapping the picker out:
  - Dialog title `Your film twin score` (id `compare-result-heading`).
  - Wide dialog (`sm:max-w-4xl`), scrollable body containing every existing
    result section: score/headline/summary, breakdown bars, shared ground,
    difference note, shared picks, films both would love, save and invite
    panels.
  - Footer has `Change picks` (with Lucide `ArrowLeft`) which closes the dialog
    and focuses the picker heading.
  - Escape/backdrop/X close behaves the same as `Change picks`; picks are kept
    and `See our match` reopens the result.
  - Initial focus lands on the dialog title.
- Signed-in save handoff (`?save=1`) still saves once, strips the query, and
  opens the result popup immediately with the saved state.

## Shared dialog behavior

- `useDialogFocus` only lets the top-most open dialog handle Escape and Tab
  trapping, so opening a film detail modal from inside the result popup and
  pressing Escape closes only the film modal. Closing the film modal restores
  focus inside the result popup; closing the result returns focus to the
  picker.
- `OverlayDialog` title headings accept programmatic focus (`tabIndex={-1}`)
  for initial focus selectors.
- `CompareResult` becomes dialog-body content: it no longer renders its own
  heading/Change picks row or focus effect; `CompareView` supplies those via the
  dialog header/footer.

## Constraints and non-goals

- No route, URL, engine, storage, API, or dependency changes.
- Keep all existing copy and visuals (red accent, flat strips, Lucide icons).
- Do not change Browse/For You filter dialog behavior beyond top-most dialog
  key handling.
- Remove the old below-grid creator link panel and the old inline result
  rendering path.

## Verification

- Typecheck, unit tests, integration tests, detector unchanged and passing.
- Update `kaze-compare-audit.mjs` and rerun the production-build browser audit:
  creator auto-open at 3 picks, top bar/open/reopen/close/Keep picking, link
  updates, copy feedback/fallback; recipient result popup with score/breakdown/
  cards/save/invite, Change picks, Escape/close, focus behavior; signed-in
  handoff; nested film modal from result popup closes only the film modal;
  1280/390/320 widths, dark/light, contrast, overflow, 44px targets.
