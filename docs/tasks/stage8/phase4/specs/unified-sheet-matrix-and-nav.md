---
column: in-progress
pr: 282
created: 2026-12-18T15:30:00-07:00
tags: [apps, feature, polish, code]
---

# Spec: unified sheet matrix board, merged header, and `html` migration

_From the [Stage 8 brief](../../phase1/briefs/tasks_app_redesign.md), phase 4 (spec 1 of 2). Builds
on Phase 2 ([stage-only-routing-and-pool-view](../../phase2/specs/stage-only-routing-and-pool-view.md))
and Phase 3 ([boolean-tag-filter](../../phase3/specs/boolean-tag-filter.md)). Folds in
[task-board-on-html](../../phase1/seeds/task-board-on-html.md), removing the last `innerHTML` lint
exception in `packages/apps/tasks`. One PR in `surfaces`._

## High-level goal

Replace the boxed per-phase cards, sticky Backlog sidebar, standalone phase view, and raw string
templates with a compact, Google-Sheets-inspired unified Stage table and merged two-row Stage +
Phase/Filter header — all rendered via `common-format/html` and `--spl-*` tokens.

## Related context

- Brief: [Stage 8 — Tasks app redesign](../../phase1/briefs/tasks_app_redesign.md)
- Seeds:
  - [stage-only-board-and-phase-filter](../../phase1/seeds/stage-only-board-and-phase-filter.md)
  - [condensed-sheet-matrix-board-ui](../../phase1/seeds/condensed-sheet-matrix-board-ui.md)
  - [task-board-on-html](../../phase1/seeds/task-board-on-html.md)
- Mockup reference: [tasks-app-redesign-mockup.html](../../phase1/spikes/tasks-app-redesign-mockup.html)
- Main files:
  - `packages/apps/tasks/src/shell/tasks-app.ts`, `shell.scss`
  - `packages/apps/tasks/src/element/tasks-nav.ts`, `nav.scss`
  - `packages/apps/tasks/src/element/task-board.ts`, `board.scss`, `dialogs.ts`
  - `packages/apps/tasks/src/element/task-board.test.ts`, `tasks-nav.test.ts`, `tasks-app.test.ts`
  - `eslint.config.ts` (verify no file-level `innerHTML` disable comments remain in `tasks`)

## Technical requirement

### 1. Merged two-row Stage + Phase/Filter header (`tasks-app.ts` & `tasks-nav.ts`)

- Combine Stage navigation and Phase/Tag filtering into **one compact bordered section** with two
  rows and **no separate border boxes or horizontal rule between them**:
  - **Row 1:** Stage tabs (`Stage N`, with `★` on the stage containing `current:`), subtle separator,
    `Backlog` tab with live pool count badge, `+ Stage` button, optional `Boards…` select (when
    non-stage boards exist), and live card count readout (`N cards` or `Showing X of Y`).
  - **Row 2 (on Stage view):** Phase filter pills (`All phases`, `P1 (k)`, `P2 ★ (k)`, …, `+ Phase`)
    on the left; `<spl-tasks-filter>` trigger (and collapsed active filter pill) on the right.
    Selecting a phase pill filters the rendered phase rows client-side (seeded from
    `extras.phaseFilter` when arriving via `?phase=<N>` or a legacy phase redirect).
- **Top bar:** Make **Settings** reachable from Stage view (previously gated on `body === 'board'`),
  alongside Refresh and the Check in button/dirty summary when uncommitted changes exist.
- Remove the old per-tab `<select>` phase dropdown and standalone top-strip `Set current` / `Close…`
  buttons from `<spl-tasks-nav>` (those move into each phase row's tucked `⋯` menu below).

### 2. Unified Sheet Matrix board (`task-board.ts` & `board.scss`)

- Render the Stage board as **one continuous `<table>`** (with horizontal scroll wrapper on narrow
  viewports) and **no `Phase` column**:
  - **Single `<thead>` row:** one `<th>` per manifest column (`Todo`, `In progress`, `Done`, …) with
    live column totals across the currently visible phases/cards.
  - **Per phase inside `<tbody>`:**
    1. A full-width `<tr class="phase-header-row">` (`<td colspan="${columns.length}">`) showing
       `Phase ${phase}`, optional `★ current` badge, visible/total card count, and a subtle `⋯`
       button opening the phase actions menu via `open-options-menu`:
       - `+ New <kind>` entries for every creatable kind in the manifest (opening `dialogs.openCreate`
         targeted at that phase's `boardPath`),
       - `Set as current phase` (disabled/marked when already current),
       - `Close phase…` and `Close stage…` (wired to the existing close dialog, targeting the
         manifest's `current:` pointer).
    2. If the phase has 0 cards, render **only** the `phase-header-row` (marked as a valid drop
       target with `data-board-path` so a dragged card can populate an empty phase).
    3. Otherwise, render `<tr class="phase-cards-row">` with one `<td data-column-id="..." data-board-path="...">`
       per column holding that phase's stacked compact cards (or a quiet `—` placeholder when empty).
- **Condensed 1-line cards:**
  - Single horizontal row (`min-height: 26px`, tight padding): kind left accent stripe
    (`data-kind-index`), compact monospace kind badge (`kindBadgeOf(card.kind)`), single-line
    truncated title (`frontmatterTitle ?? baseName`), inline compact status indicators (`●` dirty,
    `!` parseError, `⚠` warning, `⛔` blocked, `⇅` diverged, `✓` completed, `PR` chip, `repo`
    marker if tracked), and hover-revealed `⋯` button (always visible on touch/narrow viewports).
  - **Hide tag chips and repeated filenames on cards by default.** Expose title, filename/path,
    kind, and full tag list in the row's `title` tooltip.
- **Minimal card `⋯` menu (no `Move →` submenu clutter):**
  - Enable **Edit title…** and **Edit tags…** on Stage view (previously disabled outside Phase view).
  - Include divergence resolution (`Update onto latest` / `Take latest`) when `card.diverged` is
    set, **Move to stage…** (opens the compact Stage/Phase `<modal-dialog>` from `dialogs.ts` for
    cross-stage moves, e.g. Stage 7 → Stage 8), and **Move to Backlog** (`move-file` → `{ pool:
true }`).
  - **Remove** per-column and per-phase `Move to …` entries from the card menu (drag-and-drop
    handles within-stage column and phase moves without menu clutter).
- **Drag-and-drop (`enablePointerDrag`):**
  - Support dragging any non-tracked card across `<td>` column cells within a phase (`move` op),
    across phases (`move-file` op with destination `boardPath` + `column`), and onto collapsed empty
    `tr.phase-header-row--empty` rows (`move-file` into `defaultColumn`), preserving reference scan
    & fix prompts on file moves. Verified by unit tests and Jamie's
    [Phase 4 feel-check gate](../reviews/stage-8-phase-4-feel-check.md) (no browser tests added to
    default PR CI).
- **Remove retired surfaces:**
  - Remove the sticky `Unassigned` pool sidebar (`renderPoolSidebar`, `renderPoolCard`,
    `renderPoolToggle`, and `poolCollapsed` `localStorage` code).
  - Remove the old `hiddenTags` exclusion filter bar (`renderFilterBar`).
  - Keep `?path=` non-stage `Boards…` rendering as a single-board unified table (header + 1 cards
    row) and keep the tracked-card read-only preview modal and needs-attention strip working.

### 3. Complete `common-format/html` migration (`task-board-on-html`)

- Convert every render method in `packages/apps/tasks/src/element/task-board.ts` from string
  concatenation + `escapeHtml` onto `html` / `render` from `@stillpointlab/common-format/html`.
- Remove the file-level `eslint-disable` exception for `innerHTML` in `task-board.ts` and verify
  `npm run lint` (including `tooling/check-tokens.ts`) passes with zero exceptions in
  `packages/apps/tasks`.

## Non-goals

- The `/backlog` page UI itself (handled in sibling spec
  [separate-backlog-page](separate-backlog-page.md)).
- Replacing `window.confirm` dialogs (`the-board-asks-about-moved-links-in-its-own-dialog.md`
  remains a separate polish item).
- Full light/dark cross-host visual polish pass and Context Manager adoption (Phases 5–6).

## Acceptance / completion checklist

- [x] `task-board.ts` has zero `innerHTML` / `eslint-disable` escapes and renders via
      `common-format/html`.
- [x] Stage view renders the merged two-row header, single `<thead>`, `colspan` `Phase N` divider
      rows, tucked phase `⋯` actions, Settings in top bar, and 1-line condensed cards without tags
      or repeated filenames.
- [x] `<spl-tasks-filter>` filters visible cards across all phases live and updates header/column
      counts.
- [x] Unit tests (`task-board.test.ts`, `tasks-nav.test.ts`, `tasks-app.test.ts`) cover the unified
      table, merged header, `<spl-tasks-filter>`, `pointerDrag` drop targets, and `"Move to stage…"`
      modal.
- [x] `npm run check` passes across `surfaces`.
