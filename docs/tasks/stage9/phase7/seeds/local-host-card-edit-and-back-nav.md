---
column: done
created: 2026-12-19T15:05:00-07:00
completed: 2026-12-24
pr: 363
tags: [apps, polish, host-contract]
---

# Edit and Back navigation when opening an app card in local host

From Jamie's Stage 8 Phase 4 feel check (2026-12-19, PR #287): double-clicking a task card in the
local host opens its Markdown preview, but offers no **Edit** button and no in-page way to return
to the Tasks board other than browser Back (or clicking the app row in the explorer sidebar).

- **2026-12-24 (Stage 9 Phases 3–4, PRs #361 & #363):** Superseded by unlocked in-app Markdown card
  editing inside `<spl-tasks-app>` (`<spl-card-editor-pane>` mounting `<md-editor>` + `<code-diff>`,
  `write-card-file` core op + `read-card-file` host op with git `HEAD` `baseContent`, responsive
  `1100px` split ↔ in-place `← Back to Stage N` / `← Back to Backlog`, and `?card=` hash routing),
  retiring the read-only `FilePane` detour while keeping the explorer lock intact for structural
  files.
