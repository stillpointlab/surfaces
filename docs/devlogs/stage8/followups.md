# Stage 8 Follow-ups

Write-ahead log of knowingly deferred work — short bullets appended at the moment of deferral, by
humans and agents alike. No triage, estimates, or owners at capture time. Reviewed at the next
stage's setup. See [devlogs](../README.md#follow-up-wal).

Opened 2026-12-18 during Stage 8, Phase 2.

## Phase 2

- 2026-12-18 (stage-only routing and pool view): `<spl-tasks-app>` currently renders a minimal
  `.tasks-backlog-placeholder` for `{ type: 'pool' }` (without check-in wiring, reorder controls, or
  a `Backlog` tab link in `<spl-tasks-nav>`), and `/stage/:stage?phase=<N>` passes
  `extras.phaseFilter` through without yet filtering stage phase rows in `<spl-task-board>`. Both
  are intentionally deferred to Phase 4 (`separate-backlog-page` and `unified-sheet-matrix-and-nav`).
- 2026-12-18 (noticed in passing during local test run on macOS / Node v24.21.0):
  `packages/hosts/local/src/server/journal/host.test.ts` (`a renamed link is still a link after the
rename and its undo`) fails locally on macOS (pre-existing, unrelated to Stage 8; CI runs on
  Ubuntu).

## Phase 3

- 2026-12-19 (boolean tag filter): `<spl-tasks-filter>` is exported from
  `@stillpointlab/tasks-app/element` and `tagFilter.ts` from `@stillpointlab/tasks-app`, ready to be
  wired into `<spl-task-board>` and `<spl-tasks-backlog>` in Phase 4. Filter expression persistence
  (URL / `localStorage`) remains intentionally out of scope per spec, and light/dark visual tuning
  across hosts rides Phase 5 (`light-dark-theme-and-local-validation`).
