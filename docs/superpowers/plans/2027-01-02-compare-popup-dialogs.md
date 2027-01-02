# Public Taste Compare Popup Dialogs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the creator's compare link and the recipient's comparison result as shared overlay popups instead of below-grid/inline content.

**Architecture:** Reuse `OverlayDialog` for both popups. Make `useDialogFocus` stack-aware so nested film modals close independently. Move `CompareResult`'s header/actions into the result dialog frame and turn the creator link panel into an auto-opening share dialog plus a top-bar `Share link` trigger.

**Tech Stack:** React + TypeScript + Tailwind CSS v4, existing `OverlayDialog`, `CompareView`, `CompareResult`, `CompareShareLink`.

**Spec:** `docs/superpowers/specs/2027-01-02-compare-popup-dialogs-design.md`

## Global Constraints

- No new dependencies, routes, storage, API, or engine changes.
- Keep existing copy/visual rules: red accent, flat strips, Lucide icons, 44px targets, contrast tokens.
- Public compare links carry only film IDs.
- Use `npm.cmd` on Windows; branch from `main`; never commit on `main`; exclude `docs/devops/` and `.unslop-anything/` from commits.

## Review Focus

- Third-pick auto-open must fire once per threshold crossing, not on signed-in prefilled load or after a dismissed dialog when adding a 4th film.
- Nested film detail modal inside the result popup: Escape/Tab must affect only the top dialog.
- Closing the result popup by any route (Change picks, X, backdrop, Escape) must preserve picks, return focus to the picker heading, and allow reopening.
- Mobile 320/390 bottom-sheet layout and result dialog scroll must avoid horizontal overflow and clipped controls.
- Signed-in handoff must still save once and show saved state plus toast with the result popup open.

---

### Task 1: Dialog stack and focusable dialog titles

**Files:**
- Modify: `src/hooks/useDialogFocus.ts`
- Modify: `src/components/OverlayDialog.tsx`

**Interfaces:**
- Consumes: existing `useDialogFocus(onClose, initialFocusSelector?)`
- Produces: same hook/component signatures; only top-most dialog handles Escape/Tab; title heading is focusable via negative tabindex.

- [ ] **Step 1: Implement top-most dialog key handling in `useDialogFocus.ts`**

Keep a module-level `dialogStack: symbol[]`. Inside the effect create `const dialogId = Symbol('dialog')`, push it, and in `handleKeyDown` return early unless `dialogStack[dialogStack.length - 1] === dialogId`. Remove the id in cleanup before focus restore.

- [ ] **Step 2: Make `OverlayDialog` title focusable in `OverlayDialog.tsx`**

Add `tabIndex={-1}` to the dialog `<h2 id={titleId}>` so a caller can pass `initialFocusSelector={`#${titleId}`}`.

- [ ] **Step 3: Static verify**

Run: `npm.cmd run typecheck`
Expected: exit 0.

- [ ] **Step 4: Commit**

```powershell
git add src/hooks/useDialogFocus.ts src/components/OverlayDialog.tsx
git commit -m "fix(dialogs): handle nested overlays and focusable titles"
```

### Task 2: Creator share popup and top bar

**Files:**
- Modify: `src/components/CompareView.tsx`

**Interfaces:**
- Consumes: `OverlayDialog`, `CompareShareLink`, existing `selectedIds`/`handleToggle`, `COMPARE_CONFIG.minFavorites`.
- Produces: creator branch renders top bar (`Pick N more...` / `Your compare link is ready.` + `Share link` button) and conditional share `OverlayDialog`; no below-grid panel.

- [ ] **Step 1: Add creator share dialog state and auto-open effect**

In `CompareView`: `const [shareOpen, setShareOpen] = useState(false);` and `wasBelowMinRef = useRef(selectedIds.length < minPicks)`. Add an effect that, when `!isInviteMode`, opens the dialog only when the count transitions from below `minPicks` to `>= minPicks`, updating the ref each run.

- [ ] **Step 2: Replace the creator below-grid block with a top bar**

Inside the creator branch, place a border-y bar above `ComparePicker`:
- `< minPicks`: `Pick {remaining} more {film|films} to unlock your compare link.`
- `>= minPicks`: `Your compare link is ready.` plus a `Share link` button (`Share2` icon) using the secondary button style.
Remove the old bottom unlock/ready panel.

- [ ] **Step 3: Render the share dialog**

When `shareOpen && selectedIds.length >= minPicks`, render `OverlayDialog`:
- `titleId="compare-link-heading"`, `title="Your compare link is ready"`, existing description.
- `widthClassName="sm:max-w-xl"`, `initialFocusSelector="input[readonly]"`.
- Body: `CompareShareLink ids={selectedIds} label="Your compare link" buttonLabel="Copy link" alwaysShowInput` and `<p>Your link carries only the films you pick. Nothing else.</p>`.
- Footer: `Keep picking` button closing the dialog.
- `onClose={() => setShareOpen(false)}`.

- [ ] **Step 4: Static verify**

Run: `npm.cmd run typecheck`
Expected: exit 0.

- [ ] **Step 5: Commit**

```powershell
git add src/components/CompareView.tsx
git commit -m "feat(compare): open creator share link in popup"
```

### Task 3: Recipient result popup

**Files:**
- Modify: `src/components/CompareView.tsx`
- Modify: `src/components/CompareResult.tsx`

**Interfaces:**
- Consumes: `OverlayDialog`, `CompareResult` result content.
- Produces: recipient page always renders header + Their picks + picker; result renders in `OverlayDialog` titled `Your film twin score` with `compare-result-heading` title id and footer `Change picks`; `CompareResult` no longer takes `onChangePicks` and renders no header/focus effect.

- [ ] **Step 1: Strip frame from `CompareResult.tsx`**

Remove `ArrowLeft`, `useEffect`, `useRef` imports, `headingRef` effect, top header row (eyebrow, h2, Change picks button), and `onChangePicks` prop. Change outer `<section aria-labelledby="compare-result-heading">` to `<div>`. Remove top margin on the score card so it sits at the top of the dialog body. Keep every result section, save/invite panels, and all copy unchanged.

- [ ] **Step 2: Render result in dialog in `CompareView.tsx`**

In invite mode, always render the picker section; remove the ternary that swapped picker for result. When `result` exists, render `OverlayDialog`:
- `titleId="compare-result-heading"`, `title="Your film twin score"`, `widthClassName="sm:max-w-4xl"`, `initialFocusSelector="#compare-result-heading"`.
- `onClose={handleCloseResult}` closing the dialog and focusing the picker heading.
- Body: `CompareResult` without `onChangePicks`.
- Footer: `Change picks` secondary button with `ArrowLeft` calling `handleCloseResult`.

Keep `showResult` initial signed-in handoff behavior and handoff effect unchanged. Keep picker selected state and `See our match` button; clicking opens dialog again.

- [ ] **Step 3: Static verify**

Run: `npm.cmd run typecheck` and `npm.cmd test`
Expected: typecheck exit 0; 50/50 unit tests pass.

- [ ] **Step 4: Commit**

```powershell
git add src/components/CompareView.tsx src/components/CompareResult.tsx
git commit -m "feat(compare): show recipient result in overlay dialog"
```

### Task 4: Browser audit updates and verification

**Files:**
- Local-only audit script: `C:\Users\abhim\AppData\Local\Temp\opencode\kaze-compare-audit.mjs`
- Local report: `.unslop-anything/visits/2027-01-01-2002-full-app.md`

**Interfaces:**
- Consumes: running production build on port 3100 backed by `TEST_DATABASE_URL`.
- Produces: passing audit evidence and report update.

- [ ] **Step 1: Update audit expectations**

Creator:
- After 3rd pick, wait for dialog `[role=dialog]` containing `Your compare link is ready`; assert no below-grid panel remains; focus is read-only link input.
- Close with `Keep picking`; assert picker still shows 3 selections and dialog closed; top bar has `Your compare link is ready.` + `Share link` button.
- Add 4th/5th picks; assert dialog does not auto-reopen; link in top-bar reopened dialog includes all picks.
- Copy works inside dialog (success + failure fallback); remove chip; close/reopen; link updates.
- Signed-in prefilled `/compare` with 3+ picks does not auto-open; `Share link` opens dialog.

Recipient:
- After 3 picks and `See our match`, result appears in `[role=dialog]`; underlying picker remains; title focused (`compare-result-heading`).
- Result dialog contains all existing sections: score/headline/breakdown/reasons/shared picks/both-love cards/save/invite.
- Open film modal from a both-love card inside result dialog; Escape closes only film modal, result dialog remains; Escape again closes result back to picker with picks retained and picker heading focused.
- `Change picks` closes result dialog to picker; `See our match` reopens; test close X and backdrop close maybe one of them.
- Signed-in handoff shows result dialog with saved state, URL cleaned, toast present, favorites merged, one PUT.
- Layout audits include share dialog and result dialog at 1280 dark/light, 390 dark, 320 light and no overflow/unnamed/under44/clipped/contrast failures.

- [ ] **Step 2: Build and run audit on dedicated server**

Run `npm.cmd run build`, start dedicated server launcher on port 3100 with `TEST_DATABASE_URL`, run audit with `KAZE_BASE=http://localhost:3100`.
Expected: all assertions pass, 0 failures, 0 console/API errors.

- [ ] **Step 3: Run full static verification**

Run `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run test:integration` with `MAIL_OTP_REQUIRED=true`, and detector on `src index.html`.
Expected: typecheck clean, 50/50 unit, 82/82 integration, 0 detector findings.

- [ ] **Step 4: Update visit report and commit audit-only changes? No repo code changes expected**

Update `.unslop-anything/visits/2027-01-01-2002-full-app.md` with the popup follow-up section and evidence paths. Do not commit `.unslop-anything/`.

- [ ] **Step 5: Merge to local main**

Checkout `main`, `git merge --no-edit feat/compare-popup-dialogs`, leave unpushed. Stop audit server and restart dev server for local testing.
