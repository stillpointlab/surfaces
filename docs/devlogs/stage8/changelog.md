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
