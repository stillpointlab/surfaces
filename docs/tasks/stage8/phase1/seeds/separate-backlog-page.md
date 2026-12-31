---
column: done
created: 2026-12-18T14:45:00-07:00
tags: [feature, apps]
---

# Separate Backlog page

Remove the sticky `Unassigned` pool sidebar from the Stage board and give the backlog pool its own
dedicated page (`/backlog`) reachable from the primary nav strip.

## Why

Keeping the unassigned pool open as a sidebar eats horizontal space on the Stage board and clutters
day-to-day stage review. Moving it to its own tab keeps both views focused.

## Settled direction (2026-12-18)

- **Start simple (v1):**
  - Dedicated `/backlog` route and `Backlog` tab (with item count) beside the Stage tabs in
    `<spl-tasks-nav>`.
  - Condensed, ordered list of `unassigned/` driven by `unassigned/order.yaml` (kind stripe/badge,
    title, hover tooltip for filename and tags, `+ New seed`, and reorder controls).
  - Shares the new [boolean tag filter](boolean-tag-filter.md).
  - Card `⋯` menu supports moving backlog items into any Stage/Phase (pairs with
    [card-context-menu](../../phase6/seeds/card-context-menu.md)) and Stage cards back to
    Backlog.
- **Later enhancement:** [backlog-view](../../../../../packages/apps/tasks/docs/tasks/unassigned/seeds/backlog-view.md) (cross-stage
  vertical grooming list with inline expandable full editor) remains a separate future upgrade on
  top of `/backlog`.
- See the [redesign mockup spike](../spikes/tasks-app-redesign-mockup.md).
