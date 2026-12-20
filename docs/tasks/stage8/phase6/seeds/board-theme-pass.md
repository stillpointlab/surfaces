---
column: done
title: 'Board chrome both-themes visual pass'
tags: [polish, apps, quick-win]
created: 2026-08-14T22:45:57-07:00
completed: 2026-12-19
pr: 'stillpointlab/surfaces#297'
---

- board_chrome_tidy (PRs #657 + #659) merged without the spec's manual both-themes pass: #657
  resurrected styles that had been dead selectors for a while (tag pills, attention strip, sticky
  stage pool rail) and #659 restyled the header/pool on top
- eyeball a phase board and a stage view in light and dark; fix anything that looks wrong rather
  than re-burying it
- from stage 3 WAL (2026-08-10)
- Moved from Context Manager's backlog pool, 2026-11-10.
- **2026-12-19 (Stage 8 Phase 5 & Phase 6):** Completed across both hosts — the redesigned Sheet
  Matrix, unified `Filter ▾` drawer, `/backlog` page, and modals were audited and polished in light
  and dark schemes using `--spl-*` tokens only (PR #297 in `surfaces`) and verified in Context
  Manager's light and dark themes during Phase 6 adoption.
