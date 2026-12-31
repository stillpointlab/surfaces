---
column: done
pr: 325
created: 2026-12-20T02:41:00-07:00
tags: [formats, sheet, a11y, polish]
---

# Spec: a sheet button that disables itself keeps the focus in the editor

_One of stage 8's small backlog tasks. Found on 2026-12-20 by the walk of the
[sheet editor's test plan](../../../../../packages/formats/sheet/docs/tasks/unassigned/tests/sheet-editor.test.md), beside its step 1J.3, in Chromium and
Firefox._

## High-level goal

In the local host, a person raised a cell's decimal places to ten with the toolbar button, then
pressed Ctrl+Z to take the last one back. The page said "Undone: Create probe.csv" and a file
they had made earlier was deleted. The decimal places stayed at ten.

The button had disabled itself at its bound. A disabled button takes no focus, so the focus fell
out of the editor to the page, and the page's Ctrl+Z is the host's undo of file operations.

## Technical requirement

- After a toolbar command, the focus goes back to the command's button, as before. When that
  button is now disabled, or is gone, the focus goes to the active cell.
- One place: `focusToolbarCommand` in `packages/formats/sheet/src/editor/sheet-editor.ts`. It
  serves every toolbar command, so any button that disables itself is covered. "Increase
  decimal places" at 10 and "Decrease decimal places" at 0 are the two known.
- No change to the host. Its Ctrl+Z on the page is as designed.

## Non-goals

- Keeping the focus on the button at its bound (a button that says it is disabled and still
  takes focus). It would keep a keyboard user's place in the toolbar. It changes how every
  button of the toolbar is disabled, and is Jamie's call.
- Whether the local host's page-wide Ctrl+Z should undo a file operation with no question. The
  walk's finding is a reason to look at it; a seed's worth, not written here.

## Acceptance / completion checklist

- [x] `sheet-editor-value-formatting.test.ts`: the focus is on the active cell after each decimal
      button disables itself, and stays on a button that can still change. The first fails with
      the fix taken out.
- [x] The package's tests pass (27 files, 491 tests), with `tsc` and ESLint.
- [x] In the harness, Chromium 159 and Firefox 159: ten clicks to the bound, the focus is on the
      active cell, and Ctrl+Z takes back the editor's last step.
- [ ] The local host itself was not driven again with the fix. The walk's script for it is
      kept outside the repository.
- [ ] Safari: not tried.
