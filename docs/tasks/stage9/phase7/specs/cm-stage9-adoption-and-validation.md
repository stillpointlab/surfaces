---
column: done
created: 2026-12-22T19:27:00-07:00
completed: 2026-12-24
pr: https://github.com/stillpointlab/context-manager/pull/1468
tags: [apps, host-contract, code, polish]
---

# Spec: Context Manager Stage 9 adoption, end-to-end wiring, validation walk, and seed audit

_From the [Stage 9 brief](../../phase1/briefs/in_app_editing_and_git.md), phase 7 (final phase of
Stage 9). Depends on Phase 5 (`surfaces`) and Phase 6 (`context-manager` backend). One PR in
`stillpointlab/context-manager` plus final seed audit & stage close in `surfaces`._

## High-level goal

Bump `context-manager`'s `packages/surfaces` submodule pin to the completed Stage 9 Phase 5 commit,
wire the in-app Markdown editor, `?card=` URL state, PR-aware `<checkin-review>` v2, per-card quick
push, and side-by-side conflict resolution end-to-end in Context Manager, retire the legacy modal /
read-only redirect flow, and complete Stage 9 validation and post-stage seed cleanup.

## Related context

- Brief: [Stage 9 — In-app task card editing and PR amendment flow](../../phase1/briefs/in_app_editing_and_git.md)
- Depends on:
  - [Phase 5 spec](../../phase5/specs/pr-aware-checkin-and-card-push-ui.md)
  - [Phase 6 spec](../../phase6/specs/cm-card-editing-and-pr-amendment-backend.md)
- Precedent: Stage 8 Phase 6 ([context-manager-adopts-tasks-redesign](../../../stage8/phase6/specs/context-manager-adopts-tasks-redesign.md))
- Main files in `stillpointlab/context-manager`:
  - `packages/surfaces` (submodule pin bump)
  - `src/client/apps/tasks/tasksApp.ts`, `boardOps.ts`, `tasks.scss`, `tasksApp.test.ts`
  - `src/services/tasks/board.service.ts` (overlay `openPrs` and `prDiverged` onto stage/board/pool
    views)
  - `src/routers/web/` (preserve `?card=` on app page routes)
  - `e2e/tasks-walks/` (Playwright walks updated for single-click expansion, in-app editing, and
    retiring the old tracked-preview modal)

## Technical requirement

### 1. Submodule pin & client wiring (`tasksApp.ts`, `boardOps.ts`, `tasks.scss`)

- Bump `packages/surfaces` to the Stage 9 Phase 5 commit and rebuild workspaces.
- Wire host ops in `tasksApp.ts` / `boardOps.ts`:
  - `read-card-file`, `write-card-file`, and `resolve-pr-conflict` routed to the Phase 6 CM
    endpoints.
  - Pass `targetPr` from `<checkin-review>` v2 and the per-card push dialog through `checkin` to
    `POST .../views/:instanceId/checkin`, plus supply lazy per-file diff loading for the expandable
    **`Diff ▾`** rows in `<checkin-review>` v2.
  - Surface quiet auto-adopt sync notices returned from Refresh / card open.
  - Support `?card=<relPath>` URL sync and browser Back via CM's app-view router without forcing a
    full page reload when opening or closing the inline editor.
- Remove the legacy `open-card` → `cardEditorHref` redirect path in `tasksApp.ts` / `boardOps.ts`
  that navigated out of the Tasks app to the locked `/good/...` page.
- Verify light and dark themes and responsive `1100px` breakpoint inside Context Manager's page
  chrome (`tasks.scss`), ensuring the side-by-side split view and resizable divider fit cleanly
  under CM's fixed header.

### 2. End-to-end validation walk (Context Manager + Local Runner)

- Author and walk `docs/tasks/stage9/phase7/tests/stage-9-validation.test.md` covering:
  1. Single-click card expansion (bold headings in 2-line excerpt, tags, compact header Edit & Pin
     icons, no footer bar, no path), persistent card pinning + bottom-border drag resize revealing
     full content, drag-and-drop safety, spreadsheet-style 2D keyboard navigation (`↑`/`↓` through
     empty cells, `Shift+↑`/`Shift+↓` phase jumps, `←`/`→`, `Enter`, `Escape`), and top-bar `⋯` →
     `Keyboard shortcuts…` modal across both Stage Matrix and `/backlog`.
  2. In-app `<md-editor>` editing of a `tracked` card in CM: opening & closing leaves zero linked
     goods; saving links on first Save, updates board & Check-in count immediately, and populates
     `Changes` (`<code-diff>`).
  3. Responsive breakpoint (`>= 1100px` resizable split ↔ `< 1100px` in-place `← Back`) and browser
     Back via `?card=`.
  4. Per-card quick push (`↑ Push to PR #N` / `↑ Push to new PR`) while unrelated column moves and
     backlog reorders remain uncommitted locally.
  5. Agent-opened PR flow: agent pushes commit to open PR → clean auto-adopt on Refresh; both sides
     edit → side-by-side `<code-diff>` conflict strip with `Take PR`, `Take mine` (forward commit,
     preserving non-task code files), and `Cancel`.
  6. Upgraded Check-in dialog: PR-grouped list, inline `Diff ▾`, adding unattached cards into an
     open PR, split-PR block with one-click filter chips, and `Resolve…` link jumping to the split
     conflict view.
  7. Post-merge Refresh eagerly unlinks/releases the task card (`dormant: true`) so the project file
     explorer stays clean.
  8. Light and dark theme pass across both hosts.

### 3. Post-Stage 9 seed audit & closeout (in `surfaces`)

- Close/retire superseded backlog seeds in `surfaces/docs/tasks/unassigned/`
  ([local-host-card-edit-and-back-nav](../seeds/local-host-card-edit-and-back-nav.md)
  and [check-in-diff](../seeds/check-in-diff.md)), verify `order.yaml` via
  `node tooling/check-tasks.ts`, and update Stage 9 devlogs.

## Acceptance / completion checklist

- [x] `context-manager` adopts the Stage 9 `surfaces` pin; legacy `.tracked-preview` modal and
      locked `/good/...` redirect are retired.
- [x] In-app editing, `?card=` URL/Back navigation, PR-grouped Check-in, per-card quick push, clean
      auto-adopt, conflict resolution, and eager post-merge unlink all pass in Context Manager unit,
      route, and Playwright tasks tests.
- [x] `stage-9-validation.test.md` walked end-to-end across Light & Dark themes and desktop/narrow
      viewports in both Context Manager and Local Runner.
- [x] Superseded seeds (`local-host-card-edit-and-back-nav`, `check-in-diff`) retired and
      `surfaces` `check-tasks` passes cleanly.
