---
created: 2026-12-20T02:52:00-07:00
tags: [formats, sheet, a11y, browsers]
---

# The sheet grid's scroll area is a tab stop in Firefox

In Firefox, when the sheet editor's grid is wider or taller than its pane, Tab from the toolbar
lands on the grid's scroll area (`div.sheet-surface__scroll`, with no role and no name) before it
lands on the cell, and Shift+Tab from the cell lands there before the toolbar. Firefox makes any
scrolling box a tab stop so the keys can scroll it. Chromium 159 did not, and neither does Firefox
when the grid fits.

Found by the walk of the [sheet editor's test plan](../tests/sheet-editor.test.md) on 2026-12-20,
beside its step on Tab (1B), with `values.sheet` (a grid of 1,476 px in a pane of 1,110 px).

What a spec would settle (the claude agent's list, not Jamie's):

- Whether the stop goes (`tabindex="-1"` on the scroll area: the arrow keys already scroll the
  grid by moving the cell) or stays and gets a name.
- `<sheet-preview>`, whose scroll area is the only way to scroll it by keyboard, so the answer
  there may be the other one. It was not tried.
- The other elements with a scrolling box inside them. None was looked at.
