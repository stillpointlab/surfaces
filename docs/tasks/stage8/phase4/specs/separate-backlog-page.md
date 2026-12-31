---
column: done
pr: 283
created: 2026-12-18T15:30:00-07:00
tags: [apps, feature, polish, code]
---

# Spec: separate Backlog page (`/backlog`)

_From the [Stage 8 brief](../../phase1/briefs/tasks_app_redesign.md), phase 4 (spec 2 of 2). Builds
on Phase 2 ([stage-only-routing-and-pool-view](../../phase2/specs/stage-only-routing-and-pool-view.md)),
Phase 3 ([boolean-tag-filter](../../phase3/specs/boolean-tag-filter.md)), and the merged nav from
[unified-sheet-matrix-and-nav](unified-sheet-matrix-and-nav.md). One PR in `surfaces`._

## High-level goal

Deliver a clean, simple `/backlog` page (`<spl-tasks-backlog>`) displaying `unassigned/` in priority
order with drag/button reordering, the shared `<spl-tasks-filter>`, `+ New seed`, and check-in
support — replacing the removed Backlog sidebar from Stage view.

## Related context

- Brief: [Stage 8 — Tasks app redesign](../../phase1/briefs/tasks_app_redesign.md)
- Seed: [separate-backlog-page](../../phase1/seeds/separate-backlog-page.md)
- Mockup reference: [tasks-app-redesign-mockup.html](../../phase1/spikes/tasks-app-redesign-mockup.html)
- Main files:
  - `packages/apps/tasks/src/element/tasks-backlog.ts` (new, exported from `./element`)
  - `packages/apps/tasks/src/element/backlog.scss` (new, compiled by `tooling/gen-styles.ts`)
  - `packages/apps/tasks/src/element/tasks-backlog.test.ts` (new)
  - `packages/apps/tasks/src/shell/tasks-app.ts`, `shell/checkin.ts`
  - `packages/apps/tasks/src/checkinRequest.ts`

## Technical requirement

### 1. `<spl-tasks-backlog>` component (`src/element/tasks-backlog.ts`)

- Light-DOM custom element built with `html` / `render` from `@stillpointlab/common-format/html` and
  `--spl-*` tokens from `packages/common/src/styles/_tokens.scss`, implementing
  `AppElement<SharedTaskBacklogState>`.
- **List layout:**
  - Compact header bar showing `"Backlog"`, optional `pool.orderWarning` notice, and a `+ New seed`
    button (or `+ New <kind>` for creatable kinds targeting the pool folder; defaults to `seed` when
    present in `kinds`).
  - Dense 1-line rows matching the Stage Matrix card density: priority rank number (`1`, `2`, …),
    kind left accent stripe + compact kind badge (`sd`, `sk`, …), single-line truncated title,
    compact status indicators (`●`, `!`, `⚠`, `⛔`, `⇅`, `PR`, `repo`), and hover-revealed actions:
    `↑` / `↓` reorder buttons and `⋯` menu button.
  - Hover tooltip (`title`) exposes full title, file path, kind, and tags; tags stay hidden on rows
    by default.
  - Clicking a non-tracked row dispatches card selection/open (same event contract as
    `<spl-task-board>`); clicking a tracked row opens the read-only tracked preview.
- **Reordering:**
  - Support drag-reorder via `enablePointerDrag` AND `↑`/`↓` buttons, sending `reorder-pool` with
    the full updated path array (preserving the relative order of filtered-out items when a tag
    filter is active, or disabling drag-reorder with a clear tooltip while filtered so priority
    order is never scrambled accidentally).
- **Card `⋯` menu (minimal — no `Move →` submenus):**
  - `Edit title…` (`dialogs.openTitle` → `set-title`)
  - `Edit tags…` (`dialogs.openTags` → `set-tags` / `add-tag`)
  - `Move to stage…` — opens a compact `<modal-dialog>` (shared via `dialogs.ts`) with **Stage**
    (defaults to `current:` stage, or highest stage), **Phase** (populated from that stage's phases,
    defaulting to `current:` phase or Phase 1), and optional **Column** (defaulting to
    `defaultColumn`) pickers, then runs `move-file` (with inbound-reference scan & fix prompt) and
    removes the card from `/backlog`.
  - Divergence resolution (`Update onto latest` / `Take latest`) when `card.diverged` is set.

### 2. Shell integration (`tasks-app.ts` & check-in)

- When `<spl-tasks-app>` receives `view.type === 'pool'`:
  - Render the merged header section with `Backlog` active in Row 1, the pool description +
    `<spl-tasks-filter>` in Row 2, and `<spl-tasks-backlog>` as the main body.
  - Wire `<spl-tasks-filter>`'s `filter-change` event to filter the displayed Backlog rows and
    update Row 1's live counter (`N backlog items` or `Showing X of Y`).
  - Top-bar **Settings** and **Refresh** work from `/backlog`; **Check in** activates whenever pool
    cards, `order.yaml`, or housekeeping files have uncommitted changes, opening `<checkin-review>`
    with title `"Tasks check-in: Backlog"`.

## Clarifications

- **Reordering while filtered:** Disable drag-reorder and `↑`/`↓` buttons with a clear tooltip
  (`"Clear tag filter to reorder backlog"`) when a tag filter is active, avoiding ambiguous
  interleaving in `unassigned/order.yaml`.
- **Promoting a Backlog card to a Stage:** `"Move to stage…"` uses one flat menu item + a compact
  `<modal-dialog>` rather than cascading submenus, so it scales cleanly to any number of stages and
  phases and works identically in both the local host and Context Manager with zero `HostMenu`
  changes.
- **Note on `SharedTaskBacklogState`:** Ensure the backlog view (or nav extras passed to
  `<spl-tasks-app>`) gives `<spl-tasks-backlog>` the available `nav.stages` + `currentPointer` so
  the `"Move to stage…"` modal can populate its Stage and Phase dropdowns without an extra round
  trip.

## Non-goals

- Cross-stage vertical grooming list or inline expandable full editor
  ([backlog-view](../../../../../packages/apps/tasks/docs/tasks/unassigned/seeds/backlog-view.md) remains a future enhancement).
- Per-stage unassigned bins ([stage-backlog-bin](../../../../../packages/apps/tasks/docs/tasks/unassigned/seeds/stage-backlog-bin.md)).

## Acceptance / completion checklist

- [x] Navigating to `/backlog` in the local host and harness renders the ordered `unassigned/` pool
      with `<spl-tasks-filter>` working live.
- [x] Reordering via drag and `↑`/`↓` updates `unassigned/order.yaml` cleanly (and disables safely
      while a tag filter is active).
- [x] Creating a new seed, editing title/tags, promoting a card via `"Move to stage…"` (with
      inbound-reference scan), and checking in pool changes all work from `/backlog`.
- [x] Unit tests (`tasks-backlog.test.ts`, `tasks-app.test.ts`, `dialogs.test.ts`) and
      `npm run check` pass.
