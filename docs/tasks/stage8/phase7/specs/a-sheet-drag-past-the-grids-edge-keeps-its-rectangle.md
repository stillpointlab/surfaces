---
column: done
pr: 326
created: 2026-12-20T02:45:00-07:00
tags: [formats, sheet, polish]
---

# Spec: a sheet drag past the grid's edge keeps its rectangle

_One of stage 8's small backlog tasks. Found on 2026-12-20 by the walk of the
[sheet editor's test plan](../../../../../packages/formats/sheet/docs/tasks/unassigned/tests/sheet-editor.test.md), at its step 1B.4, in
Chromium and Firefox._

## High-level goal

A person drags from A1 to D4 and lets go a few pixels past the last cell, as a hand does. The
selection drops to A1 alone. It dropped the moment the pointer left the grid, with the button
still down.

## Why it happened

The drag captures the pointer, so every later pointer event's target is the cell the drag began
on, wherever the pointer is. The editor asks the browser which cell is under the point, and that
is right while the pointer is over a cell. Past the grid's edge there is none, and the editor
fell back to the event's target: the first cell.

## Technical requirement

- During a drag, the cell is the one under the point. With no cell there, the drag keeps the
  rectangle it had: `cellFromEvent` in `packages/formats/sheet/src/editor/sheet-editor.ts`
  answers nothing, and the move is ignored.
- Only a cell of this editor counts. For a point outside the editor, Chromium answers with an
  element of the page around it.
- The pointer-down path is unchanged: it reads the event's target, as before.
- Where there is no `elementFromPoint` (the unit tests' DOM), the event's target is used, as
  before.

## Non-goals

- Scrolling the grid while a drag is held past its edge, as a spreadsheet does.
- Growing the rectangle to the nearest row or column when the pointer is past the edge.

## Acceptance / completion checklist

- [x] `sheet-editor.test.ts`: a drag whose pointer goes over the scroll area, over another table's
      cell and over nothing keeps its rectangle, and so does the release. It fails with the fix
      taken out.
- [x] The package's tests pass (27 files, 490 tests), with `tsc` and ESLint.
- [x] In the harness, Chromium 159 and Firefox 159: a drag from A1 over C3 and out past the right
      edge, and another past the bottom edge, keep their rectangles after the release;
      Shift+Left carries on from the active end; a drag that leaves and comes back in goes on.
- [ ] The local host itself was not driven again with the fix.
- [ ] Touch and pen: not tried.
- [ ] Safari: not tried.
