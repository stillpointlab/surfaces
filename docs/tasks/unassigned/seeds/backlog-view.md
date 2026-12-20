---
title: 'Backlog view'
tags: [feature, apps, major-feature]
created: 2026-08-11T22:06:12-07:00
---

- customized for backlog grooming
- vertical list from current stage, current phase, next phase, etc., next stage, next stage, then
  backlog
  - each is collapsible (bigger header for stage, smaller header for phase)
  - items in stages/phases aren't ordered
- each card displayed as a row with just title: description on one line
  - click to expand to full size - entire digital good editor displayed
  - rest of rows scroll off screen on expand but pane still is scrollable
    - I can still scroll up and down in the list to see other task/brief/investigation rows and
      headers for other stages/phases
  - only one editor open at a time. If user selects another the old one closes and the new one opens
- Moved from Context Manager's backlog pool, 2026-11-10.
- **2026-12-19 (post-Stage 8 audit):** Stage 8 shipped the simple `/backlog` v1 page
  ([#283](https://github.com/stillpointlab/surfaces/pull/283),
  [#288](https://github.com/stillpointlab/surfaces/pull/288)); this seed remains open for the
  richer cross-stage grooming view (collapsible stage/phase/backlog list + click-to-expand inline
  digital good editor).
