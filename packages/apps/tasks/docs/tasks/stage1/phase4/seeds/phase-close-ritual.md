---
column: done
title: 'Phase close ritual'
tags: [feature, apps]
related: [stage1/phase4/seeds/the-devlogs-as-task-cards.md]
created: 2026-08-11T22:06:12-07:00
---

- changelog + tag
- `closeTasksPhase` and the close dialog live in `surfaces` (`packages/apps/tasks`), alongside
  [reflections and changelog in tasks](the-devlogs-as-task-cards.md); git tagging spans the host contract (local host git repo and
  Context Manager GitHub API).
- **Jamie, 2026-12-30 (stage 1 triage):** "reminder is enough, I almost always get the agent to do
  stage management". So: the close dialog reminds of the changelog and the tag, and the app makes no
  tags.
- Moved from Context Manager's backlog pool, 2026-12-18.

## Built (2026-12-31, phase 4)

- **The close dialog** has a "Not done by closing" list under the cards: bring the changelog up to
  date, and tag the last merge. It is a reminder only: nothing is checked, and a close is never held up.
- **On a board that keeps its documents as cards** the list links to the stage's changelog and
  follow-ups, and at a stage's close to its reflections. A document that has no card yet is named as
  missing.
- **Context Manager** shows it when its pin next moves, with no change of its own.
