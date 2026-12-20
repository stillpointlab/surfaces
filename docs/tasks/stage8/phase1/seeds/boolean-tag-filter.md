---
column: done
created: 2026-12-18T14:45:00-07:00
tags: [feature, apps]
---

# Boolean tag filter (infix + visual group builder)

Replace the current dump-all-tags exclusion filter bar (`hiddenTags` in
`packages/apps/tasks/src/element/task-board.ts`) with an inclusion-based boolean tag filter shared
by both the Stage view and the Backlog page.

## Why

Today's filter bar dumps every tag in use onto the page and uses inverted exclusion toggles, making
it noisy and unclear what clicking a tag does.

## Settled direction (2026-12-18)

- **Quiet default:** No tag chips dumped on screen by default; an empty filter means **all cards
  visible**. A compact `Filter tags` toggle opens the filter panel, and when collapsed with an
  active filter, a single summary pill shows the active expression with a one-click clear (`✕`).
- **Inclusion semantics:** Filtering on tag `foo` shows cards carrying `foo` and hides cards without
  it. Include a sentinel for `untagged` cards.
- **Boolean logic with explicit groups:** Support `AND`, `OR`, `NOT`, and nested groups `(...)`,
  e.g. `(apps AND (polish OR quick-win) AND NOT formats)`.
- **Infix-only text syntax + visual group builder (synced bidirectionally):**
  - Use **infix syntax only** (no dual functional `AND(...)` mode).
  - Require explicit parentheses whenever `AND` and `OR` are mixed at the same level so users never
    have to remember operator precedence.
  - Provide a visual group builder (`Match ALL (AND)` / `Match ANY (OR)`, `+ Tag`, `+ Group`,
    per-item and per-group `NOT`) backed by the same AST as the infix text input.
- **Shared component:** Reusable across both the Stage board and the
  [separate Backlog page](separate-backlog-page.md). See the
  [redesign mockup spike](../spikes/tasks-app-redesign-mockup.md).
