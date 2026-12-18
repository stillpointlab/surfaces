---
column: todo
created: 2026-12-18T15:40:00-07:00
tags: [apps, polish]
---

# Review: Phase 4 mid-stage feel check (gate to Phase 5)

_Human check-in gate at the close of Phase 4 (Jamie, 2026-12-18): a quick ~2-minute pass in the
local host after [unified-sheet-matrix-and-nav](../specs/unified-sheet-matrix-and-nav.md) and
[separate-backlog-page](../specs/separate-backlog-page.md) land, before Phase 5 (theme polish) and
Phase 6 (Context Manager adoption)._

## Setup

- [ ] `npm run build` and `npm run serve -- .` (or against a scratch tasks repo).

## Checks

- [ ] **Stage-only landing & redirect:** Opening Tasks lands on the current Stage view; visiting an
      old `/stage/7/phase/5` URL redirects cleanly to `/stage/7?phase=5` with Phase 5 pre-filtered.
- [ ] **Merged header density:** Stage tabs + `Backlog` tab (row 1) and Phase filter pills +
      `Filter tags ▾` (row 2) feel compact with no extra boxes or wasted vertical space.
- [ ] **Unified Sheet Matrix feel:** Single `Todo | In progress | Done` header, full-width `Phase N`
      rows, collapsed empty phases, and 1-line cards (tags/filenames on hover) feel scannable at
      Google Sheets density.
- [ ] **Drag-and-drop by hand:** Drag a card across columns within a phase, across phases, and onto
      a collapsed empty phase row.
- [ ] **Infix + visual tag filter:** Open `Filter tags`, build a grouped expression visually (e.g.
      `(apps AND (polish OR quick-win))`), edit the infix bar directly, verify mixed `AND`/`OR`
      rejection, collapse to summary pill, and clear.
- [ ] **`/backlog` page:** Reorder via drag and `↑`/`↓`, filter with `<spl-tasks-filter>`, and
      promote a card via `⋯ → Move to stage…`.
- [ ] **Phase actions & Settings:** Open a phase row's `⋯` menu (`+ New …`, `Set as current phase`,
      `Close…`) and top-bar `Settings`.

## Gate outcome

- Record any quick density/spacing tweaks to fold into Phase 5, then move this card to `done` to
  unlock Phase 5.
