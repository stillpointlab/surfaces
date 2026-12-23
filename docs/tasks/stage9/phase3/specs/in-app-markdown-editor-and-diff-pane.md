---
column: done
created: 2026-12-22T19:23:00-07:00
completed: 2026-12-23
pr: 361
tags: [apps, formats, feature, polish, host-contract]
---

# Spec: in-app Markdown editor, `[Edit | Changes]` diff pane, responsive split layout, and `?card=` URL state

_From the [Stage 9 brief](../../phase1/briefs/in_app_editing_and_git.md), phase 3. Builds on Phase 2
([card-excerpt-and-expandable-selection](../../phase2/specs/card-excerpt-and-expandable-selection.md)).
One PR in `surfaces`._

## High-level goal

Mount `@stillpointlab/md-format`'s `<md-editor>` and `@stillpointlab/code-format`'s `<code-diff>`
directly inside `<spl-tasks-app>` so clicking **`✎ Edit`** (or pressing `Enter`) opens an unlocked,
responsive editor — side-by-side with a resizable divider on wide viewports (`>= 1100px`) and
in-place full view with **`← Back to Stage N`** / **`← Back to Backlog`** on narrow viewports
(`< 1100px`) — backed by `?card=<relPath>` URL state and live board re-projection on Save.

## Related context

- Brief: [Stage 9 — In-app task card editing and PR amendment flow](../../phase1/briefs/in_app_editing_and_git.md)
- Depends on: [Phase 2 spec](../../phase2/specs/card-excerpt-and-expandable-selection.md)
- UI spikes & mockups:
  - [inline-card-editing-ui](../../phase1/spikes/inline-card-editing-ui.md)
  - [card-pinning-backlog-and-grid-navigation](../../phase1/spikes/card-pinning-backlog-and-grid-navigation.md)
  - [card-pinning-backlog-and-grid-navigation-mockup.html](../../phase1/spikes/card-pinning-backlog-and-grid-navigation-mockup.html)
- Main files in `stillpointlab/surfaces`:
  - `packages/apps/tasks/package.json` (dependencies on `@stillpointlab/md-format`, `@stillpointlab/code-format`)
  - `packages/apps/tasks/src/elementOps.ts` (`read-card-file`, `write-card-file`)
  - `packages/apps/tasks/src/pages.ts` (`?card=` query parsing into `TasksPageExtras`)
  - `packages/apps/tasks/src/shell/tasks-app.ts`, `shell.scss`, `tasks-app.test.ts`
  - `packages/apps/tasks/src/shell/card-editor-pane.ts` (new cohesive pane element/controller) + tests
  - `packages/apps/tasks/src/element/task-board.ts`, `tasks-backlog.ts`, `board.scss`, `backlog.scss`
    (retire legacy `.tracked-preview` modal)
  - `packages/apps/tasks/dev/host.ts`, `dev/shell.ts` (wire dev workshop for full local testing)

## Technical requirement

### 1. Card document host ops (`elementOps.ts`)

- Define two explicit, path-scoped card document ops in `TaskBoardOps` (keeping `read-file` intact
  for backwards compatibility where needed):
  ```ts
  'read-card-file': {
    op: { path: string };
    reply: { content: string; baseContent?: string | null };
  };
  'write-card-file': {
    op: { path: string; content: string };
    reply: { card: SharedTaskCard };
  };
  ```
  - `content` is the editable Markdown (draft → latest version → upstream blob).
  - `baseContent` is the synced upstream/base Markdown for the **`Changes`** diff tab (omitted or
    `null` when the file is new/upstream-less or identical).
  - `write-card-file` saves the card's full Markdown (frontmatter + body) through the host and
    returns the re-projected `SharedTaskCard`.
- Add `'write-card-file'` to `READS_THE_BOARD_AGAIN` in `tasks-app.ts` so saving immediately updates
  the card's title, excerpt, column placement, tags, blocked status, dirty indicator, and top-bar
  **Check in** count.

### 2. In-app editor pane (`card-editor-pane.ts`, `tasks-app.ts`, `shell.scss`)

- Listen for `edit-card` (`{ path }`) inside `<spl-tasks-app>` and open the card document pane
  (replacing the old `open-card` host redirect and removing the legacy `.tracked-preview` `<pre>`
  modal from `task-board.ts` and `tasks-backlog.ts`).
- **Header chrome (clean, no "Unlocked…" banner):**
  - Left: **`← Back to Stage N`** / **`← Back to Backlog`** in in-place mode OR **`✕ Close`** in
    side-by-side mode; kind badge; card title + `● Unsaved` badge when dirty; card repo path in
    muted monospace.
  - Right: segmented **`[Edit | Changes]`** switch (`Changes` disabled when `content === baseContent`
    and no unsaved edits exist), primary **`Save`** button (disabled when clean; `⌘S` / `Ctrl+S`
    bound), and optional **`⤢` / `⤡`** full-width toggle on wide viewports (`>= 1100px`).
- **`Edit` tab:** Mounts `<md-editor>` (`@stillpointlab/md-format/editor`) directly — WYSIWYG
  ProseMirror + Raw Markdown toggle + collapsible YAML frontmatter chip, editable with zero lock
  barriers. Saving malformed frontmatter or an unknown `column:` is allowed (re-projecting into the
  board's existing needs-attention strip rather than hard-blocking Save).
- **`Changes` tab:** Mounts `<code-diff language="markdown">` (`@stillpointlab/code-format/diff`)
  comparing `left = baseContent ?? ''` against `right = currentContent`.
- **Full Stage Matrix & `/backlog` parity:** Clicking the header **Edit** icon (or pressing `Enter`)
  on either the Stage Matrix or `/backlog` opens the exact same editor pane — side-by-side with the
  resizable vertical divider at `>= 1100px`, and in-place full view (`← Back to Stage N` /
  `← Back to Backlog`) below `1100px`.
- **Lazy full content for resized pinned cards:** When a pinned card is dragged taller than its
  default 2-line excerpt (or restored at a custom height from `localStorage`), `<spl-tasks-app>`
  answers its `card-content-request` via `read-card-file` (cached per path/revision and refreshed on
  Save) so the resized pinned card displays rich formatted Markdown (headings, paragraphs, lists)
  without bloating initial board state payloads.
- **Unsaved-changes guard:** Attempting to close the editor, switch to another card, switch tabs, or
  navigate away with unsaved edits opens a `<modal-dialog>` offering **Keep editing**, **Discard
  changes**, and **Save & continue**.

### 3. Responsive layout (`1100px` breakpoint) & resizable divider

- **Wide viewports (`>= 1100px`, unless user clicked `⤢` expand):**
  - Renders the board pane and editor pane **side-by-side** with a draggable vertical splitter handle
    (`role="separator"`, `aria-orientation="vertical"`, pointer-capture drag clamped between `28%`
    and `72%`, double-click resets to default `54%` / `46%`).
  - Keep `spl-tasks-app` horizontal layout usable on wide monitors without horizontal overflow.
- **Narrow viewports (`< 1100px`, or when expanded):**
  - Automatically switches to **in-place full view** — hides the board pane and Stage/Phase header
    strip so the editor fills the app surface cleanly (never stacking below the board).
  - Returning via **`← Back to Stage N`** / **`← Back to Backlog`** (or `Escape` when clean)
    restores the exact Stage, Phase filter, Tag filter, and selected card.

### 4. URL query state & browser Back (`pages.ts`, `tasks-app.ts`)

- Parse optional `?card=<relPath>` on `/stage/:stage`, `/backlog`, and `?path=` routes in
  `pages.ts` (`extras.openCardPath?: string | null`).
- Opening a card pushes a history entry (via the shell's `navigate` event / host URL update) adding
  `?card=<relPath>` while preserving existing query params (`?phase=`). Closing removes `?card=`.
- Browser **Back** closes the open editor cleanly (respecting the unsaved guard or returning to the
  board state); reloading the page while `?card=<relPath>` is present re-opens that card directly in
  the editor (and selects it on the board).

## Non-goals

- Implementing `read-card-file` / `write-card-file` in Local Runner server or Context Manager server
  (Phases 4 and 6).
- Per-card **`↑ Push to PR #N`** button or PR conflict resolution strip (Phase 5).

## Acceptance / completion checklist

- [x] `<spl-tasks-app>` mounts `<md-editor>` and `<code-diff>` with `[Edit | Changes]`, `Save`
      (`⌘S` / `Ctrl+S`), and unsaved-changes `<modal-dialog>` guard.
- [x] Layout switches automatically between side-by-side with resizable divider (`>= 1100px`) and
      in-place full view (`< 1100px`, `← Back to …`); never stacks underneath.
- [x] `?card=<relPath>` syncs with open/close, browser Back, and reload while preserving Stage,
      Phase filter, Tag filter, and selected card.
- [x] Legacy `.tracked-preview` modal and styles are removed from `task-board.ts` /
      `tasks-backlog.ts`.
- [x] Saving updates the card and board summary live in the dev workshop (`packages/apps/tasks/dev`)
      and in unit tests (`card-editor-pane.test.ts`, `tasks-app.test.ts`, `pages.test.ts`).
- [x] `npm run check` passes across `surfaces`.
