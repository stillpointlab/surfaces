---
created: 2026-12-02T14:30:00-07:00
tags: [apps, tasks]
---

# The board asks about moved links in its own dialog

When a card is moved and other files link to its old place, the task board asks whether to
update those links with the browser's own confirm box (`window.confirm`, in
`packages/apps/tasks/src/element/task-board.ts`). Every other question the board asks is in its
own dialog (`dialogs.ts`, over `<modal-dialog>`). The browser's box cannot be styled, blocks the
page while it is open, shows the list of files as plain lines, and a browser may stop showing it
after a few in a row.

The stage 6 release walk met it (steps 5.1 to 5.3); it is older than that stage. Jamie,
2026-12-02: "let's move into a seed if one doesn't exist".

## What it would take

- A dialog of the board's own for the question, with the files that link to the card as a list,
  and the same two answers.
- The walk's scripts answer the browser's box today; they would answer the dialog.
