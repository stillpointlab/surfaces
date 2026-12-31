---
column: done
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
     ([local-host-card-edit-and-back-nav](../../phase7/seeds/local-host-card-edit-and-back-nav.md)).
  2. **No way to amend open PRs after agent work:** In Context Manager, every publish or check-in
     mints a fresh branch off `main` and opens a duplicate PR. When an agent drafts a PR or pushes
     review commits onto an open PR branch, Jamie cannot pull those changes into the Tasks editor or
     push follow-up amendments onto that same PR.
- Both halves (plus a UI refinement pass on pinning, Backlog parity, and 2D grid navigation) were
  spiked and validated with interactive prototypes in Phase 1:
  - UI spike: [inline-card-editing-ui](../spikes/inline-card-editing-ui.md)
    ([mockup](../spikes/inline-card-editing-ui-mockup.html))
  - Pinning, Backlog parity & grid nav spike:
    [card-pinning-backlog-and-grid-navigation](../spikes/card-pinning-backlog-and-grid-navigation.md)
    ([mockup v2](../spikes/card-pinning-backlog-and-grid-navigation-mockup.html))
  - Git spike: [git-pr-amendment-flow](../spikes/git-pr-amendment-flow.md)
    ([mockup](../spikes/git-pr-amendment-flow-mockup.html))

## Desired outcome

### Part A — In-app card selection and unlocked Markdown editing (both hosts)

- **Single-click selection, pinning & inline expansion (Stage Matrix & Backlog):**
  - Single-click highlights and expands a card vertically in place without interfering with drag:
    full unwrapped title, 2-line body excerpt (preserving headings as bold so they stand out),
    status/kind pills, tags (no file path), and crisp SVG **Edit** and **Pin** icons in the expanded
    header next to `⋯` (no footer bar).
  - **Pinning & bottom-edge drag resize:** Pinning keeps a card expanded even when unselected
    (persisted in `localStorage` across refresh; unpinning collapses immediately unless selected).
    Pinned cards expose a bottom-border vertical drag handle (`ns-resize`) that increases height and
    reveals progressively more formatted task Markdown content (lazy-loaded via `read-card-file`,
    height persisted in `localStorage`, double-click to reset).
  - Double-click and separate read-only Preview are removed; `Enter` on a selected card opens Edit.
  - **Spreadsheet-style 2D keyboard navigation & shortcuts modal:** On the Stage Matrix, selection
    can rest on a card or an empty cell (`Enter` is a no-op on empty cells): `↑`/`↓` moves within
    the same column across phases (or up/down `/backlog`); `Shift + ↓` / `Shift + ↑` leaps directly
    to the first item (or empty cell) of the next/previous phase in the same column; `←`/`→` moves
    across columns in the same phase; `Escape` closes the editor or collapses selection. A top-bar
    `⋯` menu exposes **`Keyboard shortcuts…`** (modal) and **`Unpin all cards`**.
- **Responsive unlocked `<md-editor>` inside `<spl-tasks-app>`:**
  - Opens directly into `<md-editor>` (ProseMirror WYSIWYG + Raw toggle + collapsible frontmatter
    chip) with a simplified **`[Edit | Changes]`** header toggle (`Changes` backed by `<code-diff>`)
    and **`Save`** (`⌘S` / `Ctrl+S`).
  - **Wide viewports (`>= 1100px`):** Side-by-side layout with a **resizable vertical divider**
    (drag to resize, double-click to reset), `✕ Close`, and optional `⤢` expand toggle.
  - **Narrow viewports (`< 1100px`):** Automatically switches to an **in-place full view** with
    **`← Back to Stage N`** / **`← Back to Backlog`** (preserving Stage, Phase filter, Tag filter,
    and selected card).
  - **URL & browser Back support:** Opening a card reflects cleanly in the URL (e.g.,
    `?card=<relPath>`) so browser Back closes the editor and reloads restore the open card.
  - Works identically and unlocked in both **Context Manager** and **Local Runner** — retiring CM's
    `.tracked-preview` `<pre>` modal and read-only redirect while keeping `tasks.yaml`,
    `order.yaml`, and structural folder operations protected by the app lock.
  - Saving immediately re-projects the card (title, excerpt, column, tags, blocked, dirty state, and
    Check-in count).

### Part B — PR-aware editing, per-card push, and upgraded Check-in (Context Manager + `surfaces`)

- **Works for both CM-opened AND agent-opened PRs:** Context Manager discovers open repo PRs
  touching task cards during Refresh (cached per connection, bounded like
  `MAX_PR_LOOKUPS_PER_REFRESH`) and exposes their branch, head SHA, and open state on the board and
  editor.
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
    current PR, or most recently updated PR if multiple open PRs touch it) vs **Open a new pull
    request**.
- **Upgraded `<checkin-review>` v2 (batch Check-in dialog):**
  - Groups dirty files by open PR (`Open PR #N`, `Not on an open PR yet`) with per-row expandable
    inline **`Diff ▾`** (folding in [check-in-diff](../../phase7/seeds/check-in-diff.md)).
  - Defaults to pushing onto PR `#N` when selected files belong to `#N` (including unattached
    additions); blocks when selection spans multiple open PRs with one-click filter chips + manual
    checkboxes; flags diverged rows with **`Uncheck diverged`** and an inline **`Resolve…`** link
    that jumps straight to the split conflict view.
- **Minimal linking footprint in Context Manager:** Tracked cards link only on **first Save** (never
  on opening Edit), and CM releases/unlinks (sets dormant) any linked task file as soon as its
  merged state is observed upstream and matches the local copy (including amended and agent-opened
  PRs) so the project file explorer stays uncluttered.

### Phase plan (settled 2026-12-22)

Keeping Context Manager integration cleanly at the end of the `surfaces` work avoids mid-stage CM
release bottlenecks while still providing a fast mid-stage UI feel check in Local Runner at the end
of Phase 4:

| Phase | Repo              | Focus                                                                                                                                           | Spec                                                                                                       |
| ----- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1     | `surfaces`        | UI spike + mockup, Git spike + mockup, this brief, and implementation specs for Phases 2–7                                                      | —                                                                                                          |
| 2     | `surfaces`        | UI 1: `SharedTaskCard.excerpt` projection (bold headings), single-click card selection & inline expansion (Stage Matrix + Backlog), 2D key nav  | [card-excerpt-and-expandable-selection](../../phase2/specs/card-excerpt-and-expandable-selection.md)       |
| 3     | `surfaces`        | UI 2: In-app `<md-editor>` + `<code-diff>` `[Edit \| Changes]` pane, responsive `1100px` split/in-place + resizable divider, `?card=` URL state | [in-app-markdown-editor-and-diff-pane](../../phase3/specs/in-app-markdown-editor-and-diff-pane.md)         |
| 4     | `surfaces`        | UI 3: Local Runner unlocked card read/write host ops (retiring `FilePane` read-only detour) + **mid-stage UI feel check**                       | [local-runner-unlocked-card-editing](../../phase4/specs/local-runner-unlocked-card-editing.md)             |
| 5     | `surfaces`        | Git 1: Upgraded `<checkin-review>` v2 (PR groups, inline diffs, split-PR block, `Resolve…`), editor per-card push dialog & conflict strip       | [pr-aware-checkin-and-card-push-ui](../../phase5/specs/pr-aware-checkin-and-card-push-ui.md)               |
| 6     | `context-manager` | Git 2 + UI backend: `bySystem` card read/write (link on first Save + eager post-merge release), `updateBranchRef`, `headRef`, open-PR discovery | [cm-card-editing-and-pr-amendment-backend](../../phase6/specs/cm-card-editing-and-pr-amendment-backend.md) |
| 7     | `context-manager` | Final adoption: `surfaces` pin bump, wire inline editor + PR check-in + per-card push + conflict actions end-to-end, Stage 9 validation walk    | [cm-stage9-adoption-and-validation](../../phase7/specs/cm-stage9-adoption-and-validation.md)               |

## Constraints

- **Never force-push:** All PR amendments are standard forward commits on top of the PR branch's
  latest `headSha` using `PATCH /git/refs/heads/{branch}` with `force: false`. A concurrent push
  refuses cleanly (`PR_HEAD_MOVED` / 409) and prompts a refresh/conflict check.
- **Mixed task + code PR safety:** Amending a task card on an agent PR that also modifies non-task
  code files commits only the task card path(s) onto that PR branch's tree, leaving all non-task
  files untouched. _(Future guardrail: if PR merge controls are ever added to Context Manager /
  Tasks app UI, they must warn/guard against merging non-task code changes when the user only
  intended to update tasks.)_
- **No full merge editor in Stage 9:** Keep conflict resolution to side-by-side `<code-diff>` +
  `Take PR` / `Take mine` / `Cancel`; hunk-level merging via `@codemirror/merge` is seeded
  separately ([interactive-merge-view](../../../../../packages/formats/code/docs/tasks/unassigned/seeds/interactive-merge-view.md)).
- **App scope lock stays intact for structural files:** Only declared task card `.md` files become
  editable inside `<spl-tasks-app>`; `tasks.yaml`, `order.yaml`, and arbitrary file-tree writes
  remain guarded.
- **Local Runner git changes deferred:** Local Runner continues using its existing branch commit
  flow; broader local git / branch switching stays in
  [git-in-the-local-host-revisited](../../../unassigned/seeds/git-in-the-local-host-revisited.md).
- **Zero data-format breaking changes** and full light/dark `--spl-*` token hygiene across both
  hosts.

## Decided (2026-12-22)

1. **Link on first Save + eager post-merge release (CM):** Tracked cards never link just from
   opening Edit; linking happens on first Save, and CM unlinks/releases (marks dormant) as soon as
   the merged file is observed upstream matching the local copy, eliminating linked-file clutter in
   the explorer.
2. **URL & browser Back support:** Opening a card updates the URL (`?card=<relPath>`) so browser
   Back closes the editor and reloads restore it cleanly.
3. **Excerpt formatting:** Project up to ~200 characters (clamped to 2 lines in CSS) from the card
   body (skipping frontmatter and code fences), keeping Markdown headings styled **bold** so they
   stand out.
4. **Open-PR discovery & multi-PR cards:** Discover open repo PRs touching task paths during
   Refresh (cached & bounded like `MAX_PR_LOOKUPS_PER_REFRESH`); when multiple open PRs touch the
   same card, list all of them in the destination dropdown defaulted to the most recently updated
   PR.
5. **Mixed agent PRs:** Pushing forward commits onto an agent PR's branch tree safely preserves
   unrelated code files; future merge UI (out of scope here) will need explicit mixed-PR guardrails.
6. **CM integration at the end of Stage 9 (Phases 6–7):** Keep `surfaces` work uninterrupted across
   Phases 2–5 (with a Local Runner mid-stage UI feel check at Phase 4) so CM pin/release overhead
   happens once at the end in Phases 6–7.
