---
column: done
created: 2026-12-22T16:02:00-07:00
tags: [apps, feature, host-contract, major-feature]
---

> Tech-spike working notes: capture the question, what you find, and where it points — enough that a
> brief can be distilled from it later. Keep it honest about uncertainty; link sources. The
> `column:` frontmatter above drives this file's card on the task board (absent for pooled spikes).

# Spike: Git PR amendment and agent-review follow-up flow

## Question

Once task cards can be edited directly inside `<spl-tasks-app>`
([inline-card-editing-ui](inline-card-editing-ui.md)), how should pushing follow-up amendments onto
open pull requests work in Context Manager — especially when an agent drafts a PR or pushes review
commits to an open PR branch and Jamie wants to amend the card without creating duplicate competing
PRs or clobbering the agent's commits?

## Findings

### What Context Manager does today

Inspecting `stillpointlab/context-manager` (`src/services/git/repoCommit.service.ts`,
`src/services/git/repoPush.service.ts`, `src/services/git/gitMetadata.ts`,
`src/services/git/appScopeLock.ts`, `src/services/tasks/checkin.service.ts`,
`src/services/apps/checkin.ts`, and `src/services/github/githubClient.ts`):

1. **Every publish / check-in always branches fresh off `defaultBranch` (`main`):**
   - Single-file unlock + publish (`RepoPushService.runPushJob`) mints a new branch
     `context-manager/<slug>-v<version>` off `main` and opens a brand-new PR.
   - Tasks check-in (`TasksCheckinService.runCheckinJob` → `RepoCommitService.commitFilesAsPr`)
     hashes the draft contents into `selectionHash`, mints a new branch
     `context-manager/tasks-<scope>-<selectionHash>-<head>` off `main`, and opens a second PR if the
     user edits and checks in again.
   - `GitHubClient` already exposes `getBranchHead`, `getTree`, `getBlobContent`, `createBlob`,
     `createTree`, `createCommit`, `listPullRequestFiles`, and `compareCommits`. It only lacks
     **`updateBranchRef`** (`PATCH /repos/{owner}/{repo}/git/refs/heads/{branch}` with
     `force: false`) and projecting `head.ref` from `getPullRequest`.
2. **CM is blind to commits pushed onto an open PR branch:**
   - `RepoPushService.refreshPushStates` only acts once `pr.state !== 'open'` (merged or closed).
     While a PR stays open, CM never checks whether `pr.headSha` moved ahead of
     `gitCheckin.commitSha`, so agent commits pushed onto that branch never appear in the Tasks app.
3. **Ledger check-in recording assumes a single commit on `defaultBranch`:**
   - `describeCheckinCommit` (`src/services/apps/checkin.ts`) currently refuses recording with
     `not_on_base` when a PR branch has more than one commit on top of `defaultBranch`. Supporting
     follow-up commits on an open PR branch requires recording the new commit against its parent
     (`prHead.commitSha`) and observing the updated `headSha` on the PR.
4. **App scope lock already supports system writes:**
   - `assertScopeUnlocked` (`src/services/git/appScopeLock.ts`) already bypasses the lock when
     `bySystem: true`, so in-app card writes and PR amendments fit directly into CM's existing lock
     architecture.
5. **CodeMirror diff / merge capability already in `surfaces`:**
   - `@stillpointlab/code-format` (`packages/formats/code/src/diff/code-diff.ts`) already ships
     **`@codemirror/merge` (`^6.12.2`) `MergeView`** in read-only mode. That gives us side-by-side
     conflict diffs for free today, while `@codemirror/merge`'s native `revertControls` and editable
     pane can be exposed later as a standalone `surfaces` feature
     ([interactive-merge-view](../../../../../packages/formats/code/docs/tasks/unassigned/seeds/interactive-merge-view.md)).

### Interactive mockup & settled flow (2026-12-22)

An interactive prototype covering the per-card push dialog, upgraded Check-in dialog, agent-commit
sync, and conflict resolution sits beside this spike:
[`git-pr-amendment-flow-mockup.html`](git-pr-amendment-flow-mockup.html).

**Settled design decisions:**

- **Support both CM-opened AND agent-opened PRs:** A core workflow is asking an agent to draft a PR
  (e.g. a spike, brief, or spec) and then adding human amendments directly from the Tasks app. Both
  CM-opened (`metadata.gitCheckin`) and agent-opened repo PRs use the same underlying
  `read PR branch + forward-commit via updateBranchRef (force: false)` mechanism.
- **Agent commits on an open PR branch (two cases):**
  - **Local card is clean (no local draft edits):** Auto-adopt the PR branch's newer bytes on
    Refresh (or when opening the card) with a quiet inline notice (e.g. _"Synced 1 new commit from
    PR #356"_).
  - **Both sides edited (diverged):** Do not build a full merge editor in Stage 9. Block pushing and
    present a side-by-side `<code-diff>` conflict view (PR latest vs local draft) with three
    actions: **`Take PR`** (adopt PR bytes, clear local draft), **`Take mine`** (push a normal
    forward commit on top of the PR head — never force-push), and **`Cancel`** (return to editor).
- **Per-card quick push inside the inline editor:**
  - The editor header offers **`↑ Push to PR #N`** (when the card is on an open PR) or
    **`↑ Push to new PR`** (when unattached), opening a focused single-card push dialog that commits
    **only that card** and leaves unrelated board changes (column moves, backlog reorders, other
    cards) untouched.
  - Uses a unified 2-option destination picker: **Push commit to an open PR** (with a dropdown of
    open PRs, defaulted to the card's current PR when attached) vs **Open a new pull request**.
- **Upgraded board Check-in / Commit dialog (`<checkin-review>` v2):**
  - Groups dirty files by PR membership (`Open PR #N`, `Open PR #M`, `Not on an open PR yet`), each
    row offering an expandable inline **`Diff ▾`** toggle (folding in
    [check-in-diff](../../phase7/seeds/check-in-diff.md)).
  - **All selected files on one PR `#N`:** Defaults to **Push commit to PR `#N`** (with an option to
    open a new PR instead).
  - **One PR `#N` + unattached files:** Defaults to **Push commit to PR `#N`**, cleanly showing
    `+K new files added to #N` (or switch to open a new PR).
  - **Split across multiple open PRs (`#N` and `#M`):** Blocks submission with an amber **Split PR
    block** callout, highlights conflicting groups, and lets the user resolve immediately via
    one-click filter chips (`Keep PR #N + unattached`, `Keep only unattached`) or individual
    checkboxes.
  - **Diverged card in selection:** Highlights the row in red with an inline **`Resolve…`** link
    that closes the dialog and jumps directly to the side-by-side split conflict view for that card,
    plus an **`Uncheck diverged`** quick action.
- **Local Runner git deferred:** Local Runner already commits to the active local branch; broader
  local git / multi-repo / branch-switching work remains deferred to
  [git-in-the-local-host-revisited](../../../unassigned/seeds/git-in-the-local-host-revisited.md)
  (cross-referenced there).

## Recommendation

1. Distill this spike and [inline-card-editing-ui](inline-card-editing-ui.md) into the
   [Stage 9 brief](../briefs/in_app_editing_and_git.md).
2. Sequence implementation as UI phases first (`surfaces` + CM host adoption + mid-stage feel check)
   followed by Git phases (`<checkin-review>` v2 + per-card push UI in `surfaces`, then CM's GitHub
   branch-amendment engine and end-to-end wiring).

## References

- Interactive mockup: [`git-pr-amendment-flow-mockup.html`](git-pr-amendment-flow-mockup.html)
- Sibling UI spike: [`inline-card-editing-ui.md`](inline-card-editing-ui.md)
- Stage 9 brief: [`in_app_editing_and_git.md`](../briefs/in_app_editing_and_git.md)
- Related seeds:
  - [`check-in-diff.md`](../../phase7/seeds/check-in-diff.md)
  - [`interactive-merge-view.md`](../../../../../packages/formats/code/docs/tasks/unassigned/seeds/interactive-merge-view.md)
  - [`git-in-the-local-host-revisited.md`](../../../unassigned/seeds/git-in-the-local-host-revisited.md)
- Context Manager code inspected:
  - `src/services/github/githubClient.ts`
  - `src/services/git/repoCommit.service.ts`
  - `src/services/git/repoPush.service.ts`
  - `src/services/git/gitMetadata.ts`
  - `src/services/git/appScopeLock.ts`
  - `src/services/tasks/checkin.service.ts`
  - `src/services/apps/checkin.ts`
- Surfaces code inspected:
  - `packages/components/checkin-review/src/checkin-review.ts`
  - `packages/formats/code/src/diff/code-diff.ts`
