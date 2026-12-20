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
  - **Carried** to Phase 4 (2026-12-19, Jamie).
  - **Resolved** 2026-12-19 (Phase 4): `<spl-tasks-nav>` now renders the `Backlog` tab with live
    pool count and `+ Phase` beside `+ Stage`, `<spl-tasks-app>` seeds `extras.phaseFilter` into
    the unified `Filter ▾` drawer and `<spl-task-board>`, and `/backlog` renders
    `<spl-tasks-backlog>` with priority reordering, `<spl-tasks-filter>`, `"Move to stage…"`, and
    `"Tasks check-in: Backlog"` check-in wiring.
- 2026-12-18 (noticed in passing during local test run on macOS / Node v24.21.0):
  `packages/hosts/local/src/server/journal/host.test.ts` (`a renamed link is still a link after the
rename and its undo`) fails locally on macOS (pre-existing, unrelated to Stage 8; CI runs on
  Ubuntu).
  - **Fixed** 2026-12-19 (Phase 3 closeout): `packages/hosts/local/src/server/port.ts` moved entries
    via `link(2)` + `unlink(2)`, and macOS/BSD `link(2)` follows symlinks by default (turning a
    renamed symlink into a hard link to its target). Added `moveSymlink` (`readlink` + atomic
    `symlink` + `unlink`) for contentless moves of symbolic links, with a direct unit test in
    `port.test.ts`; `journal/host.test.ts` now passes all 30 tests on macOS and Linux.

## Phase 3

- 2026-12-19 (boolean tag filter): `<spl-tasks-filter>` is exported from
  `@stillpointlab/tasks-app/element` and `tagFilter.ts` from `@stillpointlab/tasks-app`, ready to be
  wired into `<spl-task-board>` and `<spl-tasks-backlog>` in Phase 4. Filter expression persistence
  (URL / `localStorage`) remains intentionally out of scope per spec, and light/dark visual tuning
  across hosts rides Phase 5 (`light-dark-theme-and-local-validation`).
  - **Carried** to Phases 4–5 (2026-12-19, Jamie).
  - **Partially resolved** 2026-12-19 (Phase 4): `<spl-tasks-filter>` is now wired into both the
    Stage view (`<spl-task-board>`) and `/backlog` (`<spl-tasks-backlog>`). Light/dark cross-host
    visual tuning remains carried to Phase 5 (`light-dark-theme-and-local-validation`).
  - **Resolved (local host & harness)** 2026-12-19 (Phase 5, PR #297): tuned light/dark contrast,
    popovers, `<select> option` colors, focus rings, and responsive behavior across Stage view,
    `<spl-tasks-filter>`, `/backlog`, and modals.
  - **Resolved (Context Manager)** 2026-12-19 (Phase 6,
    [context-manager#1412](https://github.com/stillpointlab/context-manager/pull/1412)): verified
    Stage 8 Tasks Sheet Matrix, unified `Filter ▾` drawer, `/backlog`, and quick-win dark syntax
    colours in both light and dark themes inside Context Manager.

## Phase 4

- 2026-12-19 (Phase 4 feel check, PR #287): double-clicking a card in the local host opens a
  read-only Markdown preview with no Edit switch (because the app folder is locked by default) and
  no `"← Back to Tasks"` return action in `FilePane`.
  - **Seeded** 2026-12-19 (PR #288): tracked in
    [local-host-card-edit-and-back-nav.md](../../tasks/unassigned/seeds/local-host-card-edit-and-back-nav.md)
    and ranked in `docs/tasks/unassigned/order.yaml`.
- 2026-12-19 (Phase 4 closeout): `local-host` release-walk scripts that previously interacted with
  browser `window.confirm` boxes now target `<modal-dialog id="confirm-dialog">`, and the unified
  single-row `Filter ▾` drawer (Phase + Tags + autocomplete + unknown-tag warnings + searchable
  combobox) rides Phase 5's light/dark theme polish and local validation pass.
  - **Carried** to Phase 5 (`light-dark-theme-and-local-validation`).
  - **Resolved** 2026-12-19 (Phase 5, PR #297): updated Section 5 of
    `docs/tasks/unassigned/tests/local-host-release-walk.test.md` for stage-only landing,
    `/stage/:s/phase/:p` redirect, single-row header + unified `Filter ▾` drawer, `/backlog`, Sheet
    Matrix drag-and-drop, and `<modal-dialog id="confirm-dialog">`, and completed the light/dark +
    responsive visual pass.

## Phase 5

- 2026-12-19 (Phase 5 local validation, PR #297): Playwright's headless Firefox Nightly failed to
  launch on macOS (`Could not find profile folder`), so the automated 36-check visual/geometry
  audit ran in Chromium (light + dark at `1280px`, `768px`, and `360px`), while Firefox `<select>`
  dark-mode contrast was hardened in CSS.
  - **Carried** to [stage-8-validation.test.md](../../tasks/stage8/phase5/tests/stage-8-validation.test.md)
    (Section 5) for Jamie's manual Firefox eyeball check.

## Phase 6

- 2026-12-19 (Phase 6 Context Manager adoption,
  [context-manager#1412](https://github.com/stillpointlab/context-manager/pull/1412)): browser
  verification of `#291` (broken inventory zone YAML `"Open in editor"` link) could not create a
  fresh local inventory in the unauthenticated local dev slot (S3 writes unavailable); unit/client
  tests confirm `inventoryApp.ts` answers `link-editor` with the zone's editor URL. Eyeball once
  live on CM prod (alongside
  [stage-8-validation.test.md](../../tasks/stage8/phase5/tests/stage-8-validation.test.md) before
  tagging `stage8-complete`).
