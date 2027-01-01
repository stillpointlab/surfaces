---
column: done
created: 2026-12-18T14:45:00-07:00
tags: [feature, apps, polish]
---

# Stage-only board and phase filter

Remove standalone phase views and make the stage board the primary task view, with a phase filter on
the stage page.

## Why

Jamie's primary tasks workflow is letting agents drive task cards while reviewing and merging
changes in Context Manager. A stage is sized to scan all at once; viewing a single phase in
isolation is rarely wanted, and when it is, an inline phase filter on the stage page is preferred.

## Settled direction (2026-12-18)

- **Default landing:** `""` lands on `/stage/:stage` (the current stage) rather than
  `/stage/:stage/phase/:phase`.
- **Legacy URL redirect:** `/stage/:stage/phase/:phase` redirects cleanly to
  `/stage/:stage?phase=:phase` (pre-filtered to that phase) so bookmarks and Context Manager links
  never 404.
- **Phase filter on the stage page:** Replace the per-tab phase navigation dropdown in
  `<spl-tasks-nav>` with a phase filter bar (`All phases`, `P1`, `P2 ★`, …) grouped directly under
  the stage tabs in one compact two-row header section (see the
  [redesign mockup spike](../spikes/tasks-app-redesign-mockup.md)).
- **Migrate phase-only controls onto stage view:**
  - Top-bar **Settings** button reachable from Stage view (previously restricted to `body === 'board'`
    in `packages/apps/tasks/src/shell/tasks-app.ts`).
  - **Edit title** and **Edit tags** enabled in the card `⋯` menu on Stage view (previously disabled
    outside phase view in `packages/apps/tasks/src/element/task-board.ts`).
  - Phase-level actions (`+ New card`, `Set current`, `Close phase` / `Close stage`) tucked into
    each phase row's `⋯` menu (since agents drive phase management almost all the time) plus a subtle
    `+ Phase` button beside the phase filter pills.
- **Clean phase row titles:** Render phase rows as `"Phase N"` rather than `"Stage X — Phase N"`
  (absorbs [task-title-polish](../../phase6/seeds/task-title-polish.md)).
- **Superseded edge case:** Largely supersedes
  [a-tasks-page-whose-phase-is-gone](../../../../../packages/apps/tasks/docs/tasks/stage1/phase3/bugs/a-tasks-page-whose-phase-is-gone.md)
  (only the vanished-stage undo case remains).
