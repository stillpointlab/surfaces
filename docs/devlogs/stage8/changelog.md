# Stage 8: Tasks App Redesign Changelog

- **Dates:** 2026-12-18 – 2026-12-21
- **Stage Tag:** `stage8-complete`, on the merge of the stage's close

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

Range: 2026-12-18 – 2026-12-19 (`2efa336`..`efea3e5`). Two merges
([#275](https://github.com/stillpointlab/surfaces/pull/275): 20 files changed, +615/−170; and
Phase 2 closeout [#276](https://github.com/stillpointlab/surfaces/pull/276)). Note:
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

Range: 2026-12-19 (`efea3e5`..`0e758bd`). Two merges
([#278](https://github.com/stillpointlab/surfaces/pull/278): 13 files changed, +1,621/−10; and
Phase 3 closeout and follow-up drain [#279](https://github.com/stillpointlab/surfaces/pull/279)).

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

Range: 2026-12-19 (`0e758bd`..`a4eb45b`). Seven merges
([#282](https://github.com/stillpointlab/surfaces/pull/282),
[#283](https://github.com/stillpointlab/surfaces/pull/283),
[#285](https://github.com/stillpointlab/surfaces/pull/285),
[#287](https://github.com/stillpointlab/surfaces/pull/287),
[#288](https://github.com/stillpointlab/surfaces/pull/288),
[#289](https://github.com/stillpointlab/surfaces/pull/289),
[#292](https://github.com/stillpointlab/surfaces/pull/292)). Updated `docs/tasks/tasks.yaml`'s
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

Range: 2026-12-19 (`a4eb45b`..`4e3a0cb`). Two merges
([#297](https://github.com/stillpointlab/surfaces/pull/297) and Phase 5 closeout
[#298](https://github.com/stillpointlab/surfaces/pull/298)). Updated `docs/tasks/tasks.yaml`'s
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

Range: 2026-12-19 (`4e3a0cb`..`6c3e13b`; and
[stillpointlab/context-manager#1412](https://github.com/stillpointlab/context-manager/pull/1412)).
Three merges: [context-manager#1412](https://github.com/stillpointlab/context-manager/pull/1412),
[surfaces#300](https://github.com/stillpointlab/surfaces/pull/300), and Phase 6 closeout
[surfaces#301](https://github.com/stillpointlab/surfaces/pull/301).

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
  - Updated remaining open seeds ([a-tasks-page-whose-phase-is-gone](../../../packages/apps/tasks/docs/tasks/stage1/phase3/bugs/a-tasks-page-whose-phase-is-gone.md),
    `backlog-view`,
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

---

## Phase 7: Backlog items outside the tasks app (`stage8-phase7-complete`)

Range: 2026-12-19 – 2026-12-20 (`bef3ddc`..`1553bf2`, and Context Manager's pin,
[context-manager#1413](https://github.com/stillpointlab/context-manager/pull/1413)). Worked
alongside Phases 4–6 by a second agent, on a list Jamie agreed: anything that fits inside a phase,
one task per pull request, nothing in `packages/apps/tasks`. Forty merges in surfaces
([#290](https://github.com/stillpointlab/surfaces/pull/290),
[#291](https://github.com/stillpointlab/surfaces/pull/291),
[#293](https://github.com/stillpointlab/surfaces/pull/293)–[#296](https://github.com/stillpointlab/surfaces/pull/296),
[#299](https://github.com/stillpointlab/surfaces/pull/299),
[#303](https://github.com/stillpointlab/surfaces/pull/303)–[#334](https://github.com/stillpointlab/surfaces/pull/334),
[#336](https://github.com/stillpointlab/surfaces/pull/336))
and, in Context Manager,
[context-manager#1411](https://github.com/stillpointlab/context-manager/pull/1411) and the pin.

### Shipped

First batch (2026-12-19), pinned by Context Manager in Phase 6:

- [Headings, code spans and code fences typed as markdown](../../tasks/stage8/phase7/seeds/good-editor-expansion.md)
  in the md editor's rich view ([#290](https://github.com/stillpointlab/surfaces/pull/290)).
- [A zone's parse error links to its editor](../../tasks/stage8/phase7/specs/a-zones-parse-error-links-to-its-editor.md)
  ([#291](https://github.com/stillpointlab/surfaces/pull/291)).
- [A note's link to a file in the folder opens it in the page](../../tasks/stage8/phase7/seeds/markdown-relative-links.md),
  in the local host ([#293](https://github.com/stillpointlab/surfaces/pull/293)).
- [The code's colours read in a dark scheme](../../tasks/stage8/phase7/specs/code-colours-in-a-dark-scheme.md)
  ([#294](https://github.com/stillpointlab/surfaces/pull/294), with Context Manager's theme in
  [context-manager#1411](https://github.com/stillpointlab/context-manager/pull/1411)).
- [A copy button on the preview's code blocks](../../tasks/stage8/phase7/specs/a-copy-button-on-a-previews-code-blocks.md)
  ([#295](https://github.com/stillpointlab/surfaces/pull/295)).
- The closed stages' boards hold only finished cards: four stage 6 and stage 7 cards were marked
  done, and a spike and three seeds went back to the pool with a note of what each still holds
  ([#299](https://github.com/stillpointlab/surfaces/pull/299)).

Second batch (2026-12-20), built:

- **md editor.**
  [Ctrl-click follows a link](../../tasks/stage8/phase7/seeds/good-editor-ctrl-click.md), with a
  `link-follow` event a host may take and a hint on the link
  ([#309](https://github.com/stillpointlab/surfaces/pull/309)).
  [A picture beside a note shows](../../tasks/stage8/phase7/seeds/a-picture-beside-a-note-in-the-editor.md),
  with an `image-resolve` event and `refreshImages()`
  ([#312](https://github.com/stillpointlab/surfaces/pull/312)).
  [A save keeps what its block holds](../../tasks/stage8/phase7/specs/an-md-save-keeps-what-its-block-holds.md):
  seven cases where a save lost content, and a `table-align` plugin
  ([#324](https://github.com/stillpointlab/surfaces/pull/324)).
- **sheet editor.**
  [A save keeps the file](../../tasks/stage8/phase7/specs/a-sheet-save-keeps-the-file.md): the
  envelope's text and the body's own style
  ([#307](https://github.com/stillpointlab/surfaces/pull/307)). Three faults the walk found:
  [a toolbar button that disables itself keeps the focus in the editor](../../tasks/stage8/phase7/specs/a-sheet-button-that-disables-itself-keeps-the-focus.md)
  ([#325](https://github.com/stillpointlab/surfaces/pull/325)),
  [a drag past the grid's edge keeps its rectangle](../../tasks/stage8/phase7/specs/a-sheet-drag-past-the-grids-edge-keeps-its-rectangle.md)
  ([#326](https://github.com/stillpointlab/surfaces/pull/326)) and
  [the grid's copy and paste keys work in Firefox](../../tasks/stage8/phase7/specs/the-sheet-grids-copy-and-paste-in-firefox.md)
  ([#327](https://github.com/stillpointlab/surfaces/pull/327)).
- **image editor.**
  [A save's full-size work is done in a worker](../../tasks/stage8/phase7/specs/the-image-editor-saves-off-the-main-thread.md),
  by the root README's "Workers" convention
  ([#314](https://github.com/stillpointlab/surfaces/pull/314)).
- **inventory app.**
  [A number the browser could not read is refused](../../tasks/stage8/phase7/specs/an-inventory-number-the-browser-cannot-read.md),
  found by the walk of the inventory plan
  ([#320](https://github.com/stillpointlab/surfaces/pull/320)).
- **`<spl-icon>`.**
  [A `decorative` attribute](../../tasks/stage8/phase7/specs/an-icon-that-is-a-picture.md) for an
  icon that is a picture, on six tags; the default stays a button
  ([#311](https://github.com/stillpointlab/surfaces/pull/311)).
- **Formats under the markup lint rule**:
  [every format sets markup through `render`](../../tasks/stage8/phase7/seeds/formats-under-the-markup-rule.md)
  ([#313](https://github.com/stillpointlab/surfaces/pull/313)).
- **Shared tests.** `describeSaveKeepsFile`, one "a save without an edit keeps the file" test for
  each editor, with the cases each editor is known to fail
  ([#303](https://github.com/stillpointlab/surfaces/pull/303)), and
  [`describeUrlRoute`](../../tasks/stage8/phase7/seeds/a-test-a-host-runs-against-its-own-url.md),
  what a host's URL route owes a format, run by the local host at its handler and over HTTP
  ([#310](https://github.com/stillpointlab/surfaces/pull/310)).

Second batch, written and not built:

- **Reviews.**
  [A save without an edit](../../tasks/stage8/phase7/reviews/a-save-without-an-edit.md), every
  editor's round trip with its findings ranked
  ([#303](https://github.com/stillpointlab/surfaces/pull/303)), and
  [a dark scheme audit of every format](../../tasks/stage8/phase7/reviews/a-dark-scheme-audit.md),
  as a fix list ([#305](https://github.com/stillpointlab/surfaces/pull/305)).
- **Spikes.**
  [Export As and its settings](../../tasks/stage8/phase7/spikes/export-as-and-its-settings.md)
  ([#306](https://github.com/stillpointlab/surfaces/pull/306)),
  [how the icons are made](../../tasks/stage8/phase7/spikes/how-the-icons-are-made.md)
  ([#317](https://github.com/stillpointlab/surfaces/pull/317)),
  [what deleting an app does](../../tasks/stage8/phase7/spikes/what-deleting-an-app-does.md)
  ([#318](https://github.com/stillpointlab/surfaces/pull/318)),
  [the local host's listing on a large folder](../../tasks/stage8/phase7/spikes/the-local-hosts-listing-on-a-large-folder.md)
  ([#319](https://github.com/stillpointlab/surfaces/pull/319)),
  [one look for the apps' buttons and fields](../../tasks/stage8/phase7/spikes/one-look-for-the-apps-buttons-and-fields.md)
  ([#322](https://github.com/stillpointlab/surfaces/pull/322)) and
  [a PDF signature that can be verified](../../tasks/stage8/phase7/spikes/a-pdf-signature-that-can-be-verified.md)
  ([#323](https://github.com/stillpointlab/surfaces/pull/323)).
- **Specs, each with a recommended answer to each of its questions, and not built.** On 2026-12-20
  Jamie put five of them in phase 8, to build before the stage closes, and sent three back to the
  pool (the revert, the errors and the PDF's find). A fourth, the files git ignores, went back
  the same day, when his answers opened two larger questions:
  [revert a changed file](../../tasks/unassigned/specs/revert-a-changed-file.md)
  ([#304](https://github.com/stillpointlab/surfaces/pull/304)),
  [errors at their line and column](../../tasks/unassigned/specs/errors-at-their-line-and-column.md)
  ([#315](https://github.com/stillpointlab/surfaces/pull/315)),
  [a format told by a file's bytes](../../tasks/stage8/phase8/specs/a-format-told-by-a-files-bytes.md)
  ([#316](https://github.com/stillpointlab/surfaces/pull/316)),
  [tabs or spaces in the code editor](../../tasks/stage8/phase8/specs/tabs-or-spaces-in-the-code-editor.md)
  ([#329](https://github.com/stillpointlab/surfaces/pull/329)),
  [the files git ignores shown in the tree](../../tasks/unassigned/specs/the-files-git-ignores-shown-in-the-tree.md)
  ([#330](https://github.com/stillpointlab/surfaces/pull/330)),
  [the diff's whitespace handling in one place](../../tasks/stage8/phase8/specs/the-diffs-whitespace-handling-in-one-place.md)
  ([#331](https://github.com/stillpointlab/surfaces/pull/331)),
  [the inventory says zone in its URL and its folder](../../tasks/stage8/phase8/specs/the-inventory-says-zone-in-its-url-and-its-folder.md)
  ([#332](https://github.com/stillpointlab/surfaces/pull/332)) and
  [a find of its own in the PDF preview](../../../packages/formats/pdf/docs/tasks/unassigned/specs/a-find-of-its-own-in-the-pdf-preview.md)
  ([#333](https://github.com/stillpointlab/surfaces/pull/333)).
- **Two parked test plans rewritten for the local host and walked**:
  [the inventory fields plan](../../tasks/stage8/phase7/tests/config-driven-inventory-fields.test.md)
  ([#321](https://github.com/stillpointlab/surfaces/pull/321)) and
  [the sheet editor plan](../../tasks/stage8/phase7/tests/sheet-editor.test.md)
  ([#328](https://github.com/stillpointlab/surfaces/pull/328)).
- **Eleven seeds** from the walks and spikes, in the pool: the four the sheet walk left, two from
  the inventory walk,
  [a picture pasted into a note](../../../packages/formats/md/docs/tasks/unassigned/seeds/a-picture-pasted-into-a-note.md),
  [a PDF's digital signatures shown and checked](../../../packages/formats/pdf/docs/tasks/unassigned/seeds/a-pdfs-digital-signatures-shown-and-checked.md),
  and the three seeds [#299](https://github.com/stillpointlab/surfaces/pull/299) sent back.
- The typed inventory element ops seed was found built in stage 3 and filed there
  ([#308](https://github.com/stillpointlab/surfaces/pull/308)). Card status:
  [#296](https://github.com/stillpointlab/surfaces/pull/296),
  [#334](https://github.com/stillpointlab/surfaces/pull/334).

Context Manager's pin
([context-manager#1413](https://github.com/stillpointlab/context-manager/pull/1413)), from `49ecd71`
to `e30f7df`:

- The good's page answers the md editor's `link-follow` and `image-resolve` with the resolvers its
  preview uses: a link to a file of the repository, to another good or to one of the app's pages
  opens in a tab of its own, a dead link says why, and a picture beside the note is drawn through
  the repository bytes route or the good's image preview route.
- The repository bytes route runs `describeUrlRoute`, over HTTP behind the app's compression.
- The production build writes the image editor's worker beside the PDF's with no change there.
- A seed in Context Manager's pool for its 48 `<spl-icon>` tags and `decorative`.

### Decisions

- A slice of a seed gets a short card in `stage8/phase7/specs/` and the seed stays in the pool with
  a note; a seed built whole moves to `stage8/phase7/seeds/` with a "Built" section.
- A spec that waits on Jamie's answers is written with a recommended answer to each question and is
  not built until he answers.
- An event the md editor sends (`link-follow`, `image-resolve`), not a resolver handed to it: a host
  listens where it already listens for a format's events
  ([#309](https://github.com/stillpointlab/surfaces/pull/309),
  [#312](https://github.com/stillpointlab/surfaces/pull/312)).
- `<spl-icon>` stays a button by default, so that Context Manager's call sites do not change at a
  pin ([#311](https://github.com/stillpointlab/surfaces/pull/311)).
- In the sheet editor, the focus goes to the active cell when a toolbar button disables itself
  ([#325](https://github.com/stillpointlab/surfaces/pull/325)), and a page's own selection is left
  to the browser on copy ([#327](https://github.com/stillpointlab/surfaces/pull/327)). Both are the
  builder's calls, for Jamie to confirm.

### Testing & review

- Every pull request passed CI's `check` and `browser-projects`; `browser` ran where the changed
  package has a browser project.
- Each fix has a test that fails without it. The md, sheet, image and local host changes were also
  driven by script in headless Chromium 159 and Firefox 159, on the built local host or the harness;
  each card says what was tried.
- The sheet plan's walk ticked 62 of 74 steps and the inventory plan's 60 of 63. The open steps are
  on the walk copies, each with its reason.
- **Context Manager
  ([context-manager#1413](https://github.com/stillpointlab/context-manager/pull/1413)):**
  `build:packages`, `typecheck`, `lint`, `format`, `check-doc-links` and `build:client` clean; 435
  test files, 6,503 tests. In a browser, on the slot after its reset: the inventory walks pass, 38
  of 38; the md editor's pictures and followed links were tried on a good's page in Chromium and
  Firefox with popup blocking on, and hold. The tasks walks were not walked: their scripts drive
  the board from before this stage's redesign and stop at step 02.
- **Not tried anywhere in this phase:** Safari, a Mac's keys in a real browser, a Firefox window
  (headless only), a screen reader, and the sheet clipboard against a spreadsheet application. The
  three sheet fixes were not walked again through the plan after they merged.

### Deferred

- See [followups.md](followups.md#phase-7).

---

## Phase 8: Four specs built before the close, hand validations, and pre-close polish (`stage8-phase8-complete`)

Range: 2026-12-20 – 2026-12-21 (`1553bf2`..`28e69b3`, and Context Manager's pins,
[context-manager#1417](https://github.com/stillpointlab/context-manager/pull/1417) and
[context-manager#1427](https://github.com/stillpointlab/context-manager/pull/1427)). Phase 7 left
eight specs written and not built. Jamie put five in this phase, to build before the stage closes,
pin into Context Manager and release; he answered each spec's questions in turn. Four are built and
one went back to the pool. Followed by Jamie's manual Stage 8 and Phase 7–8 hand validations, small
polish fixes, Apache 2.0 attribution on `@stillpointlab/spl-icon`, and pre-close rulings. Seventeen
merges in surfaces
([#337](https://github.com/stillpointlab/surfaces/pull/337)–[#353](https://github.com/stillpointlab/surfaces/pull/353)),
plus devlogs closeout ([#354](https://github.com/stillpointlab/surfaces/pull/354)).

### Shipped

- [The inventory says zone in its URL and its folder](../../tasks/stage8/phase8/specs/the-inventory-says-zone-in-its-url-and-its-folder.md)
  ([#338](https://github.com/stillpointlab/surfaces/pull/338)): the zone files are in `zones/`
  beside the manifest and a zone's page is `/zone/<slug>`. No redirect from `/room/` and no reading
  of a `rooms/` folder: the inventory is behind a flag only Jamie has on. `INVENTORY_ZONES_DIR` and
  `zonesDir` replace `INVENTORY_ROOMS_DIR` and `roomsDir`, and four codes say
  `INVENTORY_ZONE_…`. The examples moved. What still says room is on
  [a seed](../../../packages/apps/inventory/docs/tasks/unassigned/tweaks/the-last-places-that-say-room.md); the v1 export keeps its
  `room` column on purpose.
- [The diff's whitespace handling in one place](../../tasks/stage8/phase8/specs/the-diffs-whitespace-handling-in-one-place.md)
  ([#339](https://github.com/stillpointlab/surfaces/pull/339)): a new entry,
  `@stillpointlab/code-format/diff-options`, holds the three whitespace choices (`compare`,
  `ignore`, `show`), the attributes each sets on `<code-diff>`, and a note for what the view cannot
  mark: two sides that differ in whitespace alone, or in their line endings. The local host's
  Changes view uses it.
- [Tabs or spaces in the code editor](../../tasks/stage8/phase8/specs/tabs-or-spaces-in-the-code-editor.md)
  ([#340](https://github.com/stillpointlab/surfaces/pull/340)): the editor reads a file's own
  indentation and the Tab key follows it. A file with none takes a default by its name (a tab for
  Go, a Makefile and `.tsv`; four spaces for Python and Rust; two otherwise), which a host may set
  with `indent-default`, or fix with `indent`. No toolbar control yet.
- [A format told by a file's bytes](../../tasks/stage8/phase8/specs/a-format-told-by-a-files-bytes.md),
  in three steps. The contract ([#342](https://github.com/stillpointlab/surfaces/pull/342)): a
  format may give `knows(head)` over a file's first 512 bytes and `mayOpen` for the endings it
  shares, and the registry answers `asksBytes(path)` and `tell(path, head)`. The first user
  ([#343](https://github.com/stillpointlab/surfaces/pull/343)): a `.ts` file that is an MPEG
  transport stream segment opens in the video preview, which says it is one segment of a stream,
  and the local host reads a file's head with a ranged request. The rest
  ([#344](https://github.com/stillpointlab/surfaces/pull/344)): the PDF, image, audio and video
  formats each know their own bytes, so a medium under the wrong ending, or none, opens in its own
  preview.
- [The files git ignores shown in the tree](../../tasks/unassigned/specs/the-files-git-ignores-shown-in-the-tree.md)
  was **not built** ([#341](https://github.com/stillpointlab/surfaces/pull/341)). Jamie's answers
  opened two larger questions, whether `.git` is shown and edited and
  [a served folder that holds several repositories](../../tasks/unassigned/seeds/a-served-folder-that-holds-several-repositories.md);
  the spec is back in the pool with what was said and found.
- Phase 7's changelog section, Phase 8's spec moves, and initial Phase 8 changelog
  ([#336](https://github.com/stillpointlab/surfaces/pull/336),
  [#337](https://github.com/stillpointlab/surfaces/pull/337),
  [#345](https://github.com/stillpointlab/surfaces/pull/345)).
- **Hand validations, polish fixes, licence notice, and pre-close rulings (`#346`–`#353`):**
  - Jamie walked and signed off
    [stage-8-validation.test.md](../../tasks/stage8/phase5/tests/stage-8-validation.test.md)
    ([#346](https://github.com/stillpointlab/surfaces/pull/346)), flagging two small Tasks polish
    issues.
  - **Stage 8 validation polish** ([#347](https://github.com/stillpointlab/surfaces/pull/347)):
    fixed `.board-settings-pickers` horizontal flex layout and tightened stacked `<modal-dialog>`
    header/body/footer padding (`board.scss`, `modal.scss`), added `canDrag` to
    `enablePointerDrag` (`packages/common/src/pointer-drag.ts`), and blocked initiating drag
    reordering on `/backlog` while a tag filter is active (`tasks-backlog.ts`, `backlog.scss`).
  - **Cancel pointer drag on `Escape`**
    ([#348](https://github.com/stillpointlab/surfaces/pull/348)): added capture-phase `Escape`
    handling to `enablePointerDrag` (`packages/common/src/pointer-drag.ts`) so pressing `Escape`
    cancels an active drag cleanly without dropping, dismissing surrounding UI, or firing a
    trailing synthetic card click on pointer release.
  - **Reflections, rulings, and seeds**
    ([#349](https://github.com/stillpointlab/surfaces/pull/349),
    [#350](https://github.com/stillpointlab/surfaces/pull/350),
    [#352](https://github.com/stillpointlab/surfaces/pull/352)): Jamie wrote
    [reflections.md](reflections.md); recorded all 2026-12-21 rulings across Phase 7/8 reviews,
    spikes, and follow-ups and filed the resulting seeds in `docs/tasks/unassigned/seeds/`
    (including [ignore-passes-over-blank-lines-too.md](../../../packages/formats/code/docs/tasks/unassigned/seeds/ignore-passes-over-blank-lines-too.md));
    created and signed off
    [phases-7-and-8-by-hand.test.md](../../tasks/stage8/phase8/tests/phases-7-and-8-by-hand.test.md)
    ([#353](https://github.com/stillpointlab/surfaces/pull/353)).
  - **Material Design icon attribution**
    ([#351](https://github.com/stillpointlab/surfaces/pull/351)): added Apache 2.0
    `LICENSE-APACHE-2.0`, `NOTICE`, README attribution, and bundle licence header to
    `@stillpointlab/spl-icon`.

### Decisions

- **Text first, bytes second** ([#343](https://github.com/stillpointlab/surfaces/pull/343)). The
  spec had a host read a file's head before anything else wherever a format might be told by
  bytes. Jamie asked what that costs a host whose files come over a network, where it is one more
  request per file. The rule was turned round: a host opens a file by its name as before, and reads
  the head only where a format asks for it (`asksBytes`, false for every file today) or where the
  read as text is refused. The cost is that a binary file made of plain ASCII, under an ending no
  format claims, opens as text. The builder's call, said in the pull request; Jamie merged it as
  it was.
- A format's `knows` is a few signatures and no parser, so a format's `./format` entry stays under
  2 KB ([#344](https://github.com/stillpointlab/surfaces/pull/344)).
- The inventory's rename keeps no compatibility: no redirect, no second folder name read
  (Jamie, [#338](https://github.com/stillpointlab/surfaces/pull/338)).

### Testing & review

- Every pull request passed CI's `check` and `browser-projects`, and `browser` where the changed
  package has a browser project.
- Each change was driven by script on the built local host in headless Chromium and Firefox: the
  zone's pages and folder, the diff's three whitespace choices and its note, 25 steps of Tab and
  Vim `>>` across five kinds of file and an empty one, and eight media files under wrong endings. The local host's
  registry is tested over every format's samples under `.bin`, no ending, `.json` and another
  medium's ending (54 tests).
- **Context Manager
  ([context-manager#1417](https://github.com/stillpointlab/context-manager/pull/1417)):** the zone export moved to
  `/export/zone/<slug>.csv`, and the diff page took `diff-options`, with the note. `build`,
  `typecheck`, `lint`, `format` and `check-doc-links` clean; 437 test files, 6,520 tests. On the
  slot after a reset: the inventory walks pass, 38 of 38, and the tasks walks, rewritten for the
  redesign by Gemini in
  [context-manager#1414](https://github.com/stillpointlab/context-manager/pull/1414), pass twice
  through, 30 of 30 walk files each time, with their standalone lane. The diff page was driven by
  script in Chromium and Firefox, 24 checks.
- **Hand validation (2026-12-21):** Jamie signed off both
  [stage-8-validation.test.md](../../tasks/stage8/phase5/tests/stage-8-validation.test.md)
  ([#346](https://github.com/stillpointlab/surfaces/pull/346), including Firefox light/dark and
  narrow viewports) and
  [phases-7-and-8-by-hand.test.md](../../tasks/stage8/phase8/tests/phases-7-and-8-by-hand.test.md)
  ([#353](https://github.com/stillpointlab/surfaces/pull/353), in Safari on Context Manager prod and
  the local host). Verified `#347` and `#348` with `npm run build`, Vitest (`pointer-drag`,
  `modal-dialog`, `tasks`), `typecheck`, `lint`, `format`, `check-tokens`, and `check:tasks`.
- **Released** 2026-12-21: Context Manager `fa94632b` went to production with the pin and the
  rewritten walks. Jamie's own inventory was renamed to `zones/` by a pull request in its
  repository after the release; a search of every repository found no other to rename.
- **Full `surfaces` CI on `main` (`workflow_dispatch`, 2026-12-21):**
  [run 50921921088](https://github.com/stillpointlab/surfaces/actions/runs/50921921088) passed
  (`check` 3m12s, `browser-projects` 6s, `browser` 1m9s across every package's browser tests).
- **Final Stage 8 Context Manager pin and release
  ([context-manager#1427](https://github.com/stillpointlab/context-manager/pull/1427), 2026-12-21):**
  bumped `packages/surfaces` to `28e69b3` (`stage8-phase8-complete`, carrying `#347`, `#348`, and
  `#351`), added the `mysql2` override (`^3.27.0` under `prisma`) for `GHSA-f763-mv98-7rv9` (0
  vulnerabilities), and guarded `unifiedDiff` against large-hunk stack overflows. Verified 439/439
  unit test files (6,643/6,643 tests), 31/31 tasks walk files (`00`–`30` plus the standalone
  `28 → 15 → 16` lane, 9m26s), and 38/38 inventory walk tests (7m29s) after fresh `e2e:reset`s;
  CI passed (`5m27s`) and production release `904a3f97`
  ([run 50941324490](https://github.com/stillpointlab/context-manager/actions/runs/50941324490))
  completed cleanly with production smoke tests passing.

### Deferred

- See [followups.md](followups.md#phase-8). Two deferred things that had no card are seeds since
  2026-12-21: [an indent control in the code editor's toolbar](../../../packages/formats/code/docs/tasks/unassigned/seeds/an-indent-control-in-the-code-editors-toolbar.md)
  and [a theme switch in the local host](../../tasks/unassigned/seeds/a-theme-switch-in-the-local-host.md).
