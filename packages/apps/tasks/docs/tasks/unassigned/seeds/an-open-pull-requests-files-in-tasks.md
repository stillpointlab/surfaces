---
created: 2026-12-30T19:25:00-07:00
tags: [feature, apps, host-contract]
---

# An open pull request's files in tasks

Jamie, 2026-12-30, at stage 9's close, on working with the reflections and changelog in tasks: "I
think we did some work where then I would be able to see the open PR and files in it and alter it
there? if that isn't supported that should also be a new seed".

Part of it is supported. Read in the code on 2026-12-30, not tried in the running app.

## What stage 9 built

In Context Manager, after a Refresh, a card that is already on `main` and is changed by an open pull
request shows the pull request's version, opens in the editor with it, and can be pushed back onto
that pull request.

## What is missing

- **A card the pull request adds.** The board is built from the default branch's file tree and the
  files already in Context Manager (`AppFilesService.visiblePaths`), so a file that exists only on the
  pull request's branch has no card until it merges. A new `reflections.md` is this case.
- **The pull request as a thing to open.** Nothing lists an open pull request's files. Its number is
  offered as a place to push to.
- **Its files that are not cards.** Discovery keeps only paths under the tasks folder, and the editor
  opens only cards.

## To settle

- Whether a card that exists only on a branch shows on the board, marked as such, or only in a view
  of its pull request.
- Whether the view lists files outside the tasks folder, to read or to edit.

## Beside it

- [Reflections and changelog in tasks](../../stage1/phase4/seeds/the-devlogs-as-task-cards.md).
- [Interactive merge view](../../../../../../formats/code/docs/tasks/unassigned/seeds/interactive-merge-view.md).
