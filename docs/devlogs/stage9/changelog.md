# Stage 9: In-App Task Card Editing & PR Amendment Flow Changelog

- **Dates:** 2026-12-22 – 2026-12-30 (last phase merged and released 2026-12-24)
- **Stage Tag:** `stage9-complete`, on the merge of the stage's close

> Agent-drafted from evidence (merged PRs, git history, task cards). Appended per phase at phase
> close. Regenerable at any time; see [devlogs](../README.md). Reflections do NOT belong here — they
> go in `reflections.md`.

> The stage's theme is the
> [Stage 9 brief](../../tasks/stage9/phase1/briefs/in_app_editing_and_git.md): enabling unlocked
> in-app Markdown viewing, editing, and diffing of task cards inside `@stillpointlab/tasks-app`
> across both Context Manager and Local Runner, plus PR-aware git integration (open-PR discovery,
> per-card quick push, upgraded Check-in v2, and forward-commit PR amendments).

---

## Phase 1: Spikes, interactive mockups, Stage 9 brief, and specs (`stage9-phase1-complete`)

Range: 2026-12-22 – 2026-12-23 (`3a71270`..`b55ab15`). Three merges
([#356](https://github.com/stillpointlab/surfaces/pull/356),
[#357](https://github.com/stillpointlab/surfaces/pull/357),
[#358](https://github.com/stillpointlab/surfaces/pull/358); 17 files changed, +8,999/−2).

### Shipped

- Opened Stage 9 with the inline card editing UI spike and interactive mockup
  ([inline-card-editing-ui.md](../../tasks/stage9/phase1/spikes/inline-card-editing-ui.md),
  `inline-card-editing-ui-mockup.html`)
  ([#356](https://github.com/stillpointlab/surfaces/pull/356)).
- Added the Git PR amendment flow spike and mockup
  ([git-pr-amendment-flow.md](../../tasks/stage9/phase1/spikes/git-pr-amendment-flow.md),
  `git-pr-amendment-flow-mockup.html`), the finalized
  [Stage 9 brief](../../tasks/stage9/phase1/briefs/in_app_editing_and_git.md), and two backlog seeds
  (`interactive-merge-view`, updated `git-in-the-local-host-revisited`)
  ([#357](https://github.com/stillpointlab/surfaces/pull/357)).
- Added the pinning, Backlog edit parity, and 2D grid navigation refinement spike + mockup v2
  ([card-pinning-backlog-and-grid-navigation.md](../../tasks/stage9/phase1/spikes/card-pinning-backlog-and-grid-navigation.md),
  `card-pinning-backlog-and-grid-navigation-mockup.html`) and implementation specs for Phases 2–7
  ([#358](https://github.com/stillpointlab/surfaces/pull/358)).

### Decisions

Recorded in the [Stage 9 brief](../../tasks/stage9/phase1/briefs/in_app_editing_and_git.md)
("Decided", 2026-12-22):

- Link tracked cards on first Save in Context Manager (never on entering Edit) and eagerly release
  once merged upstream matches the local copy.
- Reflect open cards in URL state (`?card=<relPath>`) so browser Back closes the editor and reloads
  restore it cleanly.
- Project a structured ~200-character body excerpt preserving Markdown headings as bold segments.
- Keep `surfaces` work uninterrupted across Phases 2–5 (with a Local Runner mid-stage UI feel check
  at Phase 4) before Context Manager integration in Phases 6–7.

---

## Phase 2: Card excerpt projection, expandable selection, pinning & 2D grid nav (`stage9-phase2-complete`)

Range: 2026-12-23 (`b55ab15`..`03d4cab`). One implementation merge
([#359](https://github.com/stillpointlab/surfaces/pull/359): 22 files changed, +2,408/−507) plus
Phase 2 closeout.

### Shipped

- [Card excerpt projection, expandable selection, pinning, and 2D grid keyboard navigation](../../tasks/stage9/phase2/specs/card-excerpt-and-expandable-selection.md)
  ([#359](https://github.com/stillpointlab/surfaces/pull/359)):
  - **Structured excerpt projection** (`types.ts`, `cardProjection.ts`, `projection.ts`): added
    `SharedTaskExcerptSegment` (`{ text: string; bold?: true }`) and
    `excerpt?: SharedTaskExcerptSegment[]` on `CardProjection` and `SharedTaskCard`.
    `parseCardProjection` skips frontmatter, fenced code blocks (` ``` ` / `~~~`), template
    guidance blockquotes, HTML comments, horizontal rules, and the leading H1; preserves ATX
    headings as bold segments; strips inline Markdown markers; caps at ~200 characters on a word
    boundary with `…`; and passes through `projectCardEntry` for boards, stages, backlog, and cached
    projections.
  - **Single-click inline expansion & `<spl-icon>` header actions** (`card-expansion.ts`,
    `task-board.ts`, `tasks-backlog.ts`, `board.scss`, `backlog.scss`, `@stillpointlab/spl-icon-component`):
    single-clicking any tracked or linked card on Stage Matrix or `/backlog` expands it in place
    with full unwrapped title, 2-line bold-heading excerpt, compact status pills and tags, and
    `<spl-icon decorative>` **Edit** (`edit-pencil`, dispatching bubbling `edit-card`) and **Pin**
    (`pin` / `pin-filled`) buttons next to `⋯`. Added `pin` and `pin-filled` mask glyphs to
    `@stillpointlab/spl-icon-component`. Removed synthetic double-click handling, legacy
    `.tracked-preview` modal, and `.backlog-header-hint`.
  - **Persistent pinning & bottom-border vertical drag resize**: persists pinned paths and per-card
    custom heights (`48px`–`420px`) in `localStorage` scoped by `storage-key` across Stage Matrix and
    Backlog; unpinning collapses immediately unless selected; capture-phase `ns-resize` handle stops
    propagation before `enablePointerDrag`, resets on double-click, and emits `card-content-request`
    (`{ path }`) degrading cleanly to the excerpt.
  - **Spreadsheet-style 2D keyboard navigation & `Keyboard shortcuts…` modal** (`task-board.ts`,
    `tasks-backlog.ts`, `tasks-app.ts`, `shell.scss`): Stage Matrix tracks card or empty-cell
    selection (`↑`/`↓` in column across phases landing on empty cells, `Shift+↓`/`Shift+↑` direct
    phase jumps, `←`/`→` across columns in same phase, `Enter` dispatches `edit-card` on cards and
    is a no-op on empty cells, `Escape` clears selection keeping pinned cards open); Backlog
    supports `↑`/`↓`, `Enter`, `Escape`; top-bar `⋯` menu exposes **Keyboard shortcuts…**
    (`<modal-dialog>`) and **Unpin all cards**.

### Decisions

- Used `@stillpointlab/spl-icon-component` (`<spl-icon decorative>`) for the expanded card header
  Edit (`edit-pencil`) and Pin (`pin` / `pin-filled`) actions instead of inline SVGs, adding `pin`
  and `pin-filled` to the shared icon set.
- Retired the legacy `.tracked-preview` modal early in Phase 2 alongside removing tracked-card
  preview clicks so single-click expansion behaves identically on tracked and linked cards.

### Testing & review

- Added unit tests across `cardProjection.test.ts`, `projection.test.ts`, `task-board.test.ts`,
  `tasks-backlog.test.ts`, `tasks-app.test.ts`, and `spl-icon.test.ts`.
- Verified `npm run lint` (`eslint`, `check-tokens`, `check-tasks`), `npm run format` (Prettier
  3.9.6), `npm run typecheck`, `npm run build`, and all 305 test files (including all 34
  `@stillpointlab/tasks-app` test files and `@stillpointlab/spl-icon-component`).

### Deferred

- See [followups.md](followups.md#phase-2): `edit-card` and `card-content-request` events are wired
  for consumption in `<spl-tasks-app>` in Phase 3 (`in-app-markdown-editor-and-diff-pane`).

---

## Phase 3: In-app Markdown editor, diff pane, split layout & `?card=` URL state (`stage9-phase3-complete`)

Range: 2026-12-23 (`72e836a`..`2cdc688`). One implementation merge
([#361](https://github.com/stillpointlab/surfaces/pull/361): 26 files changed, +2,624/−63) plus
Phase 3 closeout.

### Shipped

- [In-app Markdown editor, `[Edit | Changes]` diff pane, responsive split layout, and `?card=` URL state](../../tasks/stage9/phase3/specs/in-app-markdown-editor-and-diff-pane.md)
  ([#361](https://github.com/stillpointlab/surfaces/pull/361)):
  - **Card document host ops** (`elementOps.ts`, `module.ts`, `bounds.test.ts`, `module.test.ts`):
    added `'read-card-file'` (`{ path }` → `{ content: string; baseContent?: string | null }`) and
    `'write-card-file'` (`{ path; content }` → `{ card: SharedTaskCard }`) to `TaskBoardOps` and
    `tasksModule.hostOps` while keeping `'read-file'` intact; added `'write-card-file'` to
    `READS_THE_BOARD_AGAIN` in `tasks-app.ts` so saving immediately re-projects the card, board
    summary, and Check-in count.
  - **Cohesive `<spl-card-editor-pane>` & icon glyphs** (`card-editor-pane.ts`, `shell.scss`,
    `@stillpointlab/tasks-app/package.json`, `@stillpointlab/spl-icon-component`): added
    `@stillpointlab/md-format` and `@stillpointlab/code-format` dependencies to
    `@stillpointlab/tasks-app` (and root `build:deps`); added `expand` and `collapse` mask glyphs to
    `@stillpointlab/spl-icon-component`; built `<spl-card-editor-pane>` mounting `<md-editor>`
    (`Edit` tab) and `<code-diff language="markdown">` (`Changes` tab, disabled when
    `content === baseContent` and clean) with clean header chrome (`← Back to Stage N` /
    `← Back to Backlog` or `✕ Close`, kind badge, title + `● Unsaved` badge, monospace repo path,
    `[Edit | Changes]`, `Save` with `⌘S` / `Ctrl+S`, and optional wide-viewport expand/collapse
    toggle).
  - **Responsive `1100px` split ↔ in-place layout, resizable divider & unsaved guard**
    (`tasks-app.ts`, `shell.scss`, `task-board.ts`, `tasks-backlog.ts`, `board.scss`,
    `backlog.scss`): wired `edit-card` on both Stage Matrix and `/backlog`; side-by-side layout at
    `>= 1100px` (unless expanded) with draggable vertical splitter (`role="separator"`,
    `aria-orientation="vertical"`, pointer-capture drag clamped `28%`–`72%`, double-click reset to
    `54%` / `46%`); automatic in-place full view below `1100px` (or expanded) hiding the board and
    Stage/Phase header strip and restoring Stage, Phase filter, Tag filter, and selected card on
    return; `<modal-dialog>` unsaved-changes guard (**Keep editing** / **Discard changes** /
    **Save & continue**) across close, card switches, nav links, and browser Back; lazy
    `card-content-request` via `read-card-file` with per-path caching and Save refresh; added
    `openCardPath` (`.is-open-doc` stripe) and `selectCard()` on board and backlog elements.
  - **URL query state & dev workshop** (`pages.ts`, `links.ts`, `dev/host.ts`, `dev/shell.ts`):
    parsed optional `?card=<relPath>` on `/stage/:stage`, `/backlog`, and `?path=` into
    `extras.openCardPath` (preserving `?card=` across legacy permanent redirects), synced open/close
    to `?card=<relPath>` (preserving `?phase=`) via `navigate` for browser Back and reload
    restoration, and wired `read-card-file` / `write-card-file` in the tasks dev workshop for live
    local editing.

### Decisions

- Added `expand` and `collapse` mask glyphs to `@stillpointlab/spl-icon-component` rather than
  inlining SVGs or Unicode symbols for the wide-viewport full-width editor toggle.
- Kept `<md-editor>` mounted across header re-renders and `Edit` ↔ `Changes` tab switches so
  ProseMirror cursor state, undo history, and WYSIWYG/Raw mode survive intact.
- Triggered fallback `readViewAgain()` after `write-card-file` succeeds when a host does not call
  `shell.learn()` for host ops, avoiding duplicate `project` calls when a host does call `learn()`.

### Testing & review

- Added `card-editor-pane.test.ts` and expanded `tasks-app.test.ts`, `pages.test.ts`,
  `module.test.ts`, `bounds.test.ts`, and `spl-icon.test.ts`.
- Verified `npm run lint` (`eslint`, `check-tokens`, `check-tasks`), `npm run format` (Prettier
  3.9.6), `npm run typecheck`, `npm run build`, `@stillpointlab/tasks-app` (35 files, 889 tests),
  and `@stillpointlab/spl-icon-component` (16 tests).

### Deferred

- See [followups.md](followups.md#phase-3): Local Runner (`packages/hosts/local`) and Context
  Manager server implementations of `read-card-file` / `write-card-file` are deferred to Phases 4
  and 6 respectively, and per-card push / conflict resolution UI to Phase 5.

---

## Phase 4: Local Runner unlocked card editing, git HEAD base diff & feel-check gate (`stage9-phase4-complete`)

Range: 2026-12-23 (`175247b`..`8e7c809`). One implementation merge
([#363](https://github.com/stillpointlab/surfaces/pull/363): 21 files changed, +784/−56) plus
Phase 4 closeout.

### Shipped

- [Local Runner unlocked card editing adoption and mid-stage UI feel check](../../tasks/stage9/phase4/specs/local-runner-unlocked-card-editing.md)
  ([#363](https://github.com/stillpointlab/surfaces/pull/363)):
  - **Card-scoped `write-card-file` core op** (`cardOps.ts`, `core.ts`, `bounds.ts`, `module.ts`,
    `dev/host.ts`, `dev/shell.ts`): added `taskCardPathProblem`, `validateTaskCardPath`, and
    `writeTaskCardFile`, promoting `write-card-file` from `hostOps` to `coreOps` so writes run
    through Local Runner's journal port (undoable `"Tasks: write-card-file"` steps, revision
    tracking, and `shell.learn()` re-projection) and return `{ card: SharedTaskCard }`. Strictly
    validates card scope (inside `docsRoot`, `.md`/`.markdown`, inside a declared kind folder of a
    board or `unassigned/` pool, never `tasks.yaml`, `order.yaml`, or template files), rejecting
    out-of-scope paths with `TASKS_INVALID_CARD_PATH` and missing cards inside valid kind folders
    with `TASKS_CARD_NOT_FOUND`.
  - **Local Runner `read-card-file` with git `HEAD` `baseContent`** (`server/apps/host-ops.ts`,
    `server/apps/app-host.ts`, `server/apps/registry.ts`): added `gitBase` on `HostOpContext`
    (backed by `port.git.base(path)`) and wired `readCardFile(validateTaskCardPath)` on `tasks` so
    Local Runner answers `{ content, baseContent }` natively — resolving git `HEAD` content
    (including across staged renames) or `null` for untracked / non-git files — without requiring
    **Show files** unlock.
  - **Local host `AppPane`, `?card=` routing & non-clobbering file sync** (`client/apps/app-pane.ts`,
    `shell/card-editor-pane.ts`, `shell/tasks-app.ts`): removed the legacy `open-card` listener in
    `AppPane` that detoured to `FilePane`'s read-only preview while keeping the explorer lock
    (`FilePane` read-only preview and `409 HOST_SCOPE_LOCKED` on raw `PUT /api/files`) intact;
    verified `?card=<relPath>` + `?phase=<N>` round-tripping and browser Back on `/stage/<N>` and
    `/backlog`; added `updateBaseContent` and `syncCleanOpenCard` so external disk edits, Undo/Redo,
    and git commits refresh clean open cards smoothly (updating `baseContent` without resetting
    editor cursor state when only `HEAD` moved) while never clobbering unsaved editor edits.
  - **Mid-stage UI feel-check review card**
    ([stage-9-phase-4-feel-check.md](../../tasks/stage9/phase4/reviews/stage-9-phase-4-feel-check.md)):
    added the Phase 4 review card covering Phase 2–4 UI & editing flows across Light and Dark
    schemes.

### Decisions

- Promoted `write-card-file` from `tasksModule.hostOps` to `tasksModule.coreOps` so Local Runner's
  generic `runOp` handles journal undo steps, revision tracking, and post-write `SharedTaskCard`
  re-projection automatically (and simplified the tasks dev workshop by removing its custom
  `write-card-file` hostOp overrides).
- Validated both `read-card-file` and `write-card-file` through the shared `validateTaskCardPath`
  helper from `@stillpointlab/tasks-app`, keeping `host-ops.ts` app-agnostic while rejecting
  structural files, templates, and non-kind folders with `TASKS_INVALID_CARD_PATH`.

### Testing & review

- Added unit and integration tests across `cardOps.test.ts`, `bounds.test.ts`, `module.test.ts`,
  `tasks-app.test.ts`, `address.test.ts`, `client/apps/apps.test.ts`, and `server/apps/tasks.test.ts`.
- Verified `npm run lint` (`eslint`, `check-tokens`, `check-tasks`), `npm run format`,
  `npm run typecheck`, `npm run build`, `@stillpointlab/tasks-app` (35 files, 898 tests), and
  `@stillpointlab/local-host` (50 files).

### Deferred

- See [followups.md](followups.md#phase-4): PR-aware `<checkin-review>` v2, per-card quick push,
  and diverged conflict UI proceed in Phase 5, followed by Context Manager backend/client adoption
  in Phases 6–7.

---

## Phase 5: PR-aware `<checkin-review>` v2, per-card quick push & conflict UI (`stage9-phase5-complete`)

Range: 2026-12-23 – 2026-12-24 (`76a97c0`..`dff29a8`). One implementation merge
([#365](https://github.com/stillpointlab/surfaces/pull/365): 30 files changed, +4,025/−138) plus
Phase 5 closeout — completing all `surfaces` phases of Stage 9 ahead of Context Manager integration
in Phases 6–7.

### Shipped

- [PR-aware `<checkin-review>` v2, per-card quick push, and editor conflict resolution UI](../../tasks/stage9/phase5/specs/pr-aware-checkin-and-card-push-ui.md)
  ([#365](https://github.com/stillpointlab/surfaces/pull/365), folding in
  [check-in-diff](../../tasks/stage9/phase7/seeds/check-in-diff.md)):
  - **PR & divergence contract extensions** (`common/src/app.ts`, `tasks/src/types.ts`,
    `projection.ts`, `elementOps.ts`, `module.ts`): added optional `SharedTaskOpenPr`,
    `SharedTaskPrDivergence`, `openPrs` on `SharedTaskCard` and board/stage/backlog state, and
    `prDiverged` on `SharedTaskCard` (projected via `TasksHostFacts` / `TasksCardFacts` while
    remaining 100% backwards compatible for non-PR hosts such as Local Runner and Inventory); added
    `CheckinTargetPr` (`targetPr`) on `AppShellOps['checkin']['op']`, optional `syncNotice` on
    `AppShellOps['refresh']['reply']`, optional `prPush` on `AppShellInput['checkin']`, host op
    `'resolve-pr-conflict'` on `TaskBoardOps` / `tasksModule.hostOps`, and `PR_HEAD_MOVED` /
    `CONFLICTS` refusal classes.
  - **Upgraded `<checkin-review>` v2** (`packages/components/checkin-review/src/checkin-review.ts`,
    `request.ts`, `diff.ts`, `review.scss`, `modal-dialog/src/modal.scss`): PR-grouped collapsible
    bordered file sections (`Open PR #N · <branch>` with `agent PR` / `CM PR` pill +
    `Not on an open PR yet`), per-group quick actions (`Select only #N`, `Select only these`),
    scrollable `.modal-body` with `flex-shrink: 0` on children so groups never compress vertically,
    expandable inline per-row **`Diff ▾`** (`buildInlineDiffLines` LCS hunks backed by inline diff
    bytes or lazy `loadDiff(path)`), dynamic PR destination picker (defaulting single-PR +
    unattached to pushing onto `#N`, unattached-only to opening a new PR with existing-PR dropdown,
    and blocking split multi-PR selections with an amber **Split PR block** callout + one-click
    filter chips), red diverged row highlights with inline **`Resolve…`** (`resolve-card` event) +
    error callout (**`Uncheck diverged`**, **`Resolve in editor…`**), and inline runtime refusal
    display (`PR_HEAD_MOVED`, `CONFLICTS`) preserving checkboxes and commit text.
  - **Per-card quick push, conflict strip & quiet auto-adopt sync notice**
    (`tasks/src/shell/card-editor-pane.ts`, `card-push-dialog.ts`, `tasks-app.ts`, `checkin.ts`,
    `shell.scss`, `dev/`): added editor header **`↑ Push to PR #N`** / **`↑ Push to new PR`**
    action (when host advertises PR push) that saves unsaved edits first and opens a compact
    Single-Card Push dialog scoped strictly to that card with the unified 2-option PR picker, inline
    `Diff ▾`, and commit/PR title field; added side-by-side `<code-diff language="markdown">`
    conflict strip above `<md-editor>` (`left = PR #N latest`, `right = your local draft`) with
    **`Take PR`**, **`Take mine`**, and **`Cancel`** (with Check-in's `Resolve…` jumping straight
    there); added quiet non-blocking inline auto-adopt sync notice banner in `<spl-tasks-app>`
    (`extras.syncNotice`, `refresh` reply `syncNotice`, `showSyncNotice()`); added PR-aware dev
    workshop fixtures in `packages/apps/tasks/dev/` and `packages/components/checkin-review/dev/`
    covering CM PRs, agent PRs, split PRs, diverged conflicts, and `PR_HEAD_MOVED` push races across
    Light and Dark schemes.

### Decisions

- Used an LCS-based line diff helper (`buildInlineDiffLines` exported from
  `@stillpointlab/checkin-review-component`) shared between `<checkin-review>` v2 inline row diffs
  and `<spl-tasks-app>`'s compact Single-Card Push dialog so insertions/deletions mid-file render
  minimal hunks with collapsed context.
- Kept the Single-Card Push dialog in a dedicated `CardPushDialogController` (`card-push-dialog.ts`)
  over `<modal-dialog>` while keeping `<checkin-review>` focused on multi-file batch check-in and
  100% backwards compatible for Local Runner and Inventory.

### Testing & review

- Added unit tests across `request.test.ts`, `checkin-review.test.ts`, `module.test.ts`,
  `checkin.test.ts`, `card-editor-pane.test.ts`, and `tasks-app.test.ts`.
- Verified `npm run lint` (`eslint`, `check-tokens`, `check-tasks`), `npm run format`,
  `npm run typecheck`, `npm run build`, `@stillpointlab/checkin-review-component` (42/42),
  `@stillpointlab/tasks-app` (35 files), and `@stillpointlab/local-host` suites.

### Deferred

- See [followups.md](followups.md#phase-5): Context Manager server implementation (Phase 6) and
  `packages/surfaces` pin bump, client adoption, validation walk, and superseded seed retirement
  (Phase 7) proceed next in `stillpointlab/context-manager`.

---

## Phase 6: Context Manager generic unlocked file read, eager post-merge release & PR amendment backend (`stage9-phase6-complete`)

Range: 2026-12-24 in `stillpointlab/context-manager` (`c297d7b2`..`937a42f8`). One implementation
merge ([stillpointlab/context-manager#1455](https://github.com/stillpointlab/context-manager/pull/1455):
36 source/test files changed, +4,050/−95) plus Phase 6 closeout.

### Shipped

- [Context Manager unlocked card read/write, eager post-merge release, and PR branch amendment backend](../../tasks/stage9/phase6/specs/cm-card-editing-and-pr-amendment-backend.md)
  ([context-manager#1455](https://github.com/stillpointlab/context-manager/pull/1455)):
  - **Generic unlocked file read, open-PR lazy-link adoption & PR conflict resolution**
    (`src/services/apps/appHost.ts`, `src/routers/api/v1/project.routes.ts`,
    `src/routers/api/v1/project.schemas.ts`):
    - Added generic `AppHostService.readFile` (`GET .../views/:instancePublicId/file`): validates
      scope via `AppLifecycle.validateAndScope` + optional `entry.validateFile`, never links or
      creates a digital good on read, serves open PR branch blobs for clean tracked files, and
      attaches `prDiverged` (including `remoteContent`) when a linked file has a deliberate local
      draft.
    - Added generic `AppHostService.resolvePrConflict`
      (`POST .../views/:instancePublicId/resolve-pr-conflict`): `take-pr` adopts the PR branch blob
      (`bySystem: true`), clears local draft/divergence, and updates `gitPrSync`/`gitCheckin` +
      cache; `take-mine` pushes a normal forward commit via `RepoCommitService.commitFilesToBranch`
      (`force: false`, re-checking `expectedHeadSha` → `409 PR_HEAD_MOVED`); invokes optional
      `entry.projectFile` hook (Tasks returns `{ card }`).
    - Added `adoptOpenPrIntoLinkedGood` inside `AppHostService.runOp` so lazily linking a tracked
      (or dormant) file on its first edit while an open PR already touches it adopts the PR branch
      blob and stamps `gitPrSync` (preserving the PR's edits and preventing spurious
      `TASKS_PR_DIVERGED` refusals on check-in).
    - Kept raw file-tree / non-app writes locked via `appScopeLock`, and left `write-card-file`
      owned by `@stillpointlab/tasks-app` through generic `POST .../views/:instancePublicId/ops`
      for the Phase 7 pin bump.
  - **Generic eager post-merge release** (`src/services/git/repoPush.service.ts`,
    `src/services/git/repoViewLifecycle.service.ts`, `src/shared/utils/repoStatus.utils.ts`,
    `src/services/git/gitMetadata.ts`): added `GitPrSyncInfo` (`gitPrSync`) alongside `gitCheckin`
    for synced agent/amended PRs; `RepoPushService.refreshPushStates` releases merged `gitCheckin`
    and `gitPrSync` goods with no deliberate drafts, and `RepoViewLifecycleService.reconcileUpstream`
    eagerly releases clean app-scoped goods across all hosted apps after an upstream merge is
    adopted or a recorded PR is `MERGED` (without releasing untouched explicitly linked files).
  - **GitHub forward-commit primitives & generic open-PR discovery**
    (`src/services/github/githubClient.ts`, `src/services/git/repoCommit.service.ts`,
    `src/services/apps/openPrs.ts`, `src/models/cache/keys.ts`, `src/errors/mcp.errors.ts`):
    projected `headRef`, `updatedAt`, and `sameRepo` on `GitHubClient.getPullRequest`; added
    bounded `listOpenPullRequests` and `updateBranchRef` (`force: false`, mapping 422/409 races to
    `409 PR_HEAD_MOVED`); added `RepoCommitService.commitFilesToBranch` asserting
    `head.commitSha === expectedHeadSha` and rooting the tree on `head.treeSha` so unrelated
    non-task code files on mixed agent PRs remain untouched; moved open-PR discovery, auto-adopt,
    divergence calculation, and quiet `syncNotice` formatting into generic
    `src/services/apps/openPrs.ts` (`CacheKeys.github.appOpenPrs`).
  - **Target-PR check-in, split-PR safety & multi-commit PR ledger recording**
    (`src/services/tasks/checkin.service.ts`, `src/services/tasks/opSchema.ts`,
    `src/jobs/payloadSchemas.ts`, `src/services/apps/checkin.ts`,
    `src/services/apps/checkinRecord.ts`, `src/services/tasks/board.service.ts`,
    `src/services/tasks/refresh.service.ts`, `src/routers/api/v1/job.presenter.ts`): extended
    `TasksCheckinRequest` with optional `targetPr` (`existing`/`new`) and single-card `paths`
    subsets, enforced server-side split-PR safety (`409 TASKS_SPLIT_PR_SELECTION`), wired
    `openPrs`/`prDiverged` board projection overlays + `hostEntry.projectFile`, allowlisted
    `released`/`syncedPrs`/`syncNotice` in `job.presenter.ts`, and updated `describeCheckinCommit`
    (`amended: true`) so follow-up commits on open PR branches record cleanly against
    `prHead.commitSha` instead of refusing with `not_on_base`.

### Decisions

- Kept Context Manager strictly generic as a `surfaces` host: removed all Tasks-specific branching
  from `RepoPushService`, moved post-reconcile eager release into generic
  `RepoViewLifecycleService.reconcileUpstream`, and hosted unlocked file read, open-PR discovery,
  and PR conflict resolution in generic `AppHostService` / `/views/:instancePublicId/...` routes
  (dropping Tasks-specific card file/conflict endpoints and letting `@stillpointlab/tasks-app` own
  `write-card-file` via `POST .../views/:instancePublicId/ops` in Phase 7).
- Restricted eager post-merge release to goods whose upstream actually moved (`adoptedThisGood`) or
  whose recorded PR (`gitCheckin`/`gitPrSync`) is `MERGED`, preserving untouched files explicitly
  linked via `link_repo_file`.

### Testing & review

- Verified full `context-manager` CI locally and on GitHub (`CI/build` green): **451/451 unit test
  files (6,900/6,900 tests)**, **53/53 integration test files (317/317 tests)**, `lint`,
  `format:code`, `check-doc-links`, `typecheck`, `prisma:drift`, and `build`.
- Executed live Tasks E2E walks against a freshly reset local dev DB (`context_manager_gemini`) and
  `stillpointlab/scratch`: 10/10 Playwright regression walks (`01-setup` through `06-release-1F`,
  `00-refresh`, `30-app-files-lock`) plus full Stage 9 Phase 6 live E2E walk (unlocked read without
  linking, mixed agent PR open-PR discovery + code-file preservation, split-PR `409`, single-card
  forward-commit amendment + ledger recording, `take-mine` + `409 PR_HEAD_MOVED`, `take-pr`, and
  eager post-merge release).

### Deferred

- See [followups.md](followups.md#phase-6): `packages/surfaces` submodule pin bump to
  `stage9-phase5-complete` (`8a1eeee`), client wiring (`tasksApp.ts`, `boardOps.ts`, `tasks.scss`,
  `?card=` routing), optional `entry.validateFile` wiring to `validateTaskCardPath`, Stage 9
  validation walk, and superseded seed retirement proceed in Phase 7.

---

## Phase 7: Context Manager Stage 9 adoption, end-to-end validation & seed audit (`stage9-phase7-complete`)

Range: 2026-12-24 in `stillpointlab/context-manager` and `stillpointlab/surfaces`
(`bef0bb1`..`65987b6`). Implementation merge
([stillpointlab/context-manager#1468](https://github.com/stillpointlab/context-manager/pull/1468):
23 files changed, +1,365/−262) and
[#368](https://github.com/stillpointlab/surfaces/pull/368) (16 files changed, +256/−89): Stage 9
validation walk, `.tasks-header-section[hidden]` polish, and superseded seed audit in
`surfaces`.

### Shipped

- [Context Manager Stage 9 adoption, end-to-end wiring, validation walk, and seed audit](../../tasks/stage9/phase7/specs/cm-stage9-adoption-and-validation.md)
  ([context-manager#1468](https://github.com/stillpointlab/context-manager/pull/1468)):
  - **Submodule pin & shared types** (`packages/surfaces`, `src/shared/interfaces/tasks.types.ts`):
    bumped `packages/surfaces` to `bef0bb1` (Stage 9 Phases 2–5), rebuilt workspaces, and replaced
    temporary Phase 6 `SharedTaskOpenPr` / `SharedTaskPrDivergence` duplicates with re-exports from
    `@stillpointlab/tasks-app/types`.
  - **Generic file scope validation** (`src/services/tasks/board.service.ts`): wired
    `TaskBoardService.hostEntry.validateFile` to `@stillpointlab/tasks-app`'s `validateTaskCardPath`
    so generic `readFile` / `resolvePrConflict` reject `order.yaml`, `tasks.yaml`, templates, and
    non-kind paths with `400 TASKS_INVALID_CARD_PATH`.
  - **Tasks client wiring & URL sync** (`src/client/apps/tasks/tasksApp.ts`, `boardOps.ts`,
    `refreshJob.ts`, `tasks.scss`, `src/client/apps/checkin.ts`): routed `read-card-file` →
    `GET .../views/:instancePublicId/file` (caching & hydrating `prDiverged.remoteContent` for
    `<spl-card-editor-pane>`'s side-by-side `<code-diff>` conflict strip without linking on read),
    `write-card-file` → `POST .../views/:instancePublicId/ops`, and `resolve-pr-conflict` →
    `POST .../views/:instancePublicId/resolve-pr-conflict` (forwarding `expectedHeadSha` on
    `take-mine`); advertised `prPush: true` and passed `targetPr` + `paths` subsets to
    `POST .../views/:instancePublicId/checkin`; surfaced quiet `syncNotice` from Refresh jobs;
    added same-view `?card=<relPath>` URL sync and browser Back (`popstate`) without full page
    reloads or clobbering in-place moves/refreshes; retired `open-card` → `/digital-goods/...` and
    `cardEditorHref`; offset sticky split editor beneath CM's fixed header (`$header-height`) and
    fixed `.tasks-header-section[hidden]` in both `tasks.scss` and `surfaces` `shell.scss`.
  - **End-to-end validation & post-Stage 9 seed audit**
    ([stage-9-validation.test.md](../../tasks/stage9/phase7/tests/stage-9-validation.test.md),
    `e2e/walks/31-stage9-editing-and-pr-amendment.walk.ts`): updated existing Playwright Tasks walks
    for single-click expansion and unlocked in-app editing, walked all 8 validation sections across
    Light & Dark themes and desktop/narrow viewports in both Context Manager and Local Runner, and
    retired superseded backlog seeds
    ([local-host-card-edit-and-back-nav](../../tasks/stage9/phase7/seeds/local-host-card-edit-and-back-nav.md)
    and [check-in-diff](../../tasks/stage9/phase7/seeds/check-in-diff.md)).

### Testing & review

- Context Manager CI gates green: `format:code`, `lint`, `check-doc-links`, `typecheck`, `build`,
  **451/451 unit test files (6,909/6,909 tests)**, and **53/53 integration test files (317/317
  tests)**.
- Live Playwright walks passed in Context Manager (`01-setup`, `00-refresh`, `02-enable-1A`,
  `03-moves-1B-1C-1D`, `04-create-1E`, `05-checkin-1F`, `06-release-1F`, `30-app-files-lock`, and
  `31-stage9-editing-and-pr-amendment`) and Local Runner across Light/Dark themes and `1280px` /
  `960px` viewports.
- `surfaces` `npm run check` (including `node tooling/check-tasks.ts`) passed cleanly.
- **Released** 2026-12-24: Context Manager `22702448` (the merge of
  [context-manager#1468](https://github.com/stillpointlab/context-manager/pull/1468), with
  `packages/surfaces` at `bef0bb1`) went to production
  ([run 51674645151](https://github.com/stillpointlab/context-manager/actions/runs/51674645151)).
- **Full `surfaces` CI on `main` at `3bc7400` (`workflow_dispatch`, 2026-12-30):**
  [run 52885325166](https://github.com/stillpointlab/surfaces/actions/runs/52885325166) passed
  (`check` 3m51s, `browser-projects` 10s, `browser` 1m18s across every package's browser tests).
- **Not done:** the release review and the local host release walk that the
  [devlogs README](../README.md#milestones) asks for before a stage closes. Jamie chose to skip both
  (2026-12-30); the stage was already live.

### Deferred

- See [followups.md](followups.md#phase-7): the pin does not carry
  [#368](https://github.com/stillpointlab/surfaces/pull/368).

---

## After Phase 7

Four pull requests merged on 2026-12-30, before the stage's close, and are not part of the stage:
the songs app's own Stage 1 ([#369](https://github.com/stillpointlab/surfaces/pull/369),
[#371](https://github.com/stillpointlab/surfaces/pull/371)), kept on its board under
`packages/apps/songs/docs/tasks/`, and cards moved into the pool from Context Manager
([#370](https://github.com/stillpointlab/surfaces/pull/370),
[#372](https://github.com/stillpointlab/surfaces/pull/372)). They sit between
`stage9-phase7-complete` and `stage9-complete` in the history.
