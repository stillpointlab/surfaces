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

- 2026-12-23 (in-app Markdown editor & diff pane): ~~Local Runner host implementation and `?card=`
  hash routing for `read-card-file` and `write-card-file`~~ _(Resolved in Phase 4,
  [#363](https://github.com/stillpointlab/surfaces/pull/363).)_ Context Manager backend/client
  adoption remains for Phases 6–7.
- ~~2026-12-23 (in-app Markdown editor & diff pane): per-card `↑ Push to PR #N` quick push and
  diverged conflict resolution strip inside `<spl-card-editor-pane>` are deferred to Phase 5
  ([pr-aware-checkin-and-card-push-ui](../../tasks/stage9/phase5/specs/pr-aware-checkin-and-card-push-ui.md)).~~
  _(Resolved in Phase 5, [#365](https://github.com/stillpointlab/surfaces/pull/365).)_

## Phase 4

- 2026-12-23 (Local Runner unlocked card editing): Local Runner multi-repo / branch-switching git
  work remains deferred to
  [git-in-the-local-host-revisited](../../tasks/unassigned/seeds/git-in-the-local-host-revisited.md);
  Context Manager `read-card-file` / `write-card-file` (`bySystem` link-on-first-Save + eager
  post-merge release) and PR amendment backend proceed in Phases 6–7.

## Phase 5

- 2026-12-24 (PR-aware `<checkin-review>` v2, per-card quick push & conflict UI): Context Manager
  server-side `read-card-file` / `write-card-file` (`bySystem`), `updateBranchRef` (`force: false`),
  open-PR discovery, auto-adopt, and `resolve-pr-conflict` proceed in Phase 6
  ([cm-card-editing-and-pr-amendment-backend](../../tasks/stage9/phase6/specs/cm-card-editing-and-pr-amendment-backend.md));
  `surfaces` pin bump, client adoption, validation walk, and retirement of superseded seeds
  (`local-host-card-edit-and-back-nav`, `check-in-diff`) proceed in Phase 7
  ([cm-stage9-adoption-and-validation](../../tasks/stage9/phase7/specs/cm-stage9-adoption-and-validation.md)).
