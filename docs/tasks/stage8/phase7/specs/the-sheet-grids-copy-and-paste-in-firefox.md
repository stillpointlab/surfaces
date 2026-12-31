---
column: done
pr: 327
created: 2026-12-20T02:49:00-07:00
tags: [formats, sheet, browsers]
---

# Spec: the sheet grid's copy and paste work in Firefox

_One of stage 8's small backlog tasks. Found on 2026-12-20 by the walk of the
[sheet editor's test plan](../../../../../packages/formats/sheet/docs/tasks/unassigned/tests/sheet-editor.test.md), at its step 1I.2, in
Firefox 159._

## High-level goal

In Firefox, a person selects cells in the sheet editor and presses Ctrl+C, moves, and presses
Ctrl+V. Nothing is copied and nothing is pasted. The same keys work in Chromium, and they work in
Firefox inside a cell's own edit.

## Why it happened

The editor listens for `copy` and `paste` on its shadow root. Chromium aims the event at the
focused cell, so it passes the root. Firefox aims it at the document's selection, and at `<body>`
when there is none. A click on a cell leaves the page no selection, so in Firefox the event went
to `<body>` and never passed the editor.

## Technical requirement

- While it is connected, `<sheet-editor>` also listens for `copy` and `paste` on its document,
  and stops when it is taken out.
- An event that did not pass the editor's root is the grid's when the focus is in the grid and
  the document's selection is empty or collapsed. Everything else about copy and paste is as it
  was: navigation mode only, a read-only grid copies and does not paste, and an edit's own keys
  are the textarea's.
- An event that did pass the root is handled once, by the root's listener.
- A selection of the page's own, with the focus still in the grid, is left to the browser. Both
  browsers aim that copy at the selection, and neither gave it to the grid before.

## Non-goals

- `cut`. The grid has no cut today, in any browser.
- The browser's Edit menu and the context menu in Firefox: they send the same events, and were
  not driven.

## Acceptance / completion checklist

- [x] `sheet-editor-clipboard.test.ts`: seven cases for an event aimed at the page. Three fail
      with the fix taken out (copy, paste, and the read-only copy).
- [x] The package's tests pass (27 files, 496 tests), with `tsc` and ESLint.
- [x] In the harness, by the keys alone, Firefox 159 and Chromium 159: A1:C1 copied and pasted at
      A3, undone by Ctrl+Z; a copy and paste inside two cells' edits; a page selection with the
      focus in the grid left alone. The same script on the code before the fix: Firefox pastes
      nothing, Chromium is the same as after.
- [ ] Only a headless Firefox was driven. This box has no display.
- [ ] A copy to and from a spreadsheet application: not tried (the plan's step 1I.1, by hand).
- [ ] Safari: not tried. Where Safari aims the event was not looked up.
