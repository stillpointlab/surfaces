---
title: "Context Manager's host writes an op's changes one at a time"
tags: [code, apps, host-contract]
created: 2026-12-30T17:00:00-07:00
---

Moved here from Context Manager's pool on 2026-12-30, in its stage 10 pool triage (question 26).
Jamie: "we can pass to surfaces. For those passes, make sure the tasks are created in surfaces so I
don't lose them". It was noticed on 2026-11-26 by
[the spike on Context Manager adopting the runner](../../stage6/phase3/spikes/context-manager-on-the-runner.md),
by reading. It has never been made to happen.

## The fault, which is in Context Manager's code

- Context Manager runs its own `AppHostService` (`src/services/apps/appHost.ts` there), not the
  runner. Its write loop writes one change at a time, each a draft save. A refusal part-way (a
  draft save in progress, a cache failure, a move's bookkeeping failing after its draft is saved)
  leaves the earlier changes written.
- Only Tasks has ops of more than one change: `move-file` with its prune, `close`,
  `fix-references`. Nothing is destroyed: the earlier changes stay, and closing again after a
  reload skips what moved.
- Fixed there on 2026-11-26 for one case: before its first write, its `runOp` asks again whether
  every file it rewrites or moves has a good, and refuses with `APP_FILE_NOT_LINKED`.
- Inferred there, not traced: a write to a good released just before it, with no second load, goes
  to a dormant good and is not seen until the file links again.

## What surfaces has, read on 2026-12-30

- The runner writes an op's changes "in one `put`" (`packages/common/src/host/runner.ts`), and the
  storage port's `put` is to "write all the changes or none"
  (`packages/common/src/host/index.ts`). The local host's port repeats the promise
  (`packages/hosts/local/src/server/port.ts`). So on the runner the fault is answered by the
  port's contract.
- The runner also refuses a write over a file the load could not read, and a path the changes name
  twice. Context Manager's host does neither.
- Not checked: whether a test makes the local port or the memory port fail part-way through a
  `put` and reads that nothing was written.

## What is surfaces' to do

- It belongs with [Context Manager on the runner](context-manager-on-the-runner.md): a port over
  Context Manager's storage has to keep "all or none" when each write is a draft save. That is the
  hard part of the adoption, and this card is the case that shows it.
- Until Context Manager is on the runner, the fault stays in its host. Nothing in this repository
  fixes it there.
