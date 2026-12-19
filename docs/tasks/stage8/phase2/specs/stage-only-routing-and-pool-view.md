---
column: done
pr: 275
completed: 2026-12-19
created: 2026-12-18T15:30:00-07:00
tags: [apps, host-contract, code]
---

# Spec: stage-only routing and pool view

_From the [Stage 8 brief](../../phase1/briefs/tasks_app_redesign.md), phase 2. Pure core, routing,
and host-plumbing work — no visual redesign yet, so Phase 4's UI specs build on stable views and
URLs. One PR in `surfaces`._

## High-level goal

Make `/stage/:stage` the default Tasks landing page (with `/stage/:stage/phase/:phase` redirecting
cleanly to `/stage/:stage?phase=:phase`), add a first-class `{ type: 'pool' }` view projected for
`/backlog`, and simplify stage phase row labels to `"Phase N"`.

## Related context

- Brief: [Stage 8 — Tasks app redesign](../../phase1/briefs/tasks_app_redesign.md)
- Seeds:
  - [stage-only-board-and-phase-filter](../../phase1/seeds/stage-only-board-and-phase-filter.md)
  - [separate-backlog-page](../../phase1/seeds/separate-backlog-page.md)
  - [task-title-polish](../../../unassigned/seeds/task-title-polish.md)
- Main files:
  - `packages/apps/tasks/src/types.ts`
  - `packages/apps/tasks/src/projection.ts`
  - `packages/apps/tasks/src/core.ts`
  - `packages/apps/tasks/src/bounds.ts`
  - `packages/apps/tasks/src/pages.ts`
  - `packages/apps/tasks/src/shell/links.ts`
  - `packages/apps/tasks/src/element/tasks-nav.ts` (`TasksNavCurrent`, `TasksNavLinks` types)
  - `packages/hosts/local/src/server/apps/tasks.test.ts` and client app tests

## Technical requirement

### 1. New `{ type: 'pool' }` view projection

- Add `SharedTaskBacklogState` to `packages/apps/tasks/src/types.ts`:
  - `pool: SharedTaskPoolState` (the ordered unassigned cards and any `orderWarning`)
  - `columns: SharedTaskColumn[]` and `defaultColumn: string`
  - `kinds: SharedTaskKindDescriptor[]`
  - `tags: string[]` (declared manifest tag registry)
  - `housekeeping: SharedTaskHousekeepingFile[]`
  - `manifestWarnings?: string[]`
- Add `projectResolvedBacklog(snapshot, tasks, facts)` and `projectTasksBacklog(snapshot, facts)` in
  `packages/apps/tasks/src/projection.ts` (returning `null` when the manifest is missing or invalid).
- Register `pool: { params: object; state: SharedTaskBacklogState }` in `TasksViews` (`core.ts`),
  handle `case 'pool'` in `tasksCore.project`, and add `z.object({ type: z.literal('pool') }).strict()`
  to `tasksViewSchema` (`bounds.ts`).

### 2. Stage-only routing, redirect, and `/backlog` page (`pages.ts` & `shell/links.ts`)

- **Landing (`''`):**
  - Keep `?path=` handling for non-stage `Boards…` boards (and redirect `?path=<phasePath>` to
    `/stage/:stage?phase=:phase` instead of `/stage/:stage/phase/:phase`).
  - When `resolveDefaultBoard` returns `{ kind: 'phase', stage, phase }`, redirect to
    `${input.base}/stage/${stage}` (the full stage view, no phase filter pre-selected).
- **Stage page (`/stage/:stage`):**
  - Parse optional `input.query.phase` via `tasksPageNumber`. When present and valid, pass
    `phaseFilter: number` in `extras` (and `current.phase = phaseFilter`); when absent,
    `phaseFilter: null`. An invalid `phase` query value (e.g. `0`, `abc`) is ignored (`null`) rather
    than 404ing a valid stage.
- **Legacy phase URL (`/stage/:stage/phase/:phase`):**
  - Validate both `stage` and `phase` with `tasksPageNumber` (404 on invalid numbers or missing nav,
    as today).
  - Return `{ redirect: \`${input.base}/stage/${stage}?phase=${phase}\`, permanent: true }`.
- **Backlog page (`/backlog`):**
  - Resolves `{ view: { type: 'pool' }, extras: extrasOf(input, nav, { stage: null, phase: null, other: false, backlog: true, boardPath: '' }) }`
    (404 when nav is `null`).
  - Document title: `'Backlog — Tasks'`.
- **Links & selection (`shell/links.ts`, `element/tasks-nav.ts`):**
  - Extend `TasksNavCurrent` with `backlog?: boolean` (default `false` for compatibility).
  - Add `backlog(): string` to `TasksNavLinks` (`tasksLinks(base)` builds `${base}/backlog`).
  - Update `tasksLinks(base).phase(stage, phase)` to build `${base}/stage/${stage}?phase=${phase}`
    using `pageHref`.
  - Update `TasksShellView` to include `{ type: 'pool' }` and update `currentOf` and `leavesPage`
    (a refresh never leaves `/backlog`).

### 3. Clean stage phase row labels

- In `projectResolvedStage` (`projection.ts`), set each phase row's `label` to
  `` `Phase ${board.phase}` `` (instead of `board.label` = `"Stage N — Phase M"`), removing the
  redundant stage prefix inside a Stage view. Keep `board.label` (`"Stage N — Phase M"`) intact on
  `SharedTaskBoardDescriptor` for single-board titles and check-in PR titles.

### 4. Local host & shell compatibility

- Keep `<spl-tasks-app>` compiling and rendering cleanly for `{ type: 'pool' }` (a minimal
  placeholder or basic state pass-through until Phase 4's `separate-backlog-page` replaces it) so
  every workspace builds and all tests pass at Phase 2's close.
- Update local host server/client tests (`packages/hosts/local/src/server/apps/tasks.test.ts`,
  `create.test.ts`) to assert the new landing redirect (`/stage/:stage`), legacy phase redirect
  (`/stage/:stage?phase=:phase`), and `/backlog` resolution.

## Non-goals

- Visual redesign of `<spl-task-board>`, `<spl-tasks-nav>`, or `<spl-tasks-backlog>` (Phase 4).
- Boolean tag filter (Phase 3).
- Context Manager `{ type: 'pool' }` adoption (Phase 6).

## Acceptance / completion checklist

- [x] `tasksCore.project(snapshot, { type: 'pool' }, facts)` projects `SharedTaskBacklogState` with
      unit tests covering empty pool, ordered pool, `orderWarning`, and missing/invalid manifest.
- [x] `tasksBounds.view` accepts `{ type: 'pool' }` and rejects unknown keys.
- [x] `tasksPages` redirects `''` → `/stage/:stage`, redirects `/stage/:s/phase/:p` →
      `/stage/:s?phase=:p`, parses `?phase=` on `/stage/:s`, and serves `/backlog`.
- [x] `projectResolvedStage` emits `"Phase N"` for phase row labels.
- [x] `npm run check` passes across all workspaces in `surfaces`.
