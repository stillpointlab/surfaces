---
column: done
created: 2026-12-30T19:55:00-07:00
tags: [backlog, docs]
---

# Backlog triage and the phases

> Written by an agent on 2026-12-30 for Jamie to correct. The sizes, the piles and the phases are
> the agent's proposals. An answer recorded under a question is Jamie's.

Jamie, 2026-12-30: "phase 1 will be triage the backlog and figure out a set of phases for this stage
to address the low hanging fruit. Part of that is re-classifying the backlog into correct categories
since we only had seed before. [...] we will prioritize bugs and then small seeds and then tweaks,
but group them appropriately into phases".

## What was read

The 15 seeds and one test plan that came from the repository-wide board, each against the code.
Nothing was run in a browser. The repository-wide backlog was not triaged.

**Small** is one pull request with no design to settle. **Medium** is a short spec, or a few pull
requests. **Large** opens with a spike.

## Bugs

| Card                                                                                                               | Size   |
| ------------------------------------------------------------------------------------------------------------------ | ------ |
| [A new card takes a path a card moved away from](../../phase2/bugs/a-new-card-at-a-path-a-card-moved-away-from.md) | Small  |
| [A page whose stage is gone](../../phase3/bugs/a-tasks-page-whose-phase-is-gone.md)                                | Small  |
| [Undoing a move strands its links](../../phase3/bugs/move-undo-reference-strand.md)                                | Medium |
| [A card's preview is not rendered Markdown](../../phase3/bugs/a-cards-preview-is-not-rendered-markdown.md)         | Medium |

## Seeds

| Card                                                                                              | Size                        | Why                                                                                                |
| ------------------------------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------- |
| [A new task window](../../phase2/seeds/a-new-task-window.md)                                      | Medium                      | A dialog, a body on the create op, and Context Manager's side                                      |
| [A title for a Tasks app](../../phase4/seeds/a-title-for-a-tasks-app.md)                          | Small                       | An optional `label` in `tasks.yaml`, as the inventory has                                          |
| [Reflections and changelog in tasks](../../phase4/seeds/the-devlogs-as-task-cards.md)             | Small, if they become cards | Kinds are data in `tasks.yaml`, and the editor opens any Markdown card in a declared kind's folder |
| [Phase close ritual](../../phase4/seeds/phase-close-ritual.md)                                    | Small                       | A reminder in the close dialog                                                                     |
| [Related tasks](../../phase4/seeds/related-tasks.md)                                              | Small                       | A `related:` list in the frontmatter, shown as links in a section that starts collapsed            |
| [Stage-level unassigned bin](../../../unassigned/seeds/stage-backlog-bin.md)                      | Medium                      | A new place for cards, in the core, the board and the moves                                        |
| [Add tests](../../../unassigned/seeds/task-view-tests.md)                                         | Large                       | The `test` kind and its template exist. The poll-style controls do not                             |
| [An open pull request's files](../../../unassigned/seeds/an-open-pull-requests-files-in-tasks.md) | Large                       | Mostly Context Manager's                                                                           |
| [Roadmap view](../../../unassigned/seeds/roadmap-view.md)                                         | Large                       | A new page and a model of time                                                                     |
| [Feature board](../../../unassigned/seeds/feature-board.md)                                       | Large                       | Nothing records a feature today                                                                    |

The preview bug was found during the triage. Four cards were removed: the backlog view, a grooming
list (question 5), the changelog and followups views, which had no body (question 4), and the task
board refresh test plan (question 6).

No card is a tweak. Those will come from Jamie's testing.

## The phases

Looked at again at each phase's close, against what has come in.

1. **Triage and plan.** This phase.
2. **Adding cards:** the new task window, and the bug about a new card's path, which is in the same
   code.
3. **Bugs:** the other three, and those filed by then.
4. **Small seeds:** the app's title, related tasks, the close reminder, and reflections and changelog as
   cards.
5. **Tweaks** filed by then.

Not in the stage: every seed marked large (Jamie, question 5), unless the stage comes out at one or
two phases and needs more. The stage-level bin is proposed out too.

Context Manager takes the new tasks app at a milestone and not at each phase (Jamie, question 7).
Proposed: after phase 3, about half way, and at the stage's close.

## For whoever starts phase 2

- Phase 2's cards are still in the backlog:
  [the new task window](../../phase2/seeds/a-new-task-window.md), whose "To settle" list is open
  and comes first, and
  [the new card's path](../../phase2/bugs/a-new-card-at-a-path-a-card-moved-away-from.md). Moving
  them to `stage1/phase2/` is phase 2's first step.
- Jamie takes questions three at a time, not as one block.
- Context Manager has a tab for the stage, "surfaces / tasks Stage 1", with a receipt for each phase.
  Phase 2 needs its own. A receipt or the tab closes only on Jamie's word.
- At the phase's close: cards to `done`, the pointer moved on, a section in the
  [changelog](../../phase5/changelogs/stage1-changelog.md), and the tag, which carries the app's name.

## For whoever starts phase 3

- Its cards are still in the backlog: the three bugs left in the table above. Jamie has added a fourth
  for this stage, not yet filed: the local host's file watching tests.
- **Which tests fail** (2026-12-30, Jamie's Mac Mini, Node 24). It varies from run to run:
  - `watcher.test.ts`: "still hears a folder that was removed and made again in one burst" and "watches
    names in a folder outside the tree, through a replace by rename".
  - `host.test.ts`: "sends changed for a file written outside the server", "keeps reporting a file an
    editor replaced by a rename" and "sends listed and changed when files appear and go, in new folders
    too".
  - `cli.test.ts`: "streams events over HTTP", once, in phase 1's full run.
  - `watcher.test.ts` run alone passed each of the four times it was tried. The one failure whose
    message was read is a timeout at 5 s: the event never came.
- **A likely cause, not proven for each test:** on macOS a watch is not listening yet when `fs.watch`
  returns. In a probe outside the repository, a file written 0 to 5 ms after `watch()` was missed 6
  times in 80, and one written 20 ms or more after was missed 0 times in 120. The tests write as soon as
  `ready` resolves, and `ready` does not wait for that. If this is the cause, a real change in that
  moment is missed too, so it may be the watcher's to fix and not only the tests'.
- The same probe often got an event for a file written just before the watch was opened, so an extra
  event is to be expected as well.
- Context Manager's pin is proposed to move after this phase, and its walks' `createCardInPhase` changes
  with it (in the [follow-ups](../../phase5/followups/stage1-followups.md)).

## For whoever starts phase 4

- Its cards are still in the backlog, all seeds marked small:
  [a title for a Tasks app](../../phase4/seeds/a-title-for-a-tasks-app.md),
  [related tasks](../../phase4/seeds/related-tasks.md),
  [the phase close ritual](../../phase4/seeds/phase-close-ritual.md) and
  [reflections and changelog as cards](../../phase4/seeds/the-devlogs-as-task-cards.md). Moving
  them to `stage1/phase4/` is the phase's first step.
- Jamie's answers to questions 1 to 3 below settle their shape: the close ritual is a reminder only, the
  related list can be collapsed and starts collapsed, and the cards for reflections and changelog are the
  first to give way.
- Tweaks from Jamie's testing of phases 2 and 3 go to phase 5, unless Jamie says otherwise.
- Context Manager's pin has moved, with what had to change there ([context-manager#1490](https://github.com/stillpointlab/context-manager/pull/1490)).
  Jamie started the production release on 2026-12-31. The next one is proposed at the stage's close.
  Ask Jamie before anything is released.

## For whoever starts phase 5

- It is planned as the stage's last phase. Its one piece of work so far is
  [Context Manager drops some Markdown formatting](../../phase5/bugs/markdown-formatting-lost-in-context-manager.md),
  with Jamie's condition on security: a pull request here, then one in Context Manager.
- No tweak has been filed. Ask Jamie for any from testing phases 2 to 4.
- The stage's [changelog](../../phase5/changelogs/stage1-changelog.md) and
  [follow-ups](../../phase5/followups/stage1-followups.md) close with it. The
  [reflections](../../phase5/reflections/stage1-reflections.md) are Jamie's to write.
- The next Context Manager release is proposed at the stage's close. Ask Jamie before anything is
  released.

## Questions for Jamie

1. **Phase close ritual:** a reminder in the close dialog, or tags made by the app? Proposed: the
   reminder.
   - **Jamie, 2026-12-30:** "reminder is enough, I almost always get the agent to do stage
     management".
2. **Related tasks:** one `related:` key shown as links, or typed relations? Proposed: the key.
   - **Jamie, 2026-12-30:** "I can't recall where that request appears. perhaps you need to give me a
     mockup of that simple list of links in context". It came from the old backlog spreadsheet,
     imported into Context Manager on 2026-08-11. Then,
     on the mockup: "related list is fine, let's make it collapsable and collapsed by default".
3. **Reflections and changelog:** cards of new kinds in a stage's closing phase? Proposed: yes, with
   follow-ups, from this stage on and with no move of the older ones.
   - **Jamie, 2026-12-30:** "if it is small it would be a nice to have". So it is in phase 4, and the
     first there to give way.
4. **Changelog view and followups view:** remove both? Proposed: yes.
   - **Jamie, 2026-12-30:** "yes, new task supercedes it". Both are removed.
5. **Large seeds:** is any wanted in this stage, or no longer wanted at all?
   - **Jamie, 2026-12-30:** "yes, large ones can stay out; this is low hanging fruit not new major
     work (unless we end up with only one or two phases and need to pad the stage). I do want to
     review grooming view, since we added the backlog view and it may no longer be needed".
   - **The grooming view, compared with the backlog page** (read in the code). The page already has
     the ranked one-line rows, a row that opens in place to an excerpt or a pinned, resizable
     preview, one editor open at a time beside the list, and "Move to stage…". What is left is one
     list that runs through the stages and phases and then the backlog, with headings that fold, and
     the full editor inside the row. Proposed: drop the card.
   - **Jamie, 2026-12-30:** "let's drop". The card is removed.
6. **The refresh test plan:** back to Context Manager, or dropped? Proposed first: back.
   - **Jamie, 2026-12-30:** "need more context on this one".
   - **Read again:** it is a list of steps for trying the board's Refresh button by hand with a real
     GitHub repository, from 2026-08-29 and never walked. Each of its cases now has an automated test:
     the tasks app's shell tests, Context Manager's refresh job tests, and its walk
     `29-board-refresh-1A-1B`. Proposed now: drop.
   - **Jamie, 2026-12-30:** "drop on the test plan". It is removed.
7. **Releases:** does Context Manager's surfaces pin move at each phase's close? Proposed: yes, so
   that each phase can be tested in production. Context Manager's own stage 10 plans one move.
   - **Jamie, 2026-12-30:** "let's plan for a milestone releases, like 1/3 or 1/2 way through".
