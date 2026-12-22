---
column: in-progress
created: 2026-12-22T16:03:00-07:00
tags: [apps, feature, polish, host-contract, major-feature]
---

> A brief captures the _why_ and the desired outcome before any task breakdown exists. Keep it short
> — one page. Specs derived from it live in the sibling `specs/` folder, built from
> `spec.template.md`. The `column:` frontmatter above drives this file's card on the task board.

# Brief: Stage 9 — In-app task card editing and PR amendment flow

## High-level goal

Enable viewing, editing, and diffing task Markdown cards directly inside `@stillpointlab/tasks-app`
using `surfaces`'s `<md-editor>` and `<code-diff>` across both Context Manager and the local runner
(without hitting the locked-app wall), and add PR-aware git integration in Context Manager so users
can sync agent commits and push follow-up amendments onto open pull requests cleanly.

## Background

- Stage 8 completed the Tasks app visual redesign (Unified Sheet Matrix, `/backlog`, infix tag
  filter) and is close to general rollout behind a Context Manager feature flag.
- Two friction points now dominate day-to-day agent-assisted task authoring:
  1. **Editing task cards requires leaving the app and unlocking its folder:** In Context Manager,
     double-clicking a card opens a basic `<pre>` modal or redirects to a read-only file page
     because the app's folder is locked; in Local Runner, double-clicking opens a read-only
     `FilePane` preview with no Edit button or return link
     ([local-host-card-edit-and-back-nav](../../../unassigned/seeds/local-host-card-edit-and-back-nav.md)).
  2. **No way to amend open PRs after agent work:** In Context Manager, every publish or check-in
     mints a fresh branch off `main` and opens a duplicate PR. When an agent drafts a PR or pushes
     review commits onto an open PR branch, Jamie cannot pull those changes into the Tasks editor or
     push follow-up amendments onto that same PR.
- Both halves were spiked and validated with interactive prototypes in Phase 1:
  - UI spike: [inline-card-editing-ui](../spikes/inline-card-editing-ui.md)
    ([mockup](../spikes/inline-card-editing-ui-mockup.html))
  - Git spike: [git-pr-amendment-flow](../spikes/git-pr-amendment-flow.md)
    ([mockup](../spikes/git-pr-amendment-flow-mockup.html))

## Desired outcome

### Part A — In-app card selection and unlocked Markdown editing (both hosts)

- **Single-click selection & inline expansion (Stage Matrix & Backlog):**
  - Single-click highlights and expands a card vertically in place without interfering with drag:
    full unwrapped title, 2-line body excerpt, status/kind pills, tags (no file path), and a single
    **`✎ Edit`** button in the expanded footer.
  - Double-click and separate read-only Preview are removed; `Enter` on a selected card opens Edit.
  - Spatial 2D keyboard navigation: `↑`/`↓` moves within the **same column across visible phases**
    (or up/down `/backlog`); `←`/`→` jumps to the **top card of the adjacent non-empty column in the
    same phase**; `Escape` closes the editor (with unsaved guard) or collapses selection.
- **Responsive unlocked `<md-editor>` inside `<spl-tasks-app>`:**
  - Opens directly into `<md-editor>` (ProseMirror WYSIWYG + Raw toggle + collapsible frontmatter
    chip) with a simplified **`[Edit | Changes]`** header toggle (`Changes` backed by `<code-diff>`)
    and **`Save`** (`⌘S` / `Ctrl+S`).
  - **Wide viewports (`>= 1100px`):** Side-by-side layout with a **resizable vertical divider**
    (drag to resize, double-click to reset), `✕ Close`, and optional `⤢` expand toggle.
  - **Narrow viewports (`< 1100px`):** Automatically switches to an **in-place full view** with
    **`← Back to Stage N`** / **`← Back to Backlog`** (preserving Stage, Phase filter, Tag filter,
    and selected card).
  - Works identically and unlocked in both **Context Manager** and **Local Runner** — retiring CM's
    `.tracked-preview` `<pre>` modal and read-only redirect while keeping `tasks.yaml`,
    `order.yaml`, and structural folder operations protected by the app lock.
  - Saving immediately re-projects the card (title, excerpt, column, tags, blocked, dirty state, and
    Check-in count).

### Part B — PR-aware editing, per-card push, and upgraded Check-in (Context Manager + `surfaces`)

- **Works for both CM-opened AND agent-opened PRs:** Context Manager tracks open repo PRs touching
  task cards and exposes their branch, head SHA, and open state on the board/editor.
- **Agent commit sync & conflict resolution:**
  - When an open PR advances and the local card has **no local edits**, CM auto-adopts the newer
    bytes with a quiet sync notice.
  - When **both** the PR branch and the local draft changed (diverged), pushing is blocked and the
    editor shows a side-by-side `<code-diff>` conflict strip with **`Take PR`**, **`Take mine`**
    (forward commit via `force: false`, never force-push), and **`Cancel`**.
- **Per-card quick push inside the editor:**
  - Editor header offers **`↑ Push to PR #N`** / **`↑ Push to new PR`** opening a compact dialog
    that commits **only that card** (leaving unrelated board moves/reorders local) with a unified
    2-option destination picker: **Push commit to an open PR** (dropdown defaulted to the card's
    current PR) vs **Open a new pull request**.
- **Upgraded `<checkin-review>` v2 (batch Check-in dialog):**
  - Groups dirty files by open PR (`Open PR #N`, `Not on an open PR yet`) with per-row expandable
    inline **`Diff ▾`** (folding in [check-in-diff](../../../unassigned/seeds/check-in-diff.md)).
  - Defaults to pushing onto PR `#N` when selected files belong to `#N` (including unattached
    additions); blocks when selection spans multiple open PRs with one-click filter chips + manual
    checkboxes; flags diverged rows with **`Uncheck diverged`** and an inline **`Resolve…`** link
    that jumps straight to the split conflict view.

### Proposed phase plan

| Phase | Repo(s)           | Focus                                                                                                                                        |
| ----- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | `surfaces`        | UI spike + mockup, Git spike + mockup, this brief, and implementation specs for Phases 2–7                                                   |
| 2     | `surfaces`        | UI 1: `SharedTaskCard.excerpt` projection, single-click card selection & inline expansion (Stage Matrix + Backlog), 2D keyboard navigation   |
| 3     | `surfaces`        | UI 2: In-app `<md-editor>` + `<code-diff>` `[Edit \| Changes]` pane, responsive `1100px` split/in-place layout + resizable divider, host ops |
| 4     | `surfaces` + CM   | UI 3: Local Runner & Context Manager unlocked card read/write adoption, pin bump, retire legacy modal/redirect, **mid-stage UI feel check**  |
| 5     | `surfaces`        | Git 1: Upgraded `<checkin-review>` v2 (PR groups, inline diffs, split-PR block, `Resolve…`), editor per-card push dialog & conflict strip    |
| 6     | `context-manager` | Git 2: `GitHubClient.updateBranchRef` (`force: false`), `headRef`, open-PR discovery (CM + agent), auto-adopt/diverge, ledger multi-commit   |
| 7     | `context-manager` | Git 3: Wire Tasks check-in, per-card push, and conflict actions (`Take PR` / `Take mine`) end-to-end, pin bump, Stage 9 validation walk      |

## Constraints

- **Never force-push:** All PR amendments are standard forward commits on top of the PR branch's
  latest `headSha` using `PATCH /git/refs/heads/{branch}` with `force: false`. A concurrent push
  refuses cleanly (`PR_HEAD_MOVED` / 409) and prompts a refresh/conflict check.
- **No full merge editor in Stage 9:** Keep conflict resolution to side-by-side `<code-diff>` +
  `Take PR` / `Take mine` / `Cancel`; hunk-level merging via `@codemirror/merge` is seeded
  separately ([interactive-merge-view](../../../unassigned/seeds/interactive-merge-view.md)).
- **App scope lock stays intact for structural files:** Only declared task card `.md` files become
  editable inside `<spl-tasks-app>`; `tasks.yaml`, `order.yaml`, and arbitrary file-tree writes
  remain guarded.
- **Local Runner git changes deferred:** Local Runner continues using its existing branch commit
  flow; broader local git / branch switching stays in
  [git-in-the-local-host-revisited](../../../unassigned/seeds/git-in-the-local-host-revisited.md).
- **Zero data-format breaking changes** and full light/dark `--spl-*` token hygiene across both
  hosts.

## Open questions

1. **Tracked-card linking moment in Context Manager (UI):** When opening a `tracked` card in the
   in-app editor in Context Manager, should CM link/create the local digital good & draft on **first
   Save** (recommended — opening Edit and closing without saving leaves no empty drafts) or as soon
   as you enter Edit?
2. **URL state & browser Back when editing a card (UI):** Should opening a card update the URL
   (e.g., `?card=<relPath>`) so browser Back closes the editor and reload keeps it open, or stay
   purely transient shell state?
3. **Card excerpt projection cap (UI):** For `SharedTaskCard.excerpt`, is stripping frontmatter,
   headings, and code fences and projecting the first ~200 plain-text characters (clamped to 2 lines
   in CSS) good?
4. **Discovering agent-opened PRs & multi-PR cards (Git):** Should CM discover open repo PRs
   touching task paths during **Refresh** (cached per connection, bounded like
   `MAX_PR_LOOKUPS_PER_REFRESH`)? And if **two open PRs** both touch the _same_ card, is listing
   both in the destination dropdown (defaulting to the most recently updated PR) the right behavior?
5. **Agent PRs that also modify non-task code files (Git):** Confirm that when amending a task card
   on an agent PR that also touches code files, CM commits only the task card changes on top of that
   PR branch's tree (leaving all non-task files on the PR branch untouched).
6. **Phase cadence:** Does the 7-phase plan above (Phases 2–4 UI + mid-stage feel check, then Phases
   5–7 Git) match the breakdown you want before I write the implementation specs?
