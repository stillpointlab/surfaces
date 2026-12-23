# Stage 9 Follow-ups

Write-ahead log of knowingly deferred work — short bullets appended at the moment of deferral, by
humans and agents alike. No triage, estimates, or owners at capture time. Reviewed at the next
stage's setup. See [devlogs](../README.md#follow-up-wal).

Opened 2026-12-23 at Stage 9, Phase 2 close.

## Phase 2

- ~~2026-12-23 (card excerpt, expandable selection, pinning & 2D grid nav): `edit-card` (`{ path }`)
  and `card-content-request` (`{ path }`) are dispatched by `<spl-task-board>` and
  `<spl-tasks-backlog>` (with `setCardContent(path, content)` ready on both elements), intentionally
  awaiting `<spl-tasks-app>` wiring to `<md-editor>`, `<code-diff>`, and `read-card-file` in Phase 3
  ([in-app-markdown-editor-and-diff-pane](../../tasks/stage9/phase3/specs/in-app-markdown-editor-and-diff-pane.md)).~~
  _(Resolved in Phase 3, [#361](https://github.com/stillpointlab/surfaces/pull/361).)_

## Phase 3

- 2026-12-23 (in-app Markdown editor & diff pane): `read-card-file` and `write-card-file` are wired
  in `<spl-tasks-app>` and the tasks dev workshop, intentionally awaiting Local Runner host
  implementation and `?card=` hash routing in Phase 4
  ([local-runner-unlocked-card-editing](../../tasks/stage9/phase4/specs/local-runner-unlocked-card-editing.md))
  and Context Manager backend/client adoption in Phases 6–7.
- 2026-12-23 (in-app Markdown editor & diff pane): per-card `↑ Push to PR #N` quick push and
  diverged conflict resolution strip inside `<spl-card-editor-pane>` are deferred to Phase 5
  ([pr-aware-checkin-and-card-push-ui](../../tasks/stage9/phase5/specs/pr-aware-checkin-and-card-push-ui.md)).
