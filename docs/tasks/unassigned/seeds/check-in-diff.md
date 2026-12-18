---
title: 'Check-in diff'
tags: [feature, apps]
created: 2026-08-11T22:06:12-07:00
---

- When moving tasks, in the check-in flow show a diff.
- `<checkin-review>` and `<code-diff>` live in `surfaces` (`packages/components/checkin-review`,
  `packages/formats/code`), and `<spl-tasks-app>` opens the review; hosts supply base/current bytes
  or diff content. Pairs with
  [check-in review length limits and display pass](checkin-review-length-limits.md).
- Moved from Context Manager's backlog pool, 2026-12-18.
