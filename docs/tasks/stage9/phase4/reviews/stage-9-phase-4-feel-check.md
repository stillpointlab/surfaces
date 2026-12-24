---
column: done
created: 2026-12-23T13:30:00-07:00
completed: 2026-12-23
pr: 363
tags: [apps, polish]
---

# Review: Stage 9 Phase 4 mid-stage UI feel check (gate to Phase 5)

_Human check-in gate at the close of Phase 4 (Jamie): a quick hands-on pass in Local Runner across
Light and Dark schemes after Phases 2–4
([card-excerpt-and-expandable-selection](../../phase2/specs/card-excerpt-and-expandable-selection.md),
[in-app-markdown-editor-and-diff-pane](../../phase3/specs/in-app-markdown-editor-and-diff-pane.md),
and [local-runner-unlocked-card-editing](../specs/local-runner-unlocked-card-editing.md)) land,
before beginning the Git phases (Phases 5–7)._

## Setup

- [ ] `npm run build` and `npm run serve -- .` (test in both Light and Dark color schemes).
- [ ] Open the Tasks app (`docs/tasks/tasks.yaml`) without clicking **Show files** (app stays
      locked in the explorer tree).

## Checks

- [ ] **Single-click selection & inline expansion (Stage Matrix + `/backlog`):** Single-click a card
      and verify it expands in place with full unwrapped title, 2-line body excerpt (preserving
      Markdown headings in **bold**), status/kind pills, tags, and header `<spl-icon>` **Edit** and
      **Pin** actions next to `⋯` (no footer bar, no file path, no interference with drag-and-drop).
- [ ] **Pinning & bottom-border drag resize (Stage Matrix + `/backlog`):** Pin a card, refresh the
      page to confirm the pin persists, drag its bottom border (`ns-resize`) to reveal formatted task
      Markdown content (lazy-loaded via `read-card-file`), double-click the handle to reset height,
      and unpin to confirm immediate collapse (unless still selected). Test `⋯ → Unpin all cards`.
- [ ] **Spreadsheet-style 2D keyboard navigation & shortcuts modal:** Use `↑`/`↓` within a column
      across phases (landing on empty cells cleanly), `Shift+↓`/`Shift+↑` to leap between phases,
      `←`/`→` across columns, `Enter` on a card to open Edit (no-op on empty cells), and `Escape` to
      close the editor / clear selection. Open top-bar `⋯ → Keyboard shortcuts…` and verify the modal
      in both Light and Dark modes.
- [ ] **Responsive `1100px` split ↔ in-place layout & splitter:** Open Edit on Stage Matrix and
      `/backlog`:
  - At `>= 1100px`: verify side-by-side split, drag the vertical divider (`28%`–`72%`), double-click
    divider to reset (`54%` / `46%`), and toggle full-width expand/collapse (`⤢`/`⤡`).
  - Below `1100px`: verify automatic switch to full in-place view with `← Back to Stage N` /
    `← Back to Backlog` preserving Stage, `?phase=`, tag filter, and selected card on return.
- [ ] **Unlocked card editing, `[Edit | Changes]` diff, Save & Undo (Light + Dark):**
  - Edit in `<md-editor>` (WYSIWYG, Raw toggle, collapsible frontmatter chip), switch to `Changes`
    to verify `<code-diff language="markdown">` diffs against git `HEAD` (and is disabled when clean
    and matching `HEAD`).
  - Save with `⌘S` / `Ctrl+S` (and Save button) without unlocking the app; verify card re-projects
    immediately (title, excerpt, column, tags, dirty state, Check-in count) and Local Runner's
    **Undo** reverts the edit cleanly.
  - Verify the unsaved-changes guard (**Keep editing** / **Discard changes** / **Save & continue**)
    on close, card switch, nav link, and browser Back.
- [ ] **URL state, browser Back, explorer lock & external edits:**
  - Verify `?card=<relPath>` alongside `?phase=<N>` on `#/app/.../stage/<N>` and `/backlog`; confirm
    reload restores the open card and browser Back closes the editor cleanly without losing
    Stage/Backlog context.
  - Verify clicking the same card in the **file explorer tree** still opens `FilePane` read-only
    with the app-lock notice unless "Show files" is clicked.
  - Edit an open card externally on disk: confirm a clean editor syncs smoothly while an editor with
    unsaved changes is never silently clobbered.

## Gate outcome

- PR #363 merged and Phase 4 closed on 2026-12-23 to proceed to Phase 5 (PR-aware `<checkin-review>`
  v2, per-card quick push, and editor conflict resolution UI).
