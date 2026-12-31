---
column: done
created: 2026-12-30T22:02:00-07:00
tags: [code]
---

# The local host's file watching tests fail on macOS

Jamie, 2026-12-30: "let's add a bug for the local hosts file-watching tests and fix them in this stage
along with the other cleanup". The board's README puts a host's cards on the repository-wide board. This
one is here because it is fixed in this stage.

One or two of the tests in `watcher.test.ts`, `host.test.ts`, `cli.test.ts` and `apps/apps.test.ts`
failed in nearly every full run on Jamie's Mac Mini, on `main` too. CI, on Linux, passed. What was seen
is in the [triage card](../../phase1/reviews/backlog-triage.md#for-whoever-starts-phase-3).

## The cause

It is the watcher, not the tests. Node on macOS keeps one event stream for all of a thread's folder
watches, and starts another in its place each time a watch opens or closes. Measured on 2026-12-30 with
probes outside the repository:

- **Events are lost, not late.** An event that came took about 11 ms. In the idle runs, 7 of 160 never
  came within 4 s.
- **A new watch is deaf for a moment:** up to 3 ms on an idle machine, and up to 14 ms during a full run
  of the suite.
- **An event in flight is lost too,** when another watch opens within a few milliseconds of the change.

So a real change in that moment was missed as well: the page kept showing the old file until something
else changed. The moment comes at the host's start and each time a folder is added or removed.

The opposite happens too: a new stream may tell of a write made just before it opened.

## Fixed

In `packages/hosts/local/src/server/watcher.ts`, on macOS only:

- The watcher keeps a stamp (inode, size, modified time) of each listed file and watched folder. 300 ms
  after its watches last changed it stamps them again, and what differs is reported as if a watch had
  told it.
- An event for a file whose stamp has not moved since it was last reported is passed over.

Two new tests use a watch that hears nothing and an event told late, so both run on Linux as well. The
existing tests are unchanged.

Not covered: a stream that stayed deaf for longer than 300 ms. None was seen.
