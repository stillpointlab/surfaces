---
column: done
created: 2026-12-18T15:15:00-07:00
tags: [apps, feature, polish, major-feature]
---

> A brief captures the _why_ and the desired outcome before any task breakdown exists. Keep it short
> — one page. Specs derived from it live in the sibling `specs/` folder, built from
> `spec.template.md`. The `column:` frontmatter above drives this file's card on the task board.

# Brief: Stage 8 — Tasks app redesign

## High-level goal

Redesign `@stillpointlab/tasks-app` around a compact, scannable Stage view (unified Google-Sheets-like
column matrix with full-width phase rows and an inline phase filter), a separate `/backlog` page, and
an infix boolean tag filter with a visual group builder — folding the `common-format/html` migration
into the rewrite so the redesigned board lands cleanly without raw HTML templates.

## Background

- Jamie's day-to-day Tasks workflow is primarily agent-driven: agents create and update task cards,
  while Jamie scans an entire stage at once, reviews changes, and merges pull requests in Context
  Manager (and occasionally works locally in the `surfaces` local host).
- A review of all open tasks-app items across `surfaces` and `context-manager` (2026-12-18) moved
  three missed tasks-app seeds over from `context-manager` (`task-title-polish`, `check-in-diff`,
  `phase-close-ritual`) and surfaced four higher-priority workflow annoyances that reshape or
  supersede parts of the existing pool:
  1. [Stage-only board and phase filter](../seeds/stage-only-board-and-phase-filter.md)
  2. [Boolean tag filter (infix + visual group builder)](../seeds/boolean-tag-filter.md)
  3. [Separate Backlog page](../seeds/separate-backlog-page.md)
  4. [Condensed unified sheet-matrix board UI](../seeds/condensed-sheet-matrix-board-ui.md)
- An interactive prototype capturing the agreed layout and filter behavior sits in
  [the redesign mockup spike](../spikes/tasks-app-redesign-mockup.md)
  ([`tasks-app-redesign-mockup.html`](../spikes/tasks-app-redesign-mockup.html)).
- **HTML migration folded in:** Jamie ruled on 2026-12-18 to fold
  [task-board-on-html](../seeds/task-board-on-html.md) into this redesign rather than running it as a
  separate pre-pass, because the redesign deletes or rewrites more than half of `task-board.ts`'s
  template-string markup.

### What is there today

- **Standalone phase views:** `tasksPages` (`packages/apps/tasks/src/pages.ts`) lands on
  `/stage/:stage/phase/:phase`. Several actions exist only on Phase view today — top-bar Settings
  (`tasks-app.ts`), `+ New <kind>` buttons, `Set current` (`tasks-nav.ts`), and card `Edit title` /
  `Edit tags` (`task-board.ts`). Stage view renders each phase as a separate bordered box with
  repeated column headers and redundant `"Stage N — Phase M"` row headers (`projection.ts`).
- **Inverted tag bar:** `task-board.ts` dumps every tag in use onto the page and hides cards on
  click (`hiddenTags` exclusion model).
- **Sticky Backlog sidebar:** `Unassigned` renders as a left sidebar on every board, taking width
  away from the columns.
- **Verbose 3-row cards:** Board cards stack title + `⋯`, repeated filename + badges, and wrapped
  tag chips.
- **Menus across hosts:** Context Manager's `<options-menu>` already supports 1-level flyout
  submenus (`children?: MenuItem[]`); the local host's `HostMenu`
  (`packages/hosts/local/src/client/menu/menu.ts`) is currently flat.
- **Raw string templates:** `task-board.ts` (~1,352 lines) carries the last file-level `innerHTML`
  lint exception in `packages/apps/tasks`.

## Desired outcome

- **Stage-only board with phase filter:**
  - Landing (`""`) opens `/stage/:stage` (the current stage). Legacy `/stage/:stage/phase/:phase`
    URLs redirect cleanly to `/stage/:stage?phase=:phase` (pre-filtered).
  - Stage tabs + `Backlog` tab (row 1) and the Phase filter pills (`All phases`, `P1`, `P2 ★`, …,
    `+ Phase`) + collapsed `Filter tags` button (row 2) live in **one compact two-row header section**
    with no separate border boxes or horizontal rule between them.
  - Top-bar **Settings** is available on Stage view. Phase-level actions (`+ New card`, `Set
current`, `Close phase` / `Close stage`) live tucked in each phase row's `⋯` menu. Card `Edit
title` and `Edit tags` work from Stage view.
- **Unified Sheet Matrix UI:**
  - One continuous table with a single shared column header row (`Todo | In progress | Done` with
    counts; no separate `Phase` column).
  - Each phase renders as a full-width `colspan` row (`Phase N`, optional `★ current`, card count,
    tucked `⋯`) directly above its single columns row; empty phases collapse to their header row.
  - Compact 1-line cards: kind stripe + short kind badge (`sd`, `sk`, `b`, `sp`, `r`, `t`), truncated
    title, compact status pills (`●`, `⛔`, `⇅`, `PR`), hover-revealed `⋯`. Filenames and tags are
    hidden on cards by default and shown on hover (tooltip) and in edit/detail flows.
  - Styled exclusively with `surfaces`'s `--spl-*` design tokens and verified in both light and dark
    schemes across the local host and Context Manager.
- **Infix boolean tag filter + visual group builder:**
  - Hidden by default (empty filter = all cards visible); shows one compact expression pill with a
    clear (`✕`) button when collapsed with an active filter.
  - Inclusion semantics (`foo` shows cards with `foo`, hides cards without; includes `untagged`).
  - **Infix-only** syntax (`(apps AND (polish OR quick-win) AND NOT formats)`) requiring explicit
    parentheses whenever `AND` and `OR` are mixed at the same level, synced bidirectionally with a
    visual group builder (`Match ALL (AND)` / `Match ANY (OR)`, `+ Tag`, `+ Group`, `NOT`).
  - Shared by both the Stage board and `/backlog`.
- **Simple separate `/backlog` page:**
  - Removes the `Unassigned` sidebar from Stage view and adds `/backlog` as its own route/tab.
  - Condensed ordered list of `unassigned/` (`order.yaml`) with reorder controls, `+ New seed`, the
    shared boolean tag filter, and check-in support.
  - **No cluttered `Move →` submenus** (Jamie, 2026-12-18): drag-and-drop handles column and phase
    moves on the Stage board without menu clutter.
- **Zero raw HTML templates:** Every rewritten and new tasks component renders via
  `common-format/html` (`html`/`render`), and `task-board.ts`'s `innerHTML` lint exception is
  removed.

### Phase plan (settled 2026-12-18)

| Phase | Focus                                                                                                                                                                | Specs                                                                                                                                                                                                                              |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | This brief, [mockup spike](../spikes/tasks-app-redesign-mockup.md), specs for phases 2–6, and Phase 1 dev tooling (`.yaml` Prettier + `check:tasks`)                 | —                                                                                                                                                                                                                                  |
| 2     | Core views & routing plumbing: `{ type: 'pool' }` projection, stage-only landing, `/stage/:s/phase/:p` redirect, `/backlog` route, `"Phase N"` row labels            | [stage-only-routing-and-pool-view](../../phase2/specs/stage-only-routing-and-pool-view.md)                                                                                                                                         |
| 3     | Shared infix boolean tag filter engine (`tagFilter.ts`) + `<spl-tasks-filter>` visual group builder component                                                        | [boolean-tag-filter](../../phase3/specs/boolean-tag-filter.md)                                                                                                                                                                     |
| 4     | Unified Sheet Matrix board + merged header (folding in `task-board-on-html`), simple `/backlog` page (`Move to stage…` modal), and Jamie's mid-stage feel-check gate | [unified-sheet-matrix-and-nav](../../phase4/specs/unified-sheet-matrix-and-nav.md), [separate-backlog-page](../../phase4/specs/separate-backlog-page.md), [phase 4 feel check](../../phase4/reviews/stage-8-phase-4-feel-check.md) |
| 5     | Light/dark theme polish across the local host, release-walk update, and Stage 8 manual validation                                                                    | [light-dark-theme-and-local-validation](../../phase5/specs/light-dark-theme-and-local-validation.md)                                                                                                                               |
| 6     | Context Manager adoption (pin bump, `{ type: 'pool' }` fact overlay, e2e verification) and post-redesign audit of remaining `tasks` pool seeds                       | [context-manager-adopts-tasks-redesign](../../phase6/specs/context-manager-adopts-tasks-redesign.md)                                                                                                                               |

## Constraints

- **No data-format breaking changes:** `tasks.yaml`, card frontmatter (`column`, `tags`, `title`),
  `stage<N>/phase<M>/<kind>/` layout, and `unassigned/order.yaml` stay 100% compatible with existing
  repositories and agent workflows.
- **Both hosts stay first-class:** Changes in `@stillpointlab/tasks-app` must work cleanly in both
  the `surfaces` local host and Context Manager (including Context Manager's tracked/lazy-link cards,
  check-in flow, PR chips, and dark/light tokens).
- **Infix-only filter syntax:** Do not ship dual syntaxes (no functional `AND(...)` mode).
- **Simple `/backlog` v1:** Keep [backlog-view](../../../../../packages/apps/tasks/docs/tasks/unassigned/seeds/backlog-view.md)'s inline
  expandable editor and cross-stage grooming list out of scope for this stage.
- **Preserve core interactions:** Drag-and-drop card moves (across columns, across phases, and onto
  empty collapsed phase rows), keyboard navigation, and check-in review continue to work.
- **Token hygiene:** All new/updated SCSS uses `--spl-*` tokens from
  `packages/common/src/styles/_tokens.scss` (passing `tooling/check-tokens.ts`).

## Decided (2026-12-18)

- **Remove within-stage `Move` menus; use `"Move to stage…"` modal for `/backlog` & cross-stage:**
  Rely on drag-and-drop for column/phase moves inside a stage, and provide a single flat `"Move to
stage…"` menu item opening a compact `<modal-dialog>` (Stage/Phase/Column pickers) for promoting
  `/backlog` cards (and cross-stage moves) without menu clutter or `HostMenu` submenu work.
- **Context Manager adoption as Phase 6:** Keep CM adoption (`{ type: 'pool' }` overlay + pin bump)
  as the final phase of Stage 8, matching Stage 6's pattern.
- **Boolean tag filter before board rewrite:** Build `<spl-tasks-filter>` in Phase 3 so Phase 4's
  rewritten Stage board and `/backlog` page plug straight into it.
- **No default-CI Playwright browser tests for `tasks`:** Keep jsdom unit tests + manual walks,
  gated by Jamie's [Phase 4 feel-check review](../../phase4/reviews/stage-8-phase-4-feel-check.md).
- **Phase 1 dev tooling:** Add `.yaml` to Prettier and add a `check:tasks` script in `surfaces` (in
  a separate Phase 1 PR from the specs).

## Open questions

1. **Exact visual/color polish:** Tune the mockup's token mapping (phase divider contrast, kind
   stripes, dark-mode surfaces) against Context Manager's live theme in Phase 5.
2. **Non-stage "Other boards":** Keep the existing `Boards…` fallback for non-`stage<N>/phase<M>`
   boards (if any) intact as a single-board table without breaking `tasksPages`'s `?path=` route.
