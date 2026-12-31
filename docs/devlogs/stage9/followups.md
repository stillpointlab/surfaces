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

- ~~2026-12-23 (in-app Markdown editor & diff pane): Local Runner host implementation and `?card=`
  hash routing for `read-card-file` and `write-card-file` _(Resolved in Phase 4,
  [#363](https://github.com/stillpointlab/surfaces/pull/363).)_ Context Manager backend
  _(Resolved in Phase 6,
  [context-manager#1455](https://github.com/stillpointlab/context-manager/pull/1455).)_ Context
  Manager client adoption~~ _(Resolved in Phase 7,
  [context-manager#1468](https://github.com/stillpointlab/context-manager/pull/1468).)_
- ~~2026-12-23 (in-app Markdown editor & diff pane): per-card `↑ Push to PR #N` quick push and
  diverged conflict resolution strip inside `<spl-card-editor-pane>` are deferred to Phase 5
  ([pr-aware-checkin-and-card-push-ui](../../tasks/stage9/phase5/specs/pr-aware-checkin-and-card-push-ui.md)).~~
  _(Resolved in Phase 5, [#365](https://github.com/stillpointlab/surfaces/pull/365).)_

## Phase 4

- ~~2026-12-23 (Local Runner unlocked card editing): Local Runner multi-repo / branch-switching git
  work remains deferred to
  [git-in-the-local-host-revisited](../../tasks/unassigned/seeds/git-in-the-local-host-revisited.md);~~
  _(On that seed, in the backlog.)_
  ~~Context Manager `read-card-file` / `write-card-file` (`bySystem` link-on-first-Save + eager
  post-merge release) and PR amendment backend~~ _(Resolved in Phase 6,
  [context-manager#1455](https://github.com/stillpointlab/context-manager/pull/1455).)_ ~~Client
  adoption proceeds in Phase 7.~~ _(Resolved in Phase 7,
  [context-manager#1468](https://github.com/stillpointlab/context-manager/pull/1468).)_

## Phase 5

- ~~2026-12-24 (PR-aware `<checkin-review>` v2, per-card quick push & conflict UI): Context Manager
  server-side `read-card-file` / `write-card-file` (`bySystem`), `updateBranchRef` (`force: false`),
  open-PR discovery, auto-adopt, and `resolve-pr-conflict` _(Resolved in Phase 6,
  [context-manager#1455](https://github.com/stillpointlab/context-manager/pull/1455).)_ `surfaces`
  pin bump, client adoption, validation walk, and retirement of superseded seeds
  (`local-host-card-edit-and-back-nav`, `check-in-diff`)~~ _(Resolved in Phase 7,
  [context-manager#1468](https://github.com/stillpointlab/context-manager/pull/1468).)_

## Phase 6

- ~~2026-12-24 (Context Manager generic backend): Phase 7 wires `tasksApp.ts` / `boardOps.ts` to the
  generic `/views/:instancePublicId/file`, `/views/:instancePublicId/ops` (`write-card-file`),
  `/views/:instancePublicId/checkin` (`targetPr`, `paths`), and
  `/views/:instancePublicId/resolve-pr-conflict` routes after bumping `packages/surfaces` to
  `stage9-phase5-complete` (`8a1eeee`), wires `validateTaskCardPath` onto `TaskBoardService`'s
  `hostEntry.validateFile` hook so `readFile`/`resolvePrConflict` reject `order.yaml` & template
  files with `TASKS_INVALID_CARD_PATH`, walks `stage-9-validation.test.md`, and retires superseded
  seeds (`local-host-card-edit-and-back-nav`, `check-in-diff`).~~ _(Resolved in Phase 7,
  [context-manager#1468](https://github.com/stillpointlab/context-manager/pull/1468).)_

## Phase 7

- ~~2026-12-30 (stage close): Context Manager's pin is `bef0bb1`, one merge short of
  [#368](https://github.com/stillpointlab/surfaces/pull/368)'s `.tasks-header-section[hidden]` rule in
  `shell.scss`. Production has the same fix in its own `tasks.scss`; the next pin bump brings the
  shared one.~~ _(Carried to [the tasks app's stage 1 log](../../../packages/apps/tasks/docs/tasks/stage1/phase5/followups/stage1-followups.md).)_
