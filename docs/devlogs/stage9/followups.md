# Stage 9 Follow-ups

Write-ahead log of knowingly deferred work — short bullets appended at the moment of deferral, by
humans and agents alike. No triage, estimates, or owners at capture time. Reviewed at the next
stage's setup. See [devlogs](../README.md#follow-up-wal).

Opened 2026-12-23 at Stage 9, Phase 2 close.

## Phase 2

- 2026-12-23 (card excerpt, expandable selection, pinning & 2D grid nav): `edit-card` (`{ path }`)
  and `card-content-request` (`{ path }`) are dispatched by `<spl-task-board>` and
  `<spl-tasks-backlog>` (with `setCardContent(path, content)` ready on both elements), intentionally
  awaiting `<spl-tasks-app>` wiring to `<md-editor>`, `<code-diff>`, and `read-card-file` in Phase 3
  ([in-app-markdown-editor-and-diff-pane](../../tasks/stage9/phase3/specs/in-app-markdown-editor-and-diff-pane.md)).
