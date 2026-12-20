---
column: done
title: 'Task title'
tags: [polish, apps, quick-win]
created: 2026-08-11T22:06:12-07:00
completed: 2026-12-19
pr: 'stillpointlab/surfaces#275'
---

- remove redundant "Stage X Phase Y: Phase Y" title
- In `surfaces` (`packages/apps/tasks/src/projection.ts`), Stage view previously rendered each phase
  row header as `"Stage N — Phase M"` inside a Stage N view; Stage 8 Phase 2
  ([#275](https://github.com/stillpointlab/surfaces/pull/275)) and Phase 4
  ([#282](https://github.com/stillpointlab/surfaces/pull/282)) simplified phase row headers to
  `"Phase M"`.
- Moved from Context Manager's backlog pool, 2026-12-18.
