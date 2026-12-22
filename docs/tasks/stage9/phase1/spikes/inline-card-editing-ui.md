---
column: done
created: 2026-12-22T14:58:00-07:00
tags: [apps, feature, polish, host-contract]
---

> Tech-spike working notes: capture the question, what you find, and where it points — enough that a
> brief can be distilled from it later. Keep it honest about uncertainty; link sources. The
> `column:` frontmatter above drives this file's card on the task board (absent for pooled spikes).

# Spike: inline card selection and unlocked Markdown editing UI

## Question

Now that Stage 8's Tasks app redesign is complete, how should viewing and editing task Markdown
files work directly inside `<spl-tasks-app>` across **both** Context Manager and the `surfaces`
local runner?

Today's friction in both hosts:

- **Context Manager:** Double-clicking a card opens a basic `<pre>` read-only modal (`tracked`
  cards) or navigates to the good's page — which is read-only because the Tasks app's folder is
  locked. To edit a card's prose, the user has to leave the Tasks app, go back to the project file
  tree, click "Show files" to unlock the app scope, navigate to `stage<N>/phase<M>/<kind>/`, and
  edit there.
- **Local runner:** Double-clicking a card navigates `FilePane` to the file's read-only preview with
  no **Edit** switch (same app-region lock) and no in-page return to the Tasks board
  ([local-host-card-edit-and-back-nav](../../../unassigned/seeds/local-host-card-edit-and-back-nav.md)).

## Findings

### Interactive mockup validated (2026-12-22)

A self-contained, zero-dependency interactive prototype sits beside this spike:
[`inline-card-editing-ui-mockup.html`](inline-card-editing-ui-mockup.html) (open directly in any
browser; uses `surfaces`'s `--spl-*` tokens in light and dark schemes and simulates both Context
Manager and Local Runner hosts).

**Settled UI and interaction decisions:**

- **Single-click selects and expands a card in place (Stage Matrix & Backlog):**
  - Clicking a card highlights it and expands it vertically inside its column cell (or backlog row)
    without breaking pointer drag. Clicking the same card again or pressing `Escape` collapses it.
  - Expanded card contents: full unwrapped title (in the row), a **2-line body excerpt**, compact
    status/kind pills (sync state, blocked reason, completed date), **tags**, and a single
    **`✎ Edit`** button in the expanded footer.
  - Kept clean by omission: **no file path** in the expanded card, **no duplicate header edit icon**
    (preserving title width), and **no on-screen gesture/shortcut help text**.
- **Drop double-click and drop separate Preview — Edit-only flow:**
  - Single-click → `✎ Edit` (or `Enter` on a selected card) is fast enough and avoids awkward
    title-only double-click hit targets.
  - Because `surfaces`'s `<md-editor>` is already a rich ProseMirror WYSIWYG rendering (with a Raw
    Markdown toggle and collapsible YAML frontmatter chip), a separate read-only Preview step adds
    extra chrome with little value.
  - Opening a card goes straight into `<md-editor>`. The document pane header holds only the
    **`[Edit | Changes]`** toggle (`Changes` enabled when uncommitted changes exist, showing the
    diff against upstream/base) plus **`Save`** (`⌘S` / `Ctrl+S`) and an unsaved-changes guard.
- **Responsive side-by-side ↔ in-place layout at breakpoint (`1100px`):**
  - **Wide viewports (`>= 1100px`):** Opens **side-by-side** with the Tasks board on the left, the
    editor on the right, a **resizable vertical divider** between them (drag to resize, double-click
    to reset), `✕ Close`, and an optional `⤢` expand-to-full-width toggle.
  - **Narrow viewports (`< 1100px`):** Automatically switches to an **in-place full view** replacing
    the board (never stacking underneath) with **`← Back to Stage N`** / **`← Back to Backlog`**.
    Closing or returning preserves the active Stage, Phase filter, Tag filter, and selected card.
- **Spatial 2D keyboard navigation on the board:**
  - `↑` / `↓` moves selection within the **same column across visible phases** (and up/down the
    list on `/backlog`).
  - `←` / `→` stays in the **same phase** and jumps to the **top card of the adjacent non-empty
    column**.
  - `Enter` opens the selected card in **Edit**; `Escape` closes the editor (prompting if unsaved)
    or collapses card selection.
- **Unlocked in-app editing across both hosts:**
  - Editing a card `.md` file inside `<spl-tasks-app>` is never blocked by the app-folder lock
    (structural files like `tasks.yaml`, `order.yaml`, and arbitrary folder renames/deletes remain
    guarded from raw file-tree edits). No lock notice or "Unlocked…" banner is needed.
  - Replaces Context Manager's legacy `.tracked-preview` `<pre>` modal and `/good/...` redirect as
    well as Local Runner's read-only `FilePane` detour.

### Open technical details to settle in the Stage 9 brief / specs

- **Card excerpt projection:** Adding a short plain-text `excerpt?: string` (first ~1–2 non-heading
  body lines) to `SharedTaskCard` in `packages/apps/tasks/src/cardProjection.ts` so expanded cards
  render immediately without an extra per-card fetch. Confirm payload size impact on large stages.
- **Host ops for reading, writing, and diffing card files:** Today `read-file` already exists as a
  host op; we will need a matching write op (e.g. `write-card-file`) and base-content read for the
  `Changes` diff tab, implemented in both `packages/hosts/local` and `stillpointlab/context-manager`.
  On Save, the shell refreshes the card / board projection so edits to the H1 title, `column:`,
  `tags:`, `blocked:`, or body excerpt update the board and **Check in** count immediately.
- **Tracked-card linking moment (Context Manager):** Decide whether editing a `tracked` card links
  it as a CM digital good on **first Save** (recommended — opening Edit and backing out without
  saving leaves no empty draft) vs on entering Edit.
- **URL state and browser Back:** Decide whether an open card reflects in the URL (e.g.
  `?card=<relPath>`) so browser Back closes the editor and reloads restore the open card, or stays
  shell-local state.
- **Frontmatter guardrails:** `<md-editor>` already exposes YAML frontmatter via its collapsible
  chip and Raw toggle; confirm that saving malformed frontmatter or an unknown `column:` falls back
  to the board's existing needs-attention strip rather than hard-blocking Save.
- **Split-mode container width:** Decide whether side-by-side mode should widen `spl-tasks-app`'s
  `max-width: 1400px` on wide desktop monitors.

## Recommendation

1. Lock this UI direction as the Stage 9 UI baseline (superseding
   [local-host-card-edit-and-back-nav](../../../unassigned/seeds/local-host-card-edit-and-back-nav.md)
   and folding card-level diffing alongside
   [check-in-diff](../../../unassigned/seeds/check-in-diff.md)).
2. Next in Stage 9 Phase 1: run the **Git integration spike** (amending open PRs after agent review
   or follow-up commits in Context Manager, plus alignment with local runner git behavior).
3. Distill both Phase 1 spikes into the Stage 9 brief and phased implementation specs (`N` UI phases
   followed by `M` Git phases).

## References

- Interactive mockup: [`inline-card-editing-ui-mockup.html`](inline-card-editing-ui-mockup.html)
- Related pool seeds:
  - [`local-host-card-edit-and-back-nav.md`](../../../unassigned/seeds/local-host-card-edit-and-back-nav.md)
  - [`check-in-diff.md`](../../../unassigned/seeds/check-in-diff.md)
  - [`git-in-the-local-host-revisited.md`](../../../unassigned/seeds/git-in-the-local-host-revisited.md)
- Existing code:
  - `packages/apps/tasks/src/shell/tasks-app.ts`
  - `packages/apps/tasks/src/element/task-board.ts`
  - `packages/apps/tasks/src/element/tasks-backlog.ts`
  - `packages/apps/tasks/src/cardProjection.ts`
  - `packages/formats/md/src/editor/prosemirror-editor.ts`
  - `packages/hosts/local/src/client/apps/app-pane.ts`
  - `stillpointlab/context-manager`: `src/client/apps/tasks/tasksApp.ts`
