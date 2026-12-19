---
column: done
pr: 287
created: 2026-12-18T15:40:00-07:00
tags: [apps, polish]
---

# Review: Phase 4 mid-stage feel check (gate to Phase 5)

_Human check-in gate at the close of Phase 4 (Jamie, 2026-12-18): a quick ~2-minute pass in the
local host after [unified-sheet-matrix-and-nav](../specs/unified-sheet-matrix-and-nav.md) and
[separate-backlog-page](../specs/separate-backlog-page.md) land, before Phase 5 (theme polish) and
Phase 6 (Context Manager adoption)._

## Setup

- [x] `npm run build` and `npm run serve -- .` (or against a scratch tasks repo).

## Checks

- [x] **Stage-only landing & redirect:** Opening Tasks lands on the current Stage view; visiting an
      old `/stage/7/phase/5` URL redirects cleanly to `/stage/7?phase=5` with Phase 5 pre-filtered.
- [x] **Merged header density:** Stage tabs + `Backlog` tab (row 1) and Phase filter pills +
      `Filter tags ▾` (row 2) feel compact with no extra boxes or wasted vertical space.
  - NOTE: this is as-designed but my feeling here is I want to also hide the Phase filter pills
    behind a Filter that reveals both the phase pills and the tags filter.
- [x] **Unified Sheet Matrix feel:** Single `Todo | In progress | Done` header, full-width `Phase N`
      rows, collapsed empty phases, and 1-line cards (tags/filenames on hover) feel scannable at
      Google Sheets density.
- [x] **Drag-and-drop by hand:** Drag a card across columns within a phase, across phases, and onto
      a collapsed empty phase row.
  - NOTE: this worked and when I got the dialog to update links and confirmed, then did an Undo it
    took me two steps (the first undo undid the updated links, the second undo the move). I think
    this is right, just making this observation
- [x] **Infix + visual tag filter:** Open `Filter tags`, build a grouped expression visually (e.g.
      `(apps AND (polish OR quick-win))`), edit the infix bar directly, verify mixed `AND`/`OR`
      rejection, collapse to summary pill, and clear.
  - NOTE: would be nice to have some feedback for the expression editor like an auto-complete
    interface where as I write a drop-down appears with tags that math. also would be nice to have
    some kind of indication if I type a tag name that doesn't exist. Also curious how the builder
    interface works with a lot of tags since it is HTML select, so could grow taller than the window
- [x] **`/backlog` page:** Reorder via drag and `↑`/`↓`, filter with `<spl-tasks-filter>`, and
      promote a card via `⋯ → Move to stage…`.
  - NOTE: drag and drop for re-order doesn't auto-scroll the viewport if the mouse reaches the top
    of the viewport. This can happen when the backlog list is taller than the viewport and I start
    to drag a really low item and want to move it to the top.
  - There is no indication of where I am dropping. Ideally there would be a thicker colored line
    in-between where the new item would be inserted so it is clear where the re-order would happen
- [x] **Phase actions & Settings:** Open a phase row's `⋯` menu (`+ New …`, `Set as current phase`,
      `Close…`) and top-bar `Settings`.
  - NOTE: double-clicking and item brings me to the task preview but there is no way to go to edit
    and the only way to go back is to use the browser back button

## Gate outcome

- This is a good first pass and matches in general my vision. Most of the above are tweaks that we
  can decide if we want to do them before we move on or as a separate phase. I think for a couple it
  might benefit from a quick mockup before we commit to surfaces.
