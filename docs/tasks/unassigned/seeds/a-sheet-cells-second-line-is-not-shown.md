---
created: 2026-12-20T02:52:00-07:00
tags: [formats, sheet, design]
---

# A sheet cell's second line is not shown

A cell that holds a line break keeps both lines: the editor's caret edit shows them, and the file
has them as one quoted field. In the grid and in the preview the cell is one line high and does
not wrap, so `first line` and `second line` read "first line second line", and nothing marks the
cell as holding more.

Found by the walk of the [sheet editor's test plan](../tests/sheet-editor.test.md) on 2026-12-20,
at its steps on `edge-cases.csv` (1A) and on a saved cell of two lines (1D), in Chromium and
Firefox. The plan asks that the break "shows as text in its cell", which it does. Whether a second
line should be seen is a design call, and Jamie's.

The ways (the claude agent's list, not Jamie's):

- Leave it: a dense grid of even rows, as now.
- A mark on a cell that holds a line break, and the whole text on hover or in the edit.
- Rows that grow to their tallest cell, as a spreadsheet's wrapped text does. It changes the
  grid's fixed row height, which the scrolling and the gutter lean on.
