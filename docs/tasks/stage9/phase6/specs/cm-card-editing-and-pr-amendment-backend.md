---
column: done
created: 2026-12-22T19:26:00-07:00
completed: 2026-12-24
pr: https://github.com/stillpointlab/context-manager/pull/1455
tags: [apps, host-contract, code, major-feature]
---

# Spec: Context Manager unlocked card read/write, eager post-merge release, and PR branch amendment backend

_From the [Stage 9 brief](../../phase1/briefs/in_app_editing_and_git.md), phase 6. Implementation
lives in `stillpointlab/context-manager`. Prepares every server, GitHub, and ledger primitive needed
for Phase 7 client adoption. One or two PRs in `context-manager`._

## High-level goal

Implement the Context Manager backend for Stage 9: unlocked card `read-card-file` /
`write-card-file` ops (linking tracked cards on **first Save** and eagerly releasing/unlinking them
as soon as merged bytes match upstream), GitHub forward-commit branch amendment (`updateBranchRef`
with `force: false`), open-PR discovery (both CM-opened and agent-opened PRs), clean auto-adopt vs
divergence detection, and multi-commit PR ledger recording.

## Related context

- Brief: [Stage 9 — In-app task card editing and PR amendment flow](../../phase1/briefs/in_app_editing_and_git.md)
- Git spike: [git-pr-amendment-flow](../../phase1/spikes/git-pr-amendment-flow.md)
- Main files in `stillpointlab/context-manager`:
  - `src/services/github/githubClient.ts` (`updateBranchRef`, `headRef` on `getPullRequest`, open PR
    list helper)
  - `src/services/git/repoCommit.service.ts` (`commitFilesToBranch`)
  - `src/services/git/repoPush.service.ts` (eager post-merge release for all PR types + open-PR head
    sync)
  - `src/services/git/appScopeLock.ts` (`bySystem: true` card writes)
  - `src/services/tasks/board.service.ts` (`read-card-file`, `write-card-file`, open-PR & divergence
    overlay)
  - `src/services/tasks/checkin.service.ts` (`targetPr` amendment, single-card push, `Take PR` /
    `Take mine`)
  - `src/services/tasks/refresh.service.ts` (open-PR discovery + clean auto-adopt)
  - `src/services/apps/checkin.ts` + `checkinRecord.ts` (multi-commit PR branch ledger recording)

## Technical requirement

### 1. Unlocked card read/write & minimal linking lifecycle (`board.service.ts`, `repoPush.service.ts`)

- **`read-card-file` host op:**
  - Validate that `path` is a card `.md` file within the Tasks instance's scope (reject `tasks.yaml`,
    `order.yaml`, templates, and paths outside kind folders).
  - Return `{ content, baseContent }`: `content` from user draft → latest version → open PR branch
    blob (when clean and tracked on an open PR) → synced upstream blob; `baseContent` from the open
    PR base or synced upstream blob.
  - **Does NOT link/create a digital good** on read.
- **`write-card-file` host op (link on first Save):**
  - Validate card scope identically.
  - If the card is currently `tracked` (unlinked or dormant), lazily link/wake the digital good on
    **this first Save** (`bySystem: true` bypassing `appScopeLock`), save the user's draft via
    `DraftService.saveDraft`, re-project the card, and return `{ card }`.
  - Keep raw file-tree / non-Tasks writes inside the app folder locked as before.
- **Eager post-merge release / unlink:**
  - Extend `RepoPushService.refreshPushStates` and `shouldRelease` so **any** linked task card whose
    PR (CM-opened, amended, or agent-opened) has merged and whose upstream blob at `syncedCommit`
    matches the local latest version with no deliberate local drafts is released (`dormant: true`)
    immediately on Refresh — preventing lingering linked task files from cluttering the project file
    explorer.

### 2. GitHub forward-commit & open-PR discovery (`githubClient.ts`, `repoCommit.service.ts`, `refresh.service.ts`)

- **`GitHubClient.getPullRequest`:** Project `headRef: res.data.head?.ref ?? ''` and
  `updatedAt: res.data.updated_at` alongside `headSha` (verifying `head.repo` matches the connected
  repo so cross-fork PRs are never treated as writable targets).
- **`GitHubClient.listOpenPullRequests`:** Fetch open PRs for `(owner, repo)` (bounded, e.g. up to
  `MAX_PR_LOOKUPS_PER_REFRESH`) and list touched files (`listPullRequestFiles`) filtered to paths
  under the Tasks instance's docs root, caching `{ prNumber, url, branch, headSha, origin, updatedAt,
paths }` per connection during Refresh.
- **`GitHubClient.updateBranchRef(owner, repo, branch, commitSha, pat)`:**
  - Calls `PATCH /repos/{owner}/{repo}/git/refs/heads/${encodeURIComponent(branch)}` with
    `{ sha: commitSha, force: false }` (**never** `force: true`).
  - Maps GitHub `422` non-fast-forward / race failures to a typed `ApiError(..., 409, 'PR_HEAD_MOVED')`.
- **`RepoCommitService.commitFilesToBranch(connection, pat, params)`:**
  - Reads the live PR branch head (`getBranchHead(owner, repo, branch)`), asserts
    `head.commitSha === params.expectedHeadSha` (throwing `PR_HEAD_MOVED` / 409 if moved), creates
    blobs + one tree rooted on **`head.treeSha`** (so unrelated non-task code files on mixed agent
    PRs are preserved byte-for-byte untouched), creates a forward commit with
    `parentSha = head.commitSha`, and advances the branch via `updateBranchRef(..., force: false)`.

### 3. Agent commit auto-adopt, divergence detection, and PR amendment check-in (`refresh.service.ts`, `checkin.service.ts`, `checkin.ts`)

- **Auto-adopt vs divergence on Refresh / card open:**
  - When an open PR touching a card moves ahead (`pr.headSha !== knownCommitSha`):
    - **No deliberate local draft edits:** Fetch the PR branch's blob for that card, adopt it cleanly
      as the latest version/base (updating `gitCheckin.commitSha = pr.headSha` when linked, or
      updating cached PR card bytes when tracked), and return a quiet sync summary (e.g.
      `{ syncedPrs: [{ prNumber, branch, paths }] }`) for the UI notice.
    - **Deliberate local draft exists (diverged):** Do not overwrite the draft. Mark the card
      `prDiverged: { prNumber, branch, headSha }` and fetch `remoteContent` when the card is opened
      in the editor.
- **Target-PR check-in & per-card push (`checkin.service.ts`):**
  - Extend `TasksCheckinRequest` (`opSchema.ts`) with optional
    `targetPr?: { mode: 'existing'; prNumber: number } | { mode: 'new' }`.
  - Enforce split-PR safety server-side too: refuse if selected goods span multiple open PRs without
    an explicit single `targetPr`.
  - When `targetPr.mode === 'existing'`, verify the target PR is still `open` and writable, verify no
    selected card is diverged against the target PR's live `headSha` (unless resolved via
    `take-mine`), run `commitFilesToBranch` with `expectedHeadSha`, publish the new versions, stamp
    `gitCheckin` with the new `commitSha` & `versionId`, and handle single-card subsets cleanly
    without touching unselected dirty drafts.
- **`resolve-pr-conflict` endpoint/op:**
  - `resolution: 'take-pr'`: discard user's local draft, adopt the PR branch's latest blob, clear
    `prDiverged`, and return the refreshed card.
  - `resolution: 'take-mine'`: commit the user's draft as a normal forward commit on top of the PR
    branch's current `headSha` via `commitFilesToBranch` (re-checking `expectedHeadSha` so a second
    concurrent push still refuses safely with `PR_HEAD_MOVED`), publish version, clear `prDiverged`.
- **Ledger recording for multi-commit PR branches (`apps/checkin.ts`, `checkinRecord.ts`):**
  - Allow `describeCheckinCommit` to record a follow-up commit on an existing open PR branch whose
    parent is `prHead.commitSha` (instead of rejecting with `not_on_base` when the branch already has
    earlier commits), recording the new commit observation cleanly against the PR.

## Non-goals

- Context Manager client UI wiring and `packages/surfaces` pin bump (Phase 7).
- Adding a PR merge button inside the Tasks app UI (out of scope; if ever added later, must guard
  against accidentally merging non-task code files in mixed PRs).

## Acceptance / completion checklist

- [x] `read-card-file` (`GET .../views/:instancePublicId/file` on generic `AppHostService`) never
      links tracked cards; `write-card-file` routes through generic `AppHostService.runOp`
      (`POST .../views/:instancePublicId/ops`), lazily linking on first Save (`bySystem: true`,
      adopting any active open PR baseline) and rejecting non-scoped paths.
- [x] Post-merge Refresh eagerly releases (`dormant: true`) linked app files matching upstream
      across CM-opened, amended, and agent-opened PRs generically in `RepoPushService` and
      `RepoViewLifecycleService.reconcileUpstream` without releasing untouched linked files.
- [x] `GitHubClient.updateBranchRef` (`force: false`) + `RepoCommitService.commitFilesToBranch`
      push forward commits onto open CM and agent PRs while preserving unrelated non-task files on
      the PR tree and returning `409 PR_HEAD_MOVED` on concurrent pushes.
- [x] Refresh discovers open same-repo PRs touching app paths (`src/services/apps/openPrs.ts`),
      cleanly auto-adopts when local file is clean, and flags `prDiverged` when both sides edited.
- [x] Generic `resolve-pr-conflict` (`POST .../views/:instancePublicId/resolve-pr-conflict`,
      `take-pr` / `take-mine`) and multi-commit PR ledger recording are covered by unit, route,
      integration, and live E2E walk tests (`githubClient`, `repoCommit`, `repoPush`,
      `repoViewLifecycle`, `appHost`, `checkin.service`, `board.service`, `refresh.service`,
      `checkinRecord`).
