---
column: in-progress
title: 'Stage 1 changelog'
tags: [docs]
related:
  - stage1/phase5/followups/stage1-followups.md
  - stage1/phase5/reflections/stage1-reflections.md
---

# Tasks app, Stage 1: Bugs, Small Seeds and Tweaks Changelog

- **Dates:** 2026-12-30 – (open)
- **Stage Tag:** TBD _(filled with `tasks-stage1-complete` at stage close)_

> Agent-drafted from evidence (merged PRs, git history, task cards). Appended per phase at phase
> close. Regenerable at any time; see [devlogs](../../../../../../../../docs/devlogs/README.md). Reflections
> do NOT belong here — they go in the [reflections](../reflections/stage1-reflections.md).

> The tags carry the app's name, `tasks-stage<N>-phase<M>-complete`, because the repository's own
> stage 1 already has `stage1-phase1-complete`.

---

## Phase 1: The app's own board, and the backlog triaged (`tasks-stage1-phase1-complete`)

Range: 2026-12-30 (`stage9-complete`..`dfce46b`, this app's merges only). Two merges
([#374](https://github.com/stillpointlab/surfaces/pull/374): 40 files, +467/−50;
[#376](https://github.com/stillpointlab/surfaces/pull/376): 23 files, +238/−182). No code changed.

### Shipped

- The tasks app's board at `packages/apps/tasks/docs/tasks/`, with 15 seeds and one test plan moved
  from the repository-wide backlog
  ([#374](https://github.com/stillpointlab/surfaces/pull/374)).
- `bug` and `tweak` as kinds on this board and the repository-wide one
  ([#374](https://github.com/stillpointlab/surfaces/pull/374)).
- The backlog triaged ([the triage card](../../phase1/reviews/backlog-triage.md)): three
  seeds became bugs, one new bug and the
  [new task window](../../phase2/seeds/a-new-task-window.md) seed were added, and four cards
  were removed ([#376](https://github.com/stillpointlab/surfaces/pull/376)).

### Decisions

Jamie's, 2026-12-30, quoted on the brief and the triage card:

- The board starts at the app's own stage 1, not the repository's stage 10.
- The stage takes small work: bugs, then small seeds, then tweaks. Large seeds stay out unless the
  stage comes out at one or two phases. The phases are looked at again at each phase's close.
- Phase 2 opens with the new task window.
- Context Manager takes the new version at a milestone, not at each phase.
- The backlog view, the changelog and followups views, and the task board refresh test plan are
  dropped. The related list starts collapsed, and the phase close ritual is a reminder only.

### Testing & review

- Lint, which checks all three boards, and CI's `check` passed on both pull requests. CI's `browser`
  job was skipped on both.
- For #374 the full test suite was run locally: 5,983 passed, and two of the local host's file
  watching tests timed out, then passed twice run alone (in the follow-ups).
- The bugs' causes were read in the code. Only the card preview bug was seen in the running app.

### Deferred

- See [the follow-ups](../followups/stage1-followups.md): the two slow tests, and the pin note carried from stage 9.

---

## Phase 2: The new task window (`tasks-stage1-phase2-complete`)

Range: 2026-12-30 (`dfce46b..82dd55a`, this app's merges only). Three merges
([#378](https://github.com/stillpointlab/surfaces/pull/378), phase 1's close: 5 files, +77/−3;
[#379](https://github.com/stillpointlab/surfaces/pull/379): 8 files, +51/−17;
[#380](https://github.com/stillpointlab/surfaces/pull/380): 26 files, +797/−129).

### Shipped

- A new card no longer takes the path of a card whose move is not checked in. The refusal says to use
  another title or check in the move first
  ([#379](https://github.com/stillpointlab/surfaces/pull/379);
  [bug](../../phase2/bugs/a-new-card-at-a-path-a-card-moved-away-from.md)).
- The new task window: one "+ New task" button for bugs, tweaks and seeds, an optional title, and a body
  written in `<md-editor>`. It opens from the backlog, a phase's menu and a phase board's toolbar
  ([#380](https://github.com/stillpointlab/surfaces/pull/380);
  [seed](../../phase2/seeds/a-new-task-window.md)).
- The `create-card` op takes an optional title and body, and one of them is required
  ([#380](https://github.com/stillpointlab/surfaces/pull/380)).
- `--md-editor-raw-min-height` in the md format, so its raw view fits a dialog
  ([#380](https://github.com/stillpointlab/surfaces/pull/380)).

### Decisions

The agent's choices, which Jamie accepted at the merge (2026-12-30, "your choices are fine"):

- With no title, the body's first line of text is the card's title and names its file.
- Kinds with a template keep their own "+ New" and the title-only dialog.
- New files are named with dashes, not underscores. Existing files keep their names.

### Testing & review

- The tasks app's 929 tests passed. In the full local run 6,030 passed and three of the local host's
  file watching tests failed. They fail on `main` too (in the follow-ups).
- CI's `check` passed on both pull requests. CI's `browser` job was skipped on both, and passed in a
  run started by hand on #380's branch.
- The window was tried in the development harness: rich and raw text, a refused name, dark mode, and a
  390px wide page. It was not tried in the local host or in Context Manager.
- The check-in conflict behind the bug was found by reading, not reproduced.

### Deferred

- See [the follow-ups](../followups/stage1-followups.md): Context Manager's walk helper, and the file watching tests, which
  Jamie has put in this stage.

---

## Phase 3: Bugs (`tasks-stage1-phase3-complete`)

Range: 2026-12-30 to 2026-12-31 (`82dd55a..b7ff1b2`, this app's merges and the local host's). Five merges
([#382](https://github.com/stillpointlab/surfaces/pull/382), phase 2's close: 5 files, +78/−2;
[#383](https://github.com/stillpointlab/surfaces/pull/383): 14 files, +369/−30;
[#384](https://github.com/stillpointlab/surfaces/pull/384): 4 files, +71/−4;
[#385](https://github.com/stillpointlab/surfaces/pull/385): 16 files, +127/−27;
[#386](https://github.com/stillpointlab/surfaces/pull/386): 24 files, +500/−113).

### Shipped

- The local host no longer misses a file change that macOS drops while a folder watch opens or closes. It
  looks at the files again 300 ms later. The failing tests were right
  ([#383](https://github.com/stillpointlab/surfaces/pull/383);
  [bug](../../phase3/bugs/the-local-hosts-file-watching-tests.md)).
- A page whose stage goes while it is on screen, by an undone "+ Stage" for example, gives way to the
  app's first page. An old link to such a page now offers the way there
  ([#384](https://github.com/stillpointlab/surfaces/pull/384);
  [bug](../../phase3/bugs/a-tasks-page-whose-phase-is-gone.md)).
- Moving a card back, or on again before a check-in, offers to update the links to the path it has just
  left. `scan-references` and `fix-references` take an optional `from`
  ([#385](https://github.com/stillpointlab/surfaces/pull/385);
  [bug](../../phase3/bugs/move-undo-reference-strand.md)).
- A card's preview is Markdown, short and full, by the md format's own renderer. `<md-preview>` gains
  `compact` and `clamp`, and the format `hasPreviewRenderer()`
  ([#386](https://github.com/stillpointlab/surfaces/pull/386);
  [bug](../../phase3/bugs/a-cards-preview-is-not-rendered-markdown.md),
  [spec](../../phase3/specs/a-cards-preview-in-markdown.md)).

### Decisions

The agent's choices, put to Jamie with the pull requests, which Jamie merged without comment on them:

- The short preview is three lines, where it was two.
- In a preview, a web link opens in a new tab. A link to a file is plain text.
- A host that has not put its sanitizing renderer in keeps the plain excerpt.

### Testing & review

- At the top of the stack the full local run passed: 6,047 tests, 25 skipped. The four test files that
  used to fail passed 12 repeated runs in a row.
- CI's `check`, `browser` and `browser-projects` passed at the top of the stack, in a run started by hand.
- All four fixes were tried in the built local host. The links fix was first tried there by hand after
  the merge.
- Not tried: a preview in dark mode, and anything in Context Manager.

### Deferred

- See [the follow-ups](../followups/stage1-followups.md): what Context Manager has to change when its pin moves.

---

## Phase 4: Small seeds (`tasks-stage1-phase4-complete`)

Range: 2026-12-31 (`b7ff1b2..ecfd6ce`, this app's merges only). Eight merges
([#388](https://github.com/stillpointlab/surfaces/pull/388), phase 3's close: 3 files, +68/−1;
[#390](https://github.com/stillpointlab/surfaces/pull/390), the pin's follow-ups: 2 files, +12/−2;
[#392](https://github.com/stillpointlab/surfaces/pull/392): 26 files, +175/−35;
[#393](https://github.com/stillpointlab/surfaces/pull/393): 19 files, +553/−13;
[#395](https://github.com/stillpointlab/surfaces/pull/395): 14 files, +126/−26;
[#396](https://github.com/stillpointlab/surfaces/pull/396): 11 files, +246/−11;
[#398](https://github.com/stillpointlab/surfaces/pull/398): 16 files, +218/−18;
[#394](https://github.com/stillpointlab/surfaces/pull/394), a card for phase 5: 1 file, +83).

### Shipped

- A board can have a name of its own, an optional `label` in `tasks.yaml`. It shows in a host's tree, the
  top bar, the page titles and a check-in's first title
  ([#392](https://github.com/stillpointlab/surfaces/pull/392)). The Settings dialog has a Title field for
  it ([#398](https://github.com/stillpointlab/surfaces/pull/398);
  [seed](../../phase4/seeds/a-title-for-a-tasks-app.md)).
- A card's `related:` list shows on the open card as links, closed until opened
  ([#393](https://github.com/stillpointlab/surfaces/pull/393);
  [seed](../../phase4/seeds/related-tasks.md)).
- This stage's changelog, follow-ups and reflections are cards, of three new kinds
  ([#395](https://github.com/stillpointlab/surfaces/pull/395);
  [seed](../../phase4/seeds/the-devlogs-as-task-cards.md)).
- The close dialog reminds of the changelog and the tag
  ([#396](https://github.com/stillpointlab/surfaces/pull/396);
  [seed](../../phase4/seeds/phase-close-ritual.md)).
- Context Manager has all of it:
  [context-manager#1498](https://github.com/stillpointlab/context-manager/pull/1498) moved its pin to
  `ecfd6ce`, and was released to production on 2027-01-01.
- After the tag, because it waited for that release:
  [#400](https://github.com/stillpointlab/surfaces/pull/400) names the repository's twelve boards.

### Decisions

Jamie's:

- The Title field in the Settings dialog is part of this phase (2026-12-31, "I think that should be part
  of this").
- Context Manager takes this phase now, and not at the stage's close, "so we can close out that task and
  move on" (2026-12-31).
- One Markdown cleanup list shared with Context Manager goes in phase 5, as long as Context Manager's
  security is not lessened (2026-12-31;
  [bug](../bugs/markdown-formatting-lost-in-context-manager.md)).

The agent's choices, put to Jamie with the pull requests:

- `related:` is written by hand, and only the card that lists another shows the link.
- The board does not offer to create the three document kinds.
- The close reminder checks nothing and never holds up a close.

### Testing & review

- At the top of the stack the full local run passed: 6,085 tests, 25 skipped. CI passed there and on
  `main` at `ecfd6ce`.
- A board's title was set and cleared in the built local host, and the file came back byte for byte.
- For context-manager#1498, 7,005 unit tests passed locally, and CI passed on the pull request and on the
  commit released. Its pages were not tried in a browser before the release.

### Deferred

- Nothing new. Both of the phase's [follow-ups](../followups/stage1-followups.md) are done, the second
  with #400.
