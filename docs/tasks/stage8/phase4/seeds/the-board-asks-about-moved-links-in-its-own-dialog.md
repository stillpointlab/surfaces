---
column: in-progress
pr: 285
created: 2026-12-02T14:30:00-07:00
tags: [apps, tasks]
---

# The board asks about moved links in its own dialog

When a card is moved and other files link to its old place, the task board asks whether to
update those links with the browser's own confirm box (`window.confirm`, in
`packages/apps/tasks/src/element/task-board.ts` and `tasks-backlog.ts`). Every other question the
board asks is in its own dialog (`dialogs.ts`, over `<modal-dialog>`). The browser's box cannot be
styled, blocks the page while it is open, shows the list of files as plain lines, and a browser may
stop showing it after a few in a row.

The stage 6 release walk met it (steps 5.1 to 5.3); it is older than that stage. Jamie,
2026-12-02: "let's move into a seed if one doesn't exist".

Pulled into Stage 8, Phase 4 (2026-12-19) to eliminate all `window.confirm` calls across
`@stillpointlab/tasks-app` — both moved-link updates and `Take latest` draft-discard confirmations
in `<spl-task-board>` and `<spl-tasks-backlog>` — using a shared `<modal-dialog>` confirmation
helper in `BoardDialogs` (`dialogs.ts`).

## What it would take

- [x] A reusable `<modal-dialog>` confirmation helper in `BoardDialogs` (`dialogs.ts`) replacing
      all `window.confirm` calls in `task-board.ts` and `tasks-backlog.ts`:
  - Moved-link update prompt showing all referencing file paths in a scrollable list (`Update links`
    / `Leave as is`).
  - `Take latest` discard confirmation (`Discard changes` / `Cancel`, defaulting focus to `Cancel`).
- [x] Unit tests covering confirm, cancel, and Escape flows across `dialogs.test.ts`,
      `task-board.test.ts`, and `tasks-backlog.test.ts`.
- Note: any release-walk scripts that previously answered the browser's native confirm box will
  answer `<modal-dialog id="confirm-dialog">` (updated in Phase 5's release-walk pass).
