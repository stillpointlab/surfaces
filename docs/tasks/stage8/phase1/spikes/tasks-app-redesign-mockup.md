---
column: done
created: 2026-12-18T14:45:00-07:00
tags: [apps, feature, polish]
---

> Tech-spike working notes: capture the question, what you find, and where it points — enough that a
> brief can be distilled from it later. Keep it honest about uncertainty; link sources. The
> `column:` frontmatter above drives this file's card on the task board (absent for pooled spikes).

# Spike: tasks app redesign mockup and visual direction

## Question

Before writing a brief or specs for Stage 8's Tasks app redesign (four seeds in
[`../seeds/`](../seeds/)), what should the condensed Stage board, separate Backlog page, and
boolean tag filter actually look and feel like — and how should the visual design align with
`surfaces`'s `--spl-*` design tokens and Context Manager's light/dark themes?

Prompted by Jamie's day-to-day workflow (agents drive cards; Jamie scans stages, reviews, and merges
in Context Manager), where four pain points stood out:

1. Standalone phase views are rarely used ([stage-only-board-and-phase-filter](../seeds/stage-only-board-and-phase-filter.md)).
2. The current tag bar dumps every tag on screen with inverted exclusion logic ([boolean-tag-filter](../seeds/boolean-tag-filter.md)).
3. The sticky Backlog sidebar crowds the board and should be its own page ([separate-backlog-page](../seeds/separate-backlog-page.md)).
4. Cards and phase boxes take too much vertical and horizontal space compared to a Google Sheets workflow ([condensed-sheet-matrix-board-ui](../seeds/condensed-sheet-matrix-board-ui.md)).

## Findings

### Interactive mockup captured (2026-12-18)

A self-contained, zero-dependency interactive prototype matching the settled layout sits beside this
card: [`tasks-app-redesign-mockup.html`](tasks-app-redesign-mockup.html) (open directly in any
browser; includes a Light / Dark switcher wired to `surfaces`'s `--spl-*` token names from
`packages/common/src/styles/_tokens.scss`).

**Settled layout decisions validated in the mockup:**

- **Unified Stage + Phase header section:** Stage tabs + Backlog tab (row 1) and Phase filter pills
  - collapsed `Filter tags` button (row 2) live in one compact bordered section with no separate
    boxes or horizontal rule between them.
- **Unified Sheet Matrix table (no `Phase` column):**
  - Single shared column header row (`Todo | In progress | Done` with stage-level totals).
  - Each phase renders as a full-width `colspan` divider row (`Phase N`, optional `★ current`, card
    count, and tucked `⋯` phase actions) directly above its single columns row inside one continuous
    table. Empty phases collapse to their divider row alone.
  - Phase-level controls (`+ New card`, `Set current`, `Close phase` / `Close stage`) stay tucked in
    each phase row's `⋯` menu; **Settings** moves into the top bar so it is reachable from Stage
    view.
- **Condensed 1-line cards:** Kind left stripe + compact badge (`sd`, `sk`, `b`, `sp`, `r`, `t`),
  truncated title, inline status signals (`●`, `⛔`, `⇅`, `PR` chip), hover-revealed `⋯` menu. Tags
  and repeated filenames are hidden on cards by default (shown on hover tooltip and in edit/detail
  flows).
- **Infix-only boolean tag filter + visual group builder:**
  - Hidden by default (empty filter = all cards visible); shows one compact summary pill when
    collapsed with an active filter.
  - Infix-only expression bar (`(apps AND (polish OR quick-win) AND NOT formats)`) synced
    bidirectionally with a visual group builder (`Match ALL (AND)` / `Match ANY (OR)`, `+ Tag`,
    `+ Group`, per-item/per-group `NOT`).
  - Mixing `AND` and `OR` at the same level without parentheses is rejected with a clear message so
    users never have to fight operator precedence.
- **Simple `/backlog` tab:** Clean, condensed ordered list of `unassigned/` with reorder arrows,
  `+ New seed`, the shared boolean tag filter, and upgraded `⋯` move targets to Stages/Phases.

### Open visual & technical checks to settle before / during the brief

- **Theme & token pass (`surfaces` local host + Context Manager):** Align exact colors, contrast,
  border weights, kind-stripe accents, and dark-scheme tokens against
  `packages/common/src/styles/_tokens.scss` and Context Manager's theme variables (both light and
  dark mode, plus narrow viewports).
- **Drag-and-drop inside the unified table:** Confirm how `pointerDrag` (`packages/common`) behaves
  when columns are `<td>` cells across `<tr>` phase rows (moving a card between columns within a
  phase, moving a card across phases, and dropping onto a collapsed empty phase row).
- **URL & host-contract impact:** Confirm `/backlog` route registration in `tasksPages`
  (`packages/apps/tasks/src/pages.ts`), `/stage/:stage?phase=:phase` query parsing, and redirect
  from `/stage/:stage/phase/:phase` in both the local host and Context Manager (`appView` routes).
- **Card context menu submenus:** Context Manager's `<options-menu>`
  (`src/client/components/options-menu/options-menu.ts`) already supports 1-level flyout submenus
  (`children?: MenuItem[]`). The local host's `HostMenu`
  (`packages/hosts/local/src/client/menu/menu.ts`) is flat today and will need matching 1-level
  submenu support for `Move to → Stage / Phase / Backlog`
  ([card-context-menu](../../phase6/seeds/card-context-menu.md)).

### Sequencing decision: `task-board-on-html` folded into the redesign

Reading `packages/apps/tasks/src/element/task-board.ts` (~1,352 lines):

- The redesign removes or replaces **more than half** of the file's template-string rendering:
  single-phase `render()`, `renderPoolSidebar()`, `renderPoolCard()`, `renderPoolToggle()`,
  `renderFilterBar()`, `renderStage()`, `renderCard()`, and `renderTrackedCard()`.
- **Decided (Jamie, 2026-12-18):** Fold [task-board-on-html](../seeds/task-board-on-html.md) into
  the redesign — write all new and rewritten Stage 8 UI on `common-format/html` and convert the
  remaining small helpers (tracked preview, attention strip) in the same sweep to drop the
  `innerHTML` lint exception with zero throwaway work.

## Recommendation

1. Review [`tasks-app-redesign-mockup.html`](tasks-app-redesign-mockup.html) in both Light and Dark
   modes and tune any `surfaces` / Context Manager token mismatches.
2. Review the drafted [Stage 8 brief](../briefs/tasks_app_redesign.md) and confirm whether
   `pointerDrag` over `<table>` / CSS Grid needs a quick technical spike before Phase 2–4 specs.
3. After the redesign ships, re-review the remaining `tasks`-related seeds in `unassigned/seeds/`
   and retire or update any that are superseded.

## References

- Stage 8 brief: [`tasks_app_redesign.md`](../briefs/tasks_app_redesign.md)
- Interactive mockup: [`tasks-app-redesign-mockup.html`](tasks-app-redesign-mockup.html)
- Stage 8 seeds:
  - [`stage-only-board-and-phase-filter.md`](../seeds/stage-only-board-and-phase-filter.md)
  - [`boolean-tag-filter.md`](../seeds/boolean-tag-filter.md)
  - [`separate-backlog-page.md`](../seeds/separate-backlog-page.md)
  - [`condensed-sheet-matrix-board-ui.md`](../seeds/condensed-sheet-matrix-board-ui.md)
  - [`task-board-on-html.md`](../seeds/task-board-on-html.md)
- Existing code: `packages/apps/tasks/src/pages.ts`, `packages/apps/tasks/src/shell/tasks-app.ts`,
  `packages/apps/tasks/src/element/tasks-nav.ts`, `packages/apps/tasks/src/element/task-board.ts`,
  `packages/apps/tasks/src/element/board.scss`, `packages/common/src/styles/_tokens.scss`
- Related pool seeds: [card-context-menu](../../phase6/seeds/card-context-menu.md),
  [board-theme-pass](../../phase6/seeds/board-theme-pass.md),
  [task-title-polish](../../phase6/seeds/task-title-polish.md),
  [a-tasks-page-whose-phase-is-gone](../../../../../packages/apps/tasks/docs/tasks/stage1/phase3/bugs/a-tasks-page-whose-phase-is-gone.md)
