---
column: todo
created: 2026-12-30T19:25:00-07:00
tags: [feature, apps, docs]
---

# Reflections and changelog in tasks

Jamie, 2026-12-30, at stage 9's close: "move the reflections and changelog into tasks so I can work
with them there".

Today a stage's `changelog.md`, `reflections.md` and `followups.md` sit in `docs/devlogs/stage<N>/`,
outside the tasks app's folder (`docs/tasks/`). The board does not list them, and the in-app editor
refuses them: `taskCardPathProblem` in `packages/apps/tasks/src/cardOps.ts` takes only a Markdown file
in a declared kind's folder of a board or the pool.

An agent's part of the close usually merges first, and Jamie then writes the reflections in Context
Manager. That is the flow this should serve.

## To settle

- Whether they become cards of new kinds in the closing phase, or files of the stage itself, which
  the board has no place for today (every card sits in a phase or the pool).
- Whether `followups.md` moves with them.
- Whether earlier stages' devlogs move too, and the links to them.
- What becomes of `docs/devlogs/README.md` and the two templates.

## Beside it

- Two older seeds with no body, "Changelog view" and "Followups view", were removed for this one
  (Jamie, 2026-12-30: "new task supercedes it").
- [An open pull request's files in tasks](../../../unassigned/seeds/an-open-pull-requests-files-in-tasks.md): editing these
  before their pull request merges.
