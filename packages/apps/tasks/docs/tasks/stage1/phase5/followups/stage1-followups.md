---
column: in-progress
title: 'Stage 1 follow-ups'
tags: [docs]
related:
  - stage1/phase5/changelogs/stage1-changelog.md
  - stage1/phase5/reflections/stage1-reflections.md
---

# Tasks app: Stage 1 Follow-ups

Write-ahead log of knowingly deferred work: short bullets appended at the moment of deferral, by
humans and agents alike. No triage, estimates, or owners at capture time. Reviewed at the next
stage's setup. See [devlogs](../../../../../../../../docs/devlogs/README.md#follow-up-wal).

Opened 2026-12-30 at the stage's setup, with what the repository's stage 9 log left open.

## Carried from the repository's stage 9

- 2026-12-30 (stage close): Context Manager's pin is `bef0bb1`, one merge short of
  [#368](https://github.com/stillpointlab/surfaces/pull/368)'s `.tasks-header-section[hidden]` rule in
  `shell.scss`. Production has the same fix in its own `tasks.scss`; the next pin bump brings the
  shared one.
  Done 2026-12-31: the pin moved past it with the songs app, and then in
  [context-manager#1490](https://github.com/stillpointlab/context-manager/pull/1490).

## Phase 1

- 2026-12-30: two of the local host's tests, "streams events over HTTP" (`cli.test.ts`) and "still
  hears a folder…" (`watcher.test.ts`), timed out at 5 s in a full local run of the suite, and passed
  twice run alone. CI passed.

## Phase 2

- 2026-12-30: when Context Manager's pin moves, its walks' `createCardInPhase` (`e2e/walks/walk.ts`)
  finds "+ New <kind>" only for a kind with a template. A seed, bug or tweak is now made in the new
  task window. New cards' file names there change from underscores to dashes.
  Done 2026-12-31 in [context-manager#1490](https://github.com/stillpointlab/context-manager/pull/1490):
  the file names in the walks. `createCardInPhase` needed no change, since the walks make only briefs and
  spikes. The walks were not run.
- 2026-12-30: the local host's file watching tests fail often on Jamie's Mac Mini, on `main` too: one or
  two of the 146 in `host.test.ts` and `watcher.test.ts` nearly every time the two files run together.
  Jamie, 2026-12-30: "let's add a bug for the local hosts file-watching tests and fix them in this
  stage along with the other cleanup". What was seen is in the
  [triage card's notes for phase 3](../../phase1/reviews/backlog-triage.md#for-whoever-starts-phase-3).
  Fixed in phase 3: [the bug](../../phase3/bugs/the-local-hosts-file-watching-tests.md).

## Phase 3

- 2026-12-30: when Context Manager's pin moves, its `scan-references` (`src/client/apps/tasks/boardOps.ts`
  and `board.service.ts`) should pass the op's `from` to `referencesTo`. Without it, a card moved back
  still leaves the links that a fix had pointed at the path between.
  Done 2026-12-31 in [context-manager#1490](https://github.com/stillpointlab/context-manager/pull/1490).
- 2026-12-30: when Context Manager's pin moves, it should install its sanitizing renderer
  (`src/client/utils/markdownPreview.ts`, today put in by the first `mountMarkdownPreview`) before the
  tasks app draws. Until it does, its cards show the plain excerpt and not Markdown.
  Done 2026-12-31 in [context-manager#1490](https://github.com/stillpointlab/context-manager/pull/1490).
- 2026-12-31: Context Manager's sanitizer (`src/shared/utils/sanitize.ts`) drops `<blockquote>`, so a
  quote in a card's preview shows there as a plain paragraph. It does so for all its Markdown.

## Phase 4

- 2026-12-31: when Context Manager's pin moves, name the three boards here with `label:` in their
  `tasks.yaml` (the repository-wide one, the tasks app's and the songs app's). Before then, production
  would show "unknown key 'label' is ignored" on each.
  Done with this note, for all twelve boards there are since
  [#399](https://github.com/stillpointlab/surfaces/pull/399), to merge once [context-manager#1498](https://github.com/stillpointlab/context-manager/pull/1498) is released.
- 2026-12-31: also when that pin moves, Context Manager should hand `projectCardEntry` its resolved
  tasks (the new last argument). Until it does, a card it answers with alone, after a move or an edit,
  has no related list until the board is read again. The projections it holds by blob were parsed
  without `related`, so they need parsing again too.
  Done in [context-manager#1498](https://github.com/stillpointlab/context-manager/pull/1498), which also loads related cards on other stages for their titles.
