---
column: done
created: 2026-12-22T19:25:00-07:00
completed: 2026-12-24
pr: 365
tags: [apps, feature, polish, host-contract, major-feature]
---

# Spec: PR-aware `<checkin-review>` v2, per-card quick push, and editor conflict resolution UI

_From the [Stage 9 brief](../../phase1/briefs/in_app_editing_and_git.md), phase 5. Builds on Phase 3
([in-app-markdown-editor-and-diff-pane](../../phase3/specs/in-app-markdown-editor-and-diff-pane.md)).
Folds in [check-in-diff](../../phase7/seeds/check-in-diff.md). One PR in `surfaces` (final
`surfaces` phase before Context Manager integration in Phases 6–7)._

## High-level goal

Upgrade `@stillpointlab/checkin-review-component` and `@stillpointlab/tasks-app` with PR-aware batch
check-in (PR grouping, expandable inline diffs, destination picker, split-PR blocking, and inline
conflict `Resolve…` links), a per-card quick-push flow directly from the inline editor header, and
a side-by-side `<code-diff>` conflict strip (`Take PR` / `Take mine` / `Cancel`) for diverged PRs.

## Related context

- Brief: [Stage 9 — In-app task card editing and PR amendment flow](../../phase1/briefs/in_app_editing_and_git.md)
- Git spike & mockup:
  - [git-pr-amendment-flow](../../phase1/spikes/git-pr-amendment-flow.md)
  - [git-pr-amendment-flow-mockup.html](../../phase1/spikes/git-pr-amendment-flow-mockup.html)
- Folded seed: [check-in-diff](../../phase7/seeds/check-in-diff.md)
- Main files in `stillpointlab/surfaces`:
  - `packages/components/checkin-review/src/checkin-review.ts`, `request.ts`, `review.scss`, tests
  - `packages/apps/tasks/src/types.ts` (open-PR & PR-divergence fields on `SharedTaskCard` / state)
  - `packages/apps/tasks/src/elementOps.ts` (`resolve-pr-conflict`, target PR on `checkin` op)
  - `packages/apps/tasks/src/shell/checkin.ts`, `tasks-app.ts`, `card-editor-pane.ts`, `shell.scss`
  - `packages/apps/tasks/dev/` (fixtures simulating CM open PRs, agent PRs, split PRs, and conflicts)

## Technical requirement

### 1. PR & divergence metadata on Tasks contract (`types.ts`, `elementOps.ts`)

- Extend `SharedTaskCard` (all fields optional so hosts without PR integration — like Local Runner —
  remain 100% backwards compatible):
  ```ts
  export interface SharedTaskOpenPr {
    number: number;
    url: string;
    branch: string;
    headSha: string;
    origin: 'cm' | 'agent';
    commits?: number;
    updatedAt?: string;
  }
  ```
  - `openPrs?: SharedTaskOpenPr[]` on `SharedTaskCard` (ordered most recently updated first; empty
    or absent when not on an open PR).
  - `prDiverged?: { prNumber: number; branch: string; headSha: string; remoteContent?: string }`
    when both the open PR branch and local draft changed.
- Expose available repo open PRs on board/stage/backlog state (`openPrs?: SharedTaskOpenPr[]`) so
  the destination dropdown can list every open PR even when pushing an unattached card.
- Extend the `checkin` op payload with optional `targetPr?: { mode: 'existing'; prNumber: number } | { mode: 'new' }`
  and add `resolve-pr-conflict`:
  ```ts
  'resolve-pr-conflict': {
    op: { path: string; prNumber: number; resolution: 'take-pr' | 'take-mine'; message?: string };
    reply: { card: SharedTaskCard; commitSha?: string };
  };
  ```

### 2. Upgraded `<checkin-review>` v2 (`packages/components/checkin-review`)

- **PR-grouped file list:** When files carry `prNumber` / PR group metadata, render collapsible
  bordered groups (`Open PR #N · <branch>` with `agent PR` / `CM PR` pill, plus `Not on an open PR
yet`) with per-group quick actions (`Select only #N`, `Select only these`). Ensure `.modal-body`
  children use `flex-shrink: 0` inside a scrollable body so groups never compress vertically.
- **Expandable inline diff per row (`check-in-diff`):** When a host supplies diff bytes (or a lazy
  diff loader callback `loadDiff(path)`), each file row renders a **`Diff ▾`** button toggling an
  inline diff box right beneath the row.
- **Dynamic PR destination picker (when host supplies `openPrs`):**
  - **All selected files on one PR `#N` (with or without unattached additions):** Default to
    **Push commit to open PR `#N`** (showing `+K new files added to #N` when unattached files are
    included), with a secondary radio to **Open a new pull request instead**.
  - **Only unattached files selected:** Default to **Open a new pull request**, with a secondary
    radio to **Add these files to an existing open PR** (dropdown of `openPrs`).
  - **Split across multiple open PRs (`#N` and `#M`):** Highlight conflicting groups in amber, block
    submission with a **Split PR block** callout, and provide one-click filter chips
    (`Keep PR #N + unattached`, `Keep PR #M + unattached`, `Keep only unattached`) alongside manual
    checkboxes.
- **Diverged file handling:** Highlight diverged rows in red with an inline **`Resolve…`** button
  (emitting a `resolve-card` event so `<spl-tasks-app>` closes the modal and opens that card's
  split conflict view immediately) plus a red error callout with **`Uncheck diverged`** and
  **`Resolve in editor…`**.
- **Runtime refusal display:** Preserve clean inline error display when the host refuses with
  `PR_HEAD_MOVED` (409) or `CONFLICTS`, keeping all user checkboxes and commit text intact.
- **Backwards compatibility:** When a host does not pass `openPrs` (e.g. Local Runner / Inventory),
  `<checkin-review>` continues rendering its existing branch selector and grouped list cleanly.

### 3. Per-card quick push & conflict strip inside `<spl-tasks-app>` (`card-editor-pane.ts`, `tasks-app.ts`)

- **Editor header push action (shown when host advertises PR push support):**
  - Shows **`↑ Push to PR #N`** when the card is on an open PR (`openPrs[0]`), or
    **`↑ Push to new PR`** when unattached (disabled when clean or diverged).
  - Clicking saves any unsaved editor edits first, then opens a compact **Single-Card Push dialog**
    scoped strictly to **that single card** (displaying a quiet note when other uncommitted board
    changes exist and will stay local).
  - Uses the unified 2-option destination picker: **Push commit to an open PR** (dropdown of all
    open PRs, defaulted to the card's current PR `(current)` when attached — showing a quiet note if
    redirecting to a different PR) vs **Open a new pull request**, plus inline `Diff ▾` and commit
    message / PR title field.
- **Side-by-side PR conflict strip (`card-editor-pane.ts`):**
  - When the open card has `prDiverged`, render a red conflict strip above `<md-editor>` containing
    a side-by-side `<code-diff language="markdown">` (`left = PR #N latest`, `right = your local
draft`) and three actions: **`Take PR`**, **`Take mine`** (forward commit onto PR head), and
    **`Cancel`**.
- **Quiet auto-adopt sync notice:** Support displaying a non-blocking inline notice banner in
  `<spl-tasks-app>` when the host reports clean PR head auto-adoption (e.g., _"Synced 1 new commit
  from PR #356"_).

## Non-goals

- Context Manager GitHub API calls or server-side PR discovery (Phase 6).
- Hunk-level interactive merge inside `<code-diff>` (seeded in
  [interactive-merge-view](../../../../../packages/formats/code/docs/tasks/unassigned/seeds/interactive-merge-view.md)).

## Acceptance / completion checklist

- [x] `<checkin-review>` v2 renders PR-grouped files, expandable per-row diffs, dynamic destination
      picker, split-PR block with one-click filter chips, diverged row `Resolve…`, and scrollable
      modal layout (`flex-shrink: 0`) without breaking Local Runner or Inventory callers.
- [x] Inline editor header exposes **`↑ Push to PR #N`** / **`↑ Push to new PR`** with unified
      open-PR dropdown + new-PR option, committing only that card while preserving unrelated dirty
      board changes.
- [x] Diverged cards render the side-by-side `<code-diff>` conflict strip with **`Take PR`**,
      **`Take mine`**, and **`Cancel`**; clicking **`Resolve…`** from Check-in jumps straight there.
- [x] Dev workshop fixtures exercise every state (CM PR, agent PR, split PRs, diverged conflict,
      push race refusal) in both light and dark themes.
- [x] Comprehensive unit tests in `checkin-review.test.ts` and `tasks-app.test.ts`; `npm run check`
      passes across `surfaces`.
