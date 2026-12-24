---
column: done
title: 'Check-in diff'
tags: [feature, apps]
created: 2026-08-11T22:06:12-07:00
completed: 2026-12-24
pr: 365
---

- When moving tasks, in the check-in flow show a diff.
- `<checkin-review>` and `<code-diff>` live in `surfaces` (`packages/components/checkin-review`,
  `packages/formats/code`), and `<spl-tasks-app>` opens the review; hosts supply base/current bytes
  or diff content. Pairs with
  [check-in review length limits and display pass](../../../unassigned/seeds/checkin-review-length-limits.md).
- Moved from Context Manager's backlog pool, 2026-12-18.
- **2026-12-24 (Stage 9 Phases 5 & 7, PR #365 & `context-manager#1468`):** Completed and folded into
  `<checkin-review>` v2 (expandable per-row inline **`Diff ▾`** backed by `buildInlineDiffLines` and
  lazy `loadDiff(path)`) and `<spl-tasks-app>`'s Single-Card Push dialog across both hosts.
