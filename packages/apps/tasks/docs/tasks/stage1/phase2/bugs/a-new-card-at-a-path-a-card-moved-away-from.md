---
column: done
title: 'A new card can take a path a card moved away from, while the file is still there'
tags: [code, apps, host-contract]
created: 2026-12-30T17:00:00-07:00
---

Moved here from Context Manager's pool on 2026-12-30, in its stage 10 pool triage (question 26),
where it was "The app host does not ask whether a new file's path is free". Jamie: "we can pass to
surfaces. For those passes, make sure the tasks are created in surfaces so I don't lose them". It
was noticed on 2026-11-26 by
[the spike on Context Manager adopting the runner](../../../../../../../../docs/tasks/stage6/phase3/spikes/context-manager-on-the-runner.md),
by reading. It has never been made to happen.

## The case that is the Tasks app's

- `occupied` in `packages/apps/tasks/src/cardOps.ts` is every path a new or moved file may not
  take: the host's paths, with the moved-away ones freed. A moved-away path is a pending move's
  first path (`movedAwayOf` in `projection.ts`): the card has moved on, and the move is not yet
  checked in, so the file is still in the tree.
- A new card whose title makes the same name is placed at that path. No other actor is needed.
- Not traced: what the check-in then does. It may take the move and the new file together, or
  report a conflict for the whole board.
- Pending moves are a host's knowledge, laid over the snapshot (`RunnerHost.know`). Context
  Manager has them. A search of the local host's app host finds none, so the case may not arise
  there.

## The case that is the host's

- In Context Manager's host (`src/services/apps/appHost.ts` there), a `create` is checked only for
  being under the instance's folder. The app's core decides a path is free from the paths it was
  given. A sync between the load and the write can put a file there (the same person in another
  tab, or an agent's `sync_repo`). The seeded file then shows in front of the tree's file; the
  check-in finds the path at the head, reports a conflict and commits nothing. No upstream file is
  written over.
- Read on 2026-12-30: the storage port has a refusal for this, `HOST_PATH_EXISTS`
  (`packages/common/src/host/index.ts`). Not checked: that the local port answers it for a
  `create` over a file that appeared after the load.
- A host check like `create`'s would undo what Tasks frees on purpose, and reads the same tree the
  core read, so by itself it would not close the sync case.

## What is surfaces' to do

- First: trace the check-in of a new file at a moved-away path, in a host with pending moves.
- Then: whether `occupied` should free a path whose file is still there.
- The host's half belongs with [Context Manager on the runner](../../../../../../../../docs/tasks/unassigned/seeds/context-manager-on-the-runner.md).

## At the stage 1 triage (2026-12-30)

A bug, and small. The check-in is now traced, by reading and not by a run. Context Manager's
check-in (`src/services/tasks/checkin.service.ts` there) counts a new file whose path exists at the
head as a conflict, and one conflict stops the whole check-in. So a new card at a moved-away path
blocks every change on the board until the move has merged or the card is renamed. The likely fix is
here: `createTaskCard` refuses a path a pending move has left, while a move back to it stays allowed.

## Fixed (2026-12-30, phase 2)

`createTaskCard` refuses a path that a pending move has left while the file is still in the host's
paths, and says to use another title or check in the move first. Once the old file is gone the name is
free. A move back to the path is still allowed, and so is moving another card there.

Reading for the fix found a second effect: the new card would not have shown on the board, because the
path is hidden as the moved card's old one.

The host's half, a file that arrives between the load and the write, is not changed here. It stays
with [Context Manager on the runner](../../../../../../../../docs/tasks/unassigned/seeds/context-manager-on-the-runner.md).
