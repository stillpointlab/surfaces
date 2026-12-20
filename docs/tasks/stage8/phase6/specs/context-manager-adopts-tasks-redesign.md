---
column: done
pr: 'stillpointlab/context-manager#1412'
completed: 2026-12-19
created: 2026-12-18T15:30:00-07:00
tags: [apps, host-contract, code]
---

# Spec: Context Manager adopts the Stage 8 Tasks redesign

_From the [Stage 8 brief](../../phase1/briefs/tasks_app_redesign.md), phase 6 (final step of Stage
8, following the Stage 6 Phase 5 pattern). One PR in `stillpointlab/context-manager` plus the
post-redesign seed re-review in `surfaces`._

## High-level goal

Bump `context-manager`'s `packages/surfaces` submodule pin to the Stage 8 redesign, add `{ type:
'pool' }` support to Context Manager's tasks view overlay, verify routing/redirects and theming in
Context Manager, and re-review the remaining `tasks`-related pool seeds in `surfaces`.

## Related context

- Brief: [Stage 8 — Tasks app redesign](../../phase1/briefs/tasks_app_redesign.md)
- Precedent: Stage 6 Phase 5 (`docs/tasks/stage6/phase5/specs/context-manager-adopts-the-media-previews.md`)
- Main files in `stillpointlab/context-manager`:
  - `packages/surfaces` (submodule pin)
  - `src/services/tasks/board.service.ts` (`view.type` dispatch and host fact overlay)
  - `src/client/apps/tasks/tasksApp.ts` (`leavesPage`, `boardOps.remember`, check-in refresh)
  - `src/client/apps/tasks/tasks.scss` (host layout rules for the merged header and Sheet Matrix)
  - `src/routers/web/__tests__/project.tasks.routes.test.ts`
  - `e2e/tasks-walks/` (Playwright walks, if affected by stage-only landing / `/backlog` / removed sidebar)

## Technical requirement

### 1. Context Manager server & client adoption

- Bump `packages/surfaces` to the Stage 8 Phase 5 commit and rebuild.
- In `src/services/tasks/board.service.ts`, add the `view.type === 'pool'` branch alongside
  `'board'`, `'stage'`, and `'nav'`: project `SharedTaskBacklogState` and overlay Context Manager's
  `goodId`, `tracked`, `dirty`, `diverged`, `checkinPrUrl`, and `prState` facts onto `state.pool.cards`.
- In `src/client/apps/tasks/tasksApp.ts`:
  - Keep `leavesPage` returning `false` for `view.type === 'pool'`.
  - Ensure `boardOps.remember` handles `SharedTaskBacklogState` (indexing `state.pool.cards` by path
    so card open, divergence resolve, and check-in map paths to `goodId`).
  - Ensure check-in from `/backlog` maps pool cards + `order.yaml` + housekeeping to goods and
    refreshes `/backlog` cleanly on job completion.
- Verify `registerAppPages` automatically serves `/backlog` and redirects
  `/stage/:stage/phase/:phase` → `/stage/:stage?phase=:phase` with HTTP 301/302.
- Review `src/client/apps/tasks/tasks.scss` against Context Manager's page header/layout in both
  light and dark themes (removing stale rules for the retired sticky pool sidebar).

### 2. Tests & validation

- Update `src/routers/web/__tests__/project.tasks.routes.test.ts` and `tasksApp.test.ts` for
  stage-only landing, phase redirect, and `/backlog`.
- Run Context Manager's unit tests and tasks Playwright walk against the new pin.

### 3. Post-redesign tasks-app seed audit (in `surfaces`)

- Re-review all remaining `tasks`-related seeds in `surfaces/docs/tasks/unassigned/seeds/`
  (`a-tasks-page-whose-phase-is-gone`, `task-title-polish`, `board-theme-pass`, `card-context-menu`,
  `backlog-view`, `stage-backlog-bin`, `move-undo-reference-strand`, `check-in-diff`,
  `phase-close-ritual`, etc.): close those completed or retired by Stage 8 and re-rank what remains.

## Acceptance / completion checklist

- [x] `context-manager` serves Stage-only landing, redirects `/stage/:s/phase/:p` →
      `/stage/:s?phase=:p`, and serves `/backlog` with tracked cards, PR chips, and check-in working
      ([context-manager#1412](https://github.com/stillpointlab/context-manager/pull/1412)).
- [x] Context Manager unit, route, and tasks checks pass with the bumped `surfaces` pin (`49ecd71`).
- [x] Light and dark rendering verified inside Context Manager (Tasks Sheet Matrix, Filter drawer,
      `/backlog`, and quick-win batch checks).
- [x] Remaining `tasks`-related seeds in `surfaces` audited and updated (`board-theme-pass`,
      `task-title-polish`, and `card-context-menu` closed; remaining seeds updated and re-ranked in
      `unassigned/order.yaml`).
