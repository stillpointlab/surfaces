---
column: in-progress
created: 2026-12-30T19:55:00-07:00
tags: [backlog, docs]
---

# Backlog triage and a draft of the phases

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

| Card                                                                                                                      | Size   |
| ------------------------------------------------------------------------------------------------------------------------- | ------ |
| [A new card takes a path a card moved away from](../../../unassigned/bugs/a-new-card-at-a-path-a-card-moved-away-from.md) | Small  |
| [A page whose stage is gone](../../../unassigned/bugs/a-tasks-page-whose-phase-is-gone.md)                                | Small  |
| [Undoing a move strands its links](../../../unassigned/bugs/move-undo-reference-strand.md)                                | Medium |

## Seeds

| Card                                                                                                                         | Size                        | Why                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------- |
| [A new task window](../../../unassigned/seeds/a-new-task-window.md)                                                          | Medium                      | A dialog, a body on the create op, and Context Manager's side                                      |
| [A title for a Tasks app](../../../unassigned/seeds/a-title-for-a-tasks-app.md)                                              | Small                       | An optional `label` in `tasks.yaml`, as the inventory has                                          |
| [Reflections and changelog in tasks](../../../unassigned/seeds/the-devlogs-as-task-cards.md)                                 | Small, if they become cards | Kinds are data in `tasks.yaml`, and the editor opens any Markdown card in a declared kind's folder |
| [Phase close ritual](../../../unassigned/seeds/phase-close-ritual.md)                                                        | Small or large              | A reminder in the close dialog, or git tags made through each host                                 |
| [Related tasks](../../../unassigned/seeds/related-tasks.md)                                                                  | Small or large              | One frontmatter key shown as links, or typed relations read both ways                              |
| [Stage-level unassigned bin](../../../unassigned/seeds/stage-backlog-bin.md)                                                 | Medium                      | A new place for cards, in the core, the board and the moves                                        |
| [Add tests](../../../unassigned/seeds/task-view-tests.md)                                                                    | Large                       | The `test` kind and its template exist. The poll-style controls do not                             |
| [An open pull request's files](../../../unassigned/seeds/an-open-pull-requests-files-in-tasks.md)                            | Large                       | Mostly Context Manager's                                                                           |
| [Backlog view](../../../unassigned/seeds/backlog-view.md)                                                                    | Large                       | Stage 8 built the simple page. This is the grooming view                                           |
| [Roadmap view](../../../unassigned/seeds/roadmap-view.md)                                                                    | Large                       | A new page and a model of time                                                                     |
| [Feature board](../../../unassigned/seeds/feature-board.md)                                                                  | Large                       | Nothing records a feature today                                                                    |
| [Changelog view](../../../unassigned/seeds/changelog-view.md), [followups view](../../../unassigned/seeds/followups-view.md) | None                        | No body. The devlogs seed covers both                                                              |

The [task board refresh test plan](../../../unassigned/tests/task-board-refresh.test.md) is mostly
about Context Manager's server.

No card is a tweak. Those will come from Jamie's testing.

## The phases, as a draft

Looked at again at each phase's close, against what has come in.

1. **Triage and plan.** This phase.
2. **Adding cards:** the new task window, and the bug about a new card's path, which is in the same
   code.
3. **Bugs:** the other two, and those filed by then.
4. **Small seeds:** the app's title, reflections and changelog as cards, and the small forms of the
   close reminder and related tasks.
5. **Tweaks** filed by then.

Not in the stage unless Jamie says so: the stage-level bin, and every seed marked large.

## Questions for Jamie

1. **Phase close ritual:** a reminder in the close dialog, or tags made by the app? Proposed: the
   reminder.
2. **Related tasks:** one `related:` key shown as links, or typed relations? Proposed: the key.
3. **Reflections and changelog:** cards of new kinds in a stage's closing phase? Proposed: yes, with
   follow-ups, from this stage on and with no move of the older ones.
4. **Changelog view and followups view:** remove both? Proposed: yes.
5. **Large seeds:** is any wanted in this stage, or no longer wanted at all?
6. **The refresh test plan:** back to Context Manager, or dropped? Proposed: back.
7. **Releases:** does Context Manager's surfaces pin move at each phase's close? Proposed: yes, so
   that each phase can be tested in production. Context Manager's own stage 10 plans one move.
