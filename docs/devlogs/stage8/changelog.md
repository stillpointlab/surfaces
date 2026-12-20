# Stage 8: Tasks App Redesign Changelog

- **Dates:** 2026-12-18 – (open)
- **Stage Tag:** TBD _(filled with `stage8-complete` at stage close)_

> Agent-drafted from evidence (merged PRs, git history, task cards). Appended per phase at phase
> close. Regenerable at any time; see [devlogs](../README.md). Reflections do NOT belong here — they
> go in `reflections.md`.

> The stage's theme is the
> [Tasks app redesign brief](../../tasks/stage8/phase1/briefs/tasks_app_redesign.md): redesigning
> `@stillpointlab/tasks-app` around a compact unified Stage sheet-matrix board with an inline phase
> filter, a separate `/backlog` page, and an infix boolean tag filter with a visual group builder,
> folding `task-board-on-html` into the rewrite.

---

## Phase 1: Planning, mockup spike, specs, and dev tooling (`stage8-phase1-complete`)

Range: 2026-12-18 (`8bd8ae4`..`2efa336`). Three merges
([#272](https://github.com/stillpointlab/surfaces/pull/272),
[#273](https://github.com/stillpointlab/surfaces/pull/273),
[#274](https://github.com/stillpointlab/surfaces/pull/274)).

### Shipped

- Opened Stage 8 with the redesign seeds, interactive mockup spike
  ([tasks-app-redesign-mockup.md](../../tasks/stage8/phase1/spikes/tasks-app-redesign-mockup.md) and
  `tasks-app-redesign-mockup.html`), the
  [Stage 8 brief](../../tasks/stage8/phase1/briefs/tasks_app_redesign.md), and three tasks-app seeds
  transferred from Context Manager (`task-title-polish`, `check-in-diff`, `phase-close-ritual`)
  ([#272](https://github.com/stillpointlab/surfaces/pull/272)).
- Added specs for Phases 2–6 and Jamie's Phase 4 feel-check review gate
  ([#273](https://github.com/stillpointlab/surfaces/pull/273)).
- Added `.yaml` formatting to Prettier and the `check:tasks` lint guard (`tooling/check-tasks.ts`,
  `tooling/check-tasks.test.ts`) ([#274](https://github.com/stillpointlab/surfaces/pull/274)).

### Decisions

Recorded in the [Stage 8 brief](../../tasks/stage8/phase1/briefs/tasks_app_redesign.md) ("Decided",
2026-12-18):

- Fold `task-board-on-html` into Phase 4's board rewrite rather than running a separate pre-pass.
- Remove within-stage `Move` menus and use a single flat `"Move to stage…"` modal for `/backlog` and
  cross-stage moves (dropping `HostMenu` submenu work).
- Ship the infix-only boolean tag filter engine and `<spl-tasks-filter>` in Phase 3 so Phase 4's
  Stage board and `/backlog` page plug straight into it.
- Keep Context Manager adoption (`{ type: 'pool' }` overlay + pin bump) as Phase 6.
- No default-CI Playwright browser tests for `tasks`; rely on jsdom unit tests and Jamie's Phase 4
  feel-check gate.

---

## Phase 2: Stage-only routing, `/backlog` pool view, and `"Phase N"` row labels (`stage8-phase2-complete`)

Range: 2026-12-18 – 2026-12-19 (`2efa336`..`2f8faed`). One feature merge
([#275](https://github.com/stillpointlab/surfaces/pull/275): 20 files changed, +615/−170). Note:
`docs/tasks/tasks.yaml`'s `current:` pointer remains on Stage 7 Phase 5 while Stage 7 close is
tracked separately.

### Shipped

- [Stage-only routing and pool view](../../tasks/stage8/phase2/specs/stage-only-routing-and-pool-view.md)
  ([#275](https://github.com/stillpointlab/surfaces/pull/275)):
  - Added `SharedTaskBacklogState`, `projectResolvedBacklog`, `projectTasksBacklog`, `{ type: 'pool' }`
    in `TasksViews` / `tasksCore.project`, and strict `tasksViewSchema` validation.
  - Updated `tasksPages` so landing `''` redirects to `/stage/:stage`, `/stage/:stage` parses
    optional `?phase=<N>` into `extras.phaseFilter` and `extras.nav.current.phase` (ignoring invalid
    values as `null`), `/stage/:stage/phase/:phase` and legacy `?path=<phasePath>` redirect
    permanently to `/stage/:stage?phase=:phase`, and `/backlog` serves `{ type: 'pool' }` with title
    `'Backlog — Tasks'`.
  - Extended `TasksNavCurrent` (`backlog?: boolean`), `TasksNavLinks` (`backlog()` and updated
    `phase()` via `pageHref`), `TasksShellView`, `currentOf`, and `leavesPage` (refresh never leaves
    `/backlog`).
  - Changed `projectResolvedStage` phase row `label` to `` `Phase ${board.phase}` `` while keeping
    `"Stage N — Phase M"` on `SharedTaskBoardDescriptor.label`.
  - Added minimal `.tasks-backlog-placeholder` handling in `<spl-tasks-app>` for `{ type: 'pool' }`
    and updated `@stillpointlab/tasks-app` and `@stillpointlab/local-host` tests and docs.
  - Opened [Stage 8 follow-ups](followups.md).

### Testing & review

- Verified `npm run lint` (`eslint`, `check-tokens`, `check:tasks`), `npm run format`,
  `npm run typecheck`, `npm run build`, all 31 test files in `@stillpointlab/tasks-app`, and all 4
  app test files (90 tests) in `@stillpointlab/local-host`, plus GitHub Actions CI on PR #275.

### Deferred

- See [followups.md](followups.md#phase-2): `<spl-tasks-app>` uses a minimal placeholder for
  `{ type: 'pool' }` and `/stage/:stage?phase=<N>` does not yet filter rendered rows (both
  intentionally deferred to Phase 4); plus a pre-existing macOS-only symlink test failure noted in
  passing (`packages/hosts/local/src/server/journal/host.test.ts`).

---

## Phase 3: Boolean tag filter engine and `<spl-tasks-filter>` (`stage8-phase3-complete`)

Range: 2026-12-19 (`2f8faed`..`6034140`, plus closeout PR). One feature merge
([#278](https://github.com/stillpointlab/surfaces/pull/278): 13 files changed, +1,621/−10) plus
Phase 3 closeout and follow-up drain.

### Shipped

- [Boolean tag filter (infix parser and visual group builder)](../../tasks/stage8/phase3/specs/boolean-tag-filter.md)
  ([#278](https://github.com/stillpointlab/surfaces/pull/278)):
  - Added pure, DOM-free boolean tag filter engine (`packages/apps/tasks/src/tagFilter.ts`, exported
    from `.`, tested in `tagFilter.test.ts`): `UNTAGGED_TAG = '(untagged)'`, AST types,
    `emptyTagFilter()`, `isTagFilterEmpty()`, `parseTagFilter()` returning `Result<TagFilterGroup>`
    (infix-only `AND`/`OR`/`NOT`, parentheses, case normalization, `TASKS_FILTER_MIXED_OPERATORS`,
    `TASKS_FILTER_SYNTAX_ERROR`), canonical `serializeTagFilter()`, and inclusion-based
    `matchesTagFilter()`.
  - Added `<spl-tasks-filter>` light-DOM element (`packages/apps/tasks/src/element/tag-filter.ts`,
    `tag-filter.scss`, exported from `./element`, tested in `tag-filter.test.ts`) built on
    `common-format/html` and `--spl-*` tokens: collapsed default with active summary pill + clear,
    expanded infix input (`Apply` / `Enter` / `Clear`, inline `role="alert"` error preserving user
    text and active AST) synced bidirectionally with the recursive visual group builder, emitting
    bubbling, composed `filter-change` events, without pulling core/zod into `./element`.
  - Updated `tooling/gen-styles.ts` to camelCase hyphenated SCSS filenames (`tag-filter.scss` →
    `tagFilterStyles`).
- **Follow-up drain (Phase 3 closeout):**
  - Fixed macOS/BSD symlink rename behavior in `packages/hosts/local/src/server/port.ts` (`moveSymlink`
    using `readlink` + atomic `symlink` + `unlink` instead of `link(2)`, which follows symlinks on
    macOS), resolving the pre-existing macOS failure in `packages/hosts/local/src/server/journal/host.test.ts`
    and adding a direct unit test in `port.test.ts`.

### Testing & review

- Verified `npm run lint` (`eslint`, `check-tokens`, `check:tasks`), `npm run format`,
  `npm run typecheck`, `npm run build`, all 33 test files (879 tests) in `@stillpointlab/tasks-app`,
  `journal/host.test.ts` (30 tests) and `port.test.ts` (86 tests) in `@stillpointlab/local-host` on
  macOS, and GitHub Actions CI.

### Deferred

- See [followups.md](followups.md#phase-3): `<spl-tasks-filter>` wiring into `<spl-task-board>` and
  `<spl-tasks-backlog>` carries to Phase 4 (alongside Phase 2's backlog placeholder and `phaseFilter`
  wiring), and cross-host light/dark theme polish carries to Phase 5.

---

## Phase 4: Unified Sheet Matrix, `/backlog` page, confirm modals, and feel-check polish (`stage8-phase4-complete`)

Range: 2026-12-19 (`0e758bd`..`c7e6e95`, plus closeout PR). Six merges
([#282](https://github.com/stillpointlab/surfaces/pull/282),
[#283](https://github.com/stillpointlab/surfaces/pull/283),
[#285](https://github.com/stillpointlab/surfaces/pull/285),
[#287](https://github.com/stillpointlab/surfaces/pull/287),
[#288](https://github.com/stillpointlab/surfaces/pull/288),
[#289](https://github.com/stillpointlab/surfaces/pull/289)). Updated `docs/tasks/tasks.yaml`'s
`current:` pointer to Stage 8 Phase 5 (Stage 7 closed at `stage7-complete`).

### Shipped

- [Unified sheet matrix board, merged header, and `common-format/html` migration](../../tasks/stage8/phase4/specs/unified-sheet-matrix-and-nav.md)
  ([#282](https://github.com/stillpointlab/surfaces/pull/282)):
  - Rewrote `<spl-task-board>` onto a unified Sheet Matrix `<table>` (single `<thead>` with live
    column counts, full-width `colspan` `Phase N` divider rows with tucked `⋯` phase menu,
    collapsed empty phase drop targets, compact 1-line cards with tags/paths in hover tooltips,
    minimal card `⋯` menu with `Edit title…`, `Edit tags…`, `"Move to stage…"` `<modal-dialog>`,
    and `Move to Backlog`), retiring the sticky Unassigned sidebar and old `hiddenTags` filter bar.
  - Completed `common-format/html` migration in `task-board.ts` and removed its file-level
    `innerHTML` `eslint-disable` exception.
  - Wired `<spl-tasks-nav>`, `<spl-tasks-app>`, top-bar Settings & Check in, client-side phase
    filtering seeded from `extras.phaseFilter`, and live `<spl-tasks-filter>` integration.
- [Separate `/backlog` page (`<spl-tasks-backlog>`)](../../tasks/stage8/phase4/specs/separate-backlog-page.md)
  ([#283](https://github.com/stillpointlab/surfaces/pull/283)):
  - Built `<spl-tasks-backlog>` (`tasks-backlog.ts`, `backlog.scss`, exported from `./element`
    without pulling core/zod/yaml) with priority ranks, dense 1-line rows, drag + `↑`/`↓`
    reordering (safely disabled with tooltip while tag filter is active), `+ New seed`, minimal
    card menu with shared `"Move to stage…"` modal, read-only tracked preview, Settings, and
    `"Tasks check-in: Backlog"` check-in wiring in `<spl-tasks-app>`.
- [Replace `window.confirm` with `<modal-dialog>`](../../tasks/stage8/phase4/seeds/the-board-asks-about-moved-links-in-its-own-dialog.md)
  ([#285](https://github.com/stillpointlab/surfaces/pull/285)):
  - Added reusable `confirm(request)`, `confirmMovedLinks(paths)`, and `confirmDiscardChanges()`
    helpers on `BoardDialogs` (`dialogs.ts`) using `<modal-dialog id="confirm-dialog">`, replacing
    all 4 `window.confirm` calls across `task-board.ts` and `tasks-backlog.ts` (zero native
    browser confirm/prompt/alert calls remain in `@stillpointlab/tasks-app`).
- [Phase 4 mid-stage feel check](../../tasks/stage8/phase4/reviews/stage-8-phase-4-feel-check.md)
  ([#287](https://github.com/stillpointlab/surfaces/pull/287)) and feel-check polish merges:
  - **Backlog drop-line indicator & drag edge auto-scroll**
    ([#288](https://github.com/stillpointlab/surfaces/pull/288)): fixed kind-stripe `box-shadow`
    overwriting `.backlog-row.drag-over`, added full-width `3px` `$primary-color` before/after
    midpoint insertion bar (`data-drop-position`), added `requestAnimationFrame` edge auto-scroll
    to `enablePointerDrag` (`packages/common/src/pointer-drag.ts`) for both `/backlog` and Stage
    Sheet Matrix, and logged the `local-host` card Edit/Back UX seed
    (`docs/tasks/unassigned/seeds/local-host-card-edit-and-back-nav.md`).
  - **Single-row unified `Filter ▾` drawer & tag autocomplete**
    ([#289](https://github.com/stillpointlab/surfaces/pull/289)): collapsed the header to a single
    compact row when unfiltered, lifted `+ Phase` right next to `+ Stage` on Row 1, moved Phase
    filter pills alongside Tags inside `<spl-tasks-filter>`'s unified `Filter ▾` drawer with
    collapsed summary pills & active count badge, added infix tag/operator autocomplete with live
    card counts, added non-blocking unknown-tag warnings with one-click typo replacement
    (`collectTagFilterTags`, `findUnknownTags`, `suggestClosestTag`), and replaced the visual
    builder's `<select>` with a bounded searchable tag combobox.

### Testing & review

- Verified `npm run lint` (`eslint`, `check-tokens`, `check:tasks`), `npm run format`,
  `npm run typecheck`, `npm run build`, all `@stillpointlab/tasks-app` and `pointer-drag` unit
  tests (including `entries.test.ts` verifying `./element` stays free of core/zod/yaml), GitHub
  Actions CI across PRs #282–#289, and Jamie's manual feel check in the local host (#287).

### Deferred

- See [followups.md](followups.md#phase-4): cross-host light/dark theme polish and release-walk /
  validation updates carry to Phase 5 (`light-dark-theme-and-local-validation`), and `local-host`
  card Edit/Back navigation is tracked as an unassigned seed
  (`local-host-card-edit-and-back-nav.md`).

---

## Phase 5: Light/dark theme polish, responsive layout, release walk, and Stage 8 validation (`stage8-phase5-complete`)

Range: 2026-12-19 (`a4eb45b`..`50a6791`, plus closeout PR). One Tasks polish & validation merge
([#297](https://github.com/stillpointlab/surfaces/pull/297)). Updated `docs/tasks/tasks.yaml`'s
`current:` pointer to Stage 8 Phase 6.

### Shipped

- [Light/dark theme polish and local host validation](../../tasks/stage8/phase5/specs/light-dark-theme-and-local-validation.md)
  ([#297](https://github.com/stillpointlab/surfaces/pull/297)):
  - **Light & dark visual pass (`--spl-*` tokens only):** upgraded the 6-kind accent stripe palette
    in `board.scss` and `backlog.scss` so every kind is legible in both themes (including `$primary-blue`
    for `brief` instead of `$border-dark`), improved `★ current` badge contrast (`$success-bg` +
    `$success-color`), replaced opacity-dimmed empty phase rows with muted surface/title tokens,
    raised resting opacity of tucked `⋯` and `↑`/`↓` row actions to `0.55`, highlighted drop
    targets and the backlog `3px` insertion bar with `$focus-ring`, added dark-mode modal border
    and `--spl-overlay-scrim` / `--spl-overlay-shadow` tokens (`modal.scss`, `theme.css`,
    `harness.css`), standardized `2px solid $focus-ring` focus rings, styled `<select> option`
    surfaces for Firefox dark mode, and fixed `.tag-add-row` horizontal alignment in `Card tags`.
  - **Responsive layout (`1280px`, `768px`, `360px`):** flattened `.tasks-nav` via
    `display: contents` inside `.tasks-header-bar` (`shell.scss`) so the card counter and
    `Filter ▾` bar wrap cleanly, set `min-width: 640px` on `table.sheet-matrix` for clean
    horizontal table scroll at `768px` and `360px`, stacked `.explorer` above `.pane` at `<= 640px`
    in `page.scss`, clamped filter pills/inputs/popovers to viewport bounds, and made Board settings
    rows/add-lines/pickers wrap cleanly without clipping at `360px`.
  - **Release walk & validation docs:** updated Section 5 (`Tasks`) of
    [local-host-release-walk.test.md](../../tasks/unassigned/tests/local-host-release-walk.test.md)
    and created [stage-8-validation.test.md](../../tasks/stage8/phase5/tests/stage-8-validation.test.md)
    for Jamie's manual feel check.

### Testing & review

- Verified 36/36 Chromium light & dark visual and DOM geometry checks against the built local host
  at `1280px`, `768px`, and `360px` (zero viewport, popover, or modal overflows).
- Verified `npm run lint` (`eslint`, `check-tokens`, `check:tasks`), `npm run format`,
  `npm run typecheck`, `npm test` (5,171 tests across 279 files), `npm run build`, and
  `@stillpointlab/tasks-app/element` external import boundary (zero `core`/`zod`/`yaml`), plus
  GitHub Actions CI on PR #297.

### Deferred

- See [followups.md](followups.md#phase-5): manual Firefox light/dark eyeball check is carried to
  [stage-8-validation.test.md](../../tasks/stage8/phase5/tests/stage-8-validation.test.md) (Section
  5), and Context Manager adoption & theming verification rides Phase 6
  (`context-manager-adopts-tasks-redesign`).

---

## Phase 6: Context Manager adoption (+ quick-win backlog pin bump) and post-redesign seed audit (`stage8-phase6-complete`)

Range: 2026-12-19 (`4e3a0cb`..`eefaaa5`, plus closeout PR; and
[stillpointlab/context-manager#1412](https://github.com/stillpointlab/context-manager/pull/1412)).
Two merges: [context-manager#1412](https://github.com/stillpointlab/context-manager/pull/1412) and
[surfaces#300](https://github.com/stillpointlab/surfaces/pull/300).

### Shipped

- [Context Manager adopts the Stage 8 Tasks redesign](../../tasks/stage8/phase6/specs/context-manager-adopts-tasks-redesign.md)
  ([context-manager#1412](https://github.com/stillpointlab/context-manager/pull/1412)):
  - Bumped Context Manager's `packages/surfaces` submodule pin from `348cc5a` to `49ecd71`, adopting
    both the Stage 8 Tasks redesign (Phases 1–5) and the Phase 7 quick-win backlog batch
    ([#290](https://github.com/stillpointlab/surfaces/pull/290),
    [#291](https://github.com/stillpointlab/surfaces/pull/291),
    [#293](https://github.com/stillpointlab/surfaces/pull/293),
    [#294](https://github.com/stillpointlab/surfaces/pull/294),
    [#295](https://github.com/stillpointlab/surfaces/pull/295),
    [#296](https://github.com/stillpointlab/surfaces/pull/296)).
  - Added `SharedTaskBacklogState` (`src/shared/interfaces/tasks.types.ts`) and `view.type === 'pool'`
    support in `TaskBoardService` (`loadForView`, `viewWithIds`, `isPoolView`) overlaying
    `goodPublicId`, `tracked`, `changed`, `dirty`, `diverged`, `checkinPrUrl`, `prState`,
    `pool.order`, and `housekeeping` onto `state.pool`, plus accepting `reorder-pool` on `/backlog`.
  - Added Backlog-scoped check-in support (`boardPath === pool.path`, default title
    `"Tasks check-in: Backlog"`) in `TasksCheckinService` (`boardGoods`, `enqueueCheckin`).
  - Updated client `boardOps.ts` (`TasksViewState`, `remember()` for `SharedTaskBacklogState`),
    `tasksApp.ts` (`leavesPage` stays on `/backlog`; check-in + refresh), `repo-tree.ts` (`boardHref`
    links phase folders directly to `/stage/:stage?phase=:phase`), and `tasks.scss` (removed retired
    `--spl-tasks-app-sticky-top` sticky-sidebar rule).
- **Post-redesign `tasks` seed audit**
  ([#300](https://github.com/stillpointlab/surfaces/pull/300)):
  - Closed 3 completed/superseded seeds into `docs/tasks/stage8/phase6/seeds/` with `column: done`,
    removed them from `docs/tasks/unassigned/order.yaml`, and updated all relative doc links:
    [board-theme-pass](../../tasks/stage8/phase6/seeds/board-theme-pass.md),
    [task-title-polish](../../tasks/stage8/phase6/seeds/task-title-polish.md), and
    [card-context-menu](../../tasks/stage8/phase6/seeds/card-context-menu.md).
  - Updated remaining open seeds ([a-tasks-page-whose-phase-is-gone](../../tasks/unassigned/seeds/a-tasks-page-whose-phase-is-gone.md),
    [backlog-view](../../tasks/unassigned/seeds/backlog-view.md),
    [dark-scheme-pass](../../tasks/unassigned/seeds/dark-scheme-pass.md)) and re-ranked the
    remaining `tasks`-related seeds in `docs/tasks/unassigned/order.yaml`.

### Testing & review

- **Context Manager:** verified `npm run build`, `npm run typecheck`, `npm run lint`,
  `npm run format:code`, 137/137 pre-commit affected test files (3,300/3,300 tests, including
  updated `project.tasks.routes.test.ts`, `tasksApp.test.ts`, `boardOps.test.ts`,
  `board.service.test.ts`, and `checkin.service.test.ts`), and 433/434 full-suite test files
  (6,470/6,471 tests; 1 pre-existing unrelated Node 24 stack overflow in `unifiedDiff.test.ts`).
- **Live browser verification against Context Manager (`e2e:server`, connected read-only to
  `stillpointlab/surfaces`):**
  - Stage 8 Tasks (light & dark): stage-only landing (`""` → `/stage/8`), `301` redirect
    `/stage/8/phase/6` → `/stage/8?phase=6`, single-row merged header + Sheet Matrix + unified
    `Filter ▾` drawer, `/backlog` (75 tracked items, reorder, `"Tasks check-in: Backlog"` review
    dialog), and zero page errors.
  - Quick-win backlog batch (#290, #291, #294, #295): dark `.ts` syntax colours across preview,
    editor, and diff (`--spl-code-*` reaching all three); unchanged light `.ts` colours; Markdown
    preview code-block copy button (copies without fences, `"Copied"` state + 2s revert); `Cmd+C`
    selection across code blocks preserving Markdown source; rich-view `## `, inline backtick, and
    ` ```ts ` + Enter shortcuts; `@` suggestions popup picking on Enter and Tab in normal and Vim
    keymap modes.
- **Surfaces:** verified `npm run check:tasks` and `npm run format` on PR #300.

### Deferred

- See [followups.md](followups.md#phase-6): Jamie's manual Stage 8 validation
  ([stage-8-validation.test.md](../../tasks/stage8/phase5/tests/stage-8-validation.test.md)) and
  live-prod eyeball of broken inventory zone YAML `"Open in editor"` (#291, which requires S3
  writes unavailable in the unauthenticated local dev slot) precede the `stage8-complete` tag.
