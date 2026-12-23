---
column: done
created: 2026-12-22T19:22:00-07:00
completed: 2026-12-23
pr: 359
tags: [apps, feature, polish, code]
---

# Spec: card excerpt projection, expandable selection, pinning, and 2D grid keyboard navigation

_From the [Stage 9 brief](../../phase1/briefs/in_app_editing_and_git.md), phase 2. Pure `surfaces`
work (no host changes yet; the header Edit icon dispatches `edit-card` consumed in Phase 3). One PR
in `surfaces`._

## High-level goal

Upgrade task cards in both `<spl-task-board>` (Unified Sheet Matrix) and `<spl-tasks-backlog>` so a
single click selects and expands a card vertically in place — showing its unwrapped full title, a
2-line bold-heading excerpt, status pills, tags, and compact header **Edit** + **Pin** icons — while
supporting persistent card pinning with a bottom-border vertical drag handle, spreadsheet-style 2D
keyboard navigation (including empty cells and `Shift+↑`/`Shift+↓` phase jumps), and a top-bar `⋯`
→ **`Keyboard shortcuts…`** modal.

## Related context

- Brief: [Stage 9 — In-app task card editing and PR amendment flow](../../phase1/briefs/in_app_editing_and_git.md)
- UI spikes & mockups:
  - [inline-card-editing-ui](../../phase1/spikes/inline-card-editing-ui.md)
  - [card-pinning-backlog-and-grid-navigation](../../phase1/spikes/card-pinning-backlog-and-grid-navigation.md)
  - [card-pinning-backlog-and-grid-navigation-mockup.html](../../phase1/spikes/card-pinning-backlog-and-grid-navigation-mockup.html)
- Main files in `stillpointlab/surfaces`:
  - `packages/apps/tasks/src/types.ts` (`SharedTaskCard`, `SharedTaskExcerptSegment`)
  - `packages/apps/tasks/src/cardProjection.ts` + `cardProjection.test.ts`
  - `packages/apps/tasks/src/projection.ts` + `projection.test.ts`
  - `packages/apps/tasks/src/element/task-board.ts`, `board.scss`, `task-board.test.ts`
  - `packages/apps/tasks/src/element/tasks-backlog.ts`, `backlog.scss`, `tasks-backlog.test.ts`
  - `packages/apps/tasks/src/shell/tasks-app.ts`, `shell.scss`, `tasks-app.test.ts` (top-bar `⋯` menu
    - `Keyboard shortcuts…` modal + `Unpin all cards`)

## Technical requirement

### 1. Card excerpt projection (`types.ts`, `cardProjection.ts`, `projection.ts`)

- Define a structured, markup-free excerpt type on `SharedTaskCard` (keeping `common-format/html`
  safe with zero `innerHTML`):
  ```ts
  export interface SharedTaskExcerptSegment {
    text: string;
    bold?: true;
  }
  ```
  Add `excerpt?: SharedTaskExcerptSegment[]` to `CardProjection` and `SharedTaskCard`.
- In `parseCardProjection(content, frontmatterKey)`:
  - Read the Markdown body returned by `parseFrontmatter(content)`.
  - Skip fenced code blocks (` ``` ` / `~~~`), blockquotes starting with template guidance (`>`),
    HTML comments, and blank lines.
  - Preserve Markdown ATX headings (`#`–`######`, skipping the first H1 when it merely duplicates the
    card title) as `{ text, bold: true }` segments so headings stand out inside the 2-line excerpt.
  - Strip inline Markdown formatting (bold/italic markers, inline code backticks, and Markdown links
    reduced to their label text) from body lines into plain text segments, joining lines with a
    single space and capping total character length at **~200 characters** (trimming cleanly at a
    word boundary with `…` when truncated).
  - Omit `excerpt` when the body yields no visible text.
- Pass `excerpt` through in `projection.ts` wherever `SharedTaskCard` is assembled (stage phases,
  single-phase boards, and backlog pool). Because `CardProjection` is cached by blob SHA in hosts,
  excerpt extraction adds zero per-render work on cached blobs.

### 2. Single-click selection & compact inline expansion (`task-board.ts`, `tasks-backlog.ts`, SCSS)

- **Selection gesture:**
  - Single-click on a card row (when not dragging and not clicking an interactive button inside the
    card) toggles `selectedPath` (clicking a different card moves selection; clicking the already
    selected card collapses it unless pinned).
  - **Allow selecting tracked cards too** (previously `task-board.ts` excluded `!card.tracked` from
    selection and redirected tracked clicks to `tracked-preview`).
  - **Remove double-click handling** (`lastSelectPath` / `lastSelectAt` synthetic dblclick logic in
    both `task-board.ts` and `tasks-backlog.ts`).
- **Expanded card layout (identical density on Sheet Matrix cells and Backlog rows):**
  - Expanded whenever the card is **selected OR pinned**.
  - Keeps the card's left kind accent stripe (`data-kind-index`). Selected cards carry the primary
    selection outline + tinted background; pinned-but-unselected cards stay open with a quieter
    pinned surface so active selection stays unmistakable.
  - **Header row (when expanded):** full **unwrapped** title (no ellipsis), existing status badges,
    Backlog priority `↑`/`↓` buttons (on `/backlog`), a crisp SVG **Edit** icon button (dispatching
    bubbling, composed `edit-card` with `{ path: card.path }`), a crisp SVG **Pin** toggle icon
    button, and the `⋯` menu trigger.
  - **Expanded detail region (compact — no footer bar!):**
    1. **2-line excerpt** (`-webkit-line-clamp: 2`, rendering `{ bold: true }` segments in
       `<strong>` via `html` templates) when `card.excerpt?.length` is non-empty (replaced by a
       vertically scrollable content region when a pinned card is dragged taller).
    2. **Compact metadata row:** kind label pill, sync/draft state pill, blocked reason pill (when
       set), completed date pill (when set), and **tag chips** (when `card.tags?.length` is
       non-empty). **Do not show the file path** and **do not render a bottom footer bar** below the
       tags.
  - The card `⋯` menu also includes **`Edit document`** and **`Pin card open` / `Unpin card`**.
- **Drag-and-drop safety:** Pointer drag (`enablePointerDrag`) must continue working on collapsed,
  selected, and pinned cards without accidentally toggling selection or fighting the bottom-edge
  resize handle.
- **No on-screen help text:** Do not add inline gesture or keyboard shortcut hint text to headers.

### 3. Persistent card pinning & bottom-border vertical drag resize (`task-board.ts`, `tasks-backlog.ts`)

- **Pin state & persistence:**
  - Persist pinned card paths (`Set<string>`) and per-card custom heights (`Record<string, number>`)
    in `localStorage` scoped by `storage-key` (the Tasks instance base), surviving page refresh on
    both Stage Matrix and Backlog views.
  - **Unpin behavior:** Clicking **Pin** to unpin collapses the card **immediately** if it is not
    currently selected; if it is currently selected, it stays expanded until selection moves away.
  - Expose an `unpinAll()` method (invoked from the top-bar `⋯` menu's **`Unpin all cards`** item).
- **Bottom-border vertical resize handle (pinned cards only):**
  - Render a compact horizontal grip (`cursor: ns-resize`, `touch-action: none`) along the bottom
    edge of every **pinned** card (pointer-capture drag, stopping propagation so `enablePointerDrag`
    never starts a card move).
  - Dragging downward increases the card's content area height (clamped cleanly, e.g. `48px`–`420px`)
    and removes the 2-line clamp to reveal progressively more task content inside a vertically
    scrollable container.
  - Dragging back to minimum height or double-clicking the resize handle snaps back to the compact
    2-line excerpt and clears the stored custom height.
  - Emit a bubbling `card-content-request` (`{ path }`) event (or call `read-card-file` once wired
    in Phase 3) whenever a pinned card enters custom-height mode so full Markdown content loads on
    demand without bloating initial board payloads; degrade cleanly to the excerpt when unavailable.

### 4. Spreadsheet-style 2D keyboard navigation & `Keyboard shortcuts…` modal

- Ignore keystrokes when focus is inside an `INPUT`, `TEXTAREA`, `SELECT`, or `[contenteditable]`,
  or when a `<modal-dialog>` is open.
- **On `<spl-task-board>` (Sheet Matrix):**
  - Selection state tracks either a **card** (`selectedPath`) OR an **empty cell**
    (`selectedEmptyCell: { phase: number; columnId: string }`, highlighted cleanly on the empty
    `<td>`; clicking an empty `<td>` can also focus it).
  - **`ArrowDown`:** If on a card with another card below it in the same `(phase, column)` cell,
    move to that card. Otherwise move to `(nextPhase, sameColumn)`: select its **first card**, or
    select its **empty cell** if that cell has no cards (pressing `ArrowDown` again continues to
    the following phase).
  - **`ArrowUp`:** Symmetric mirror — previous card in the same cell, else `(prevPhase, sameColumn)`
    selecting its **last card** or its **empty cell**.
  - **`Shift + ArrowDown` / `Shift + ArrowUp`:** Skip remaining cards in the current cell and jump
    directly to the **first card (or empty cell)** of `(nextPhase, sameColumn)` /
    `(prevPhase, sameColumn)`.
  - **`ArrowRight` / `ArrowLeft`:** Stay in the **same phase** and move to `(samePhase, col ± 1)`,
    selecting its **first card** or its **empty cell**.
  - **`Enter`:** When a **card** is selected, dispatch `edit-card` (`{ path }`); when an **empty
    cell** is selected, do nothing.
  - **`Escape`:** Clear card or empty-cell selection (pinned cards remain open).
- **On `<spl-tasks-backlog>` (1D ordered list):**
  - **`ArrowDown` / `ArrowUp`** moves selection up/down visible backlog rows; **`Enter`**
    dispatches `edit-card`; **`Escape`** clears selection.
- **Top-bar `⋯` menu & `Keyboard shortcuts…` modal (`tasks-app.ts`):**
  - Add a `⋯` button in `.tasks-topbar-actions` (next to **Settings**) opening a menu via
    `open-options-menu` with **`Keyboard shortcuts…`** and **`Unpin all cards`**.
  - **`Keyboard shortcuts…`** opens a `<modal-dialog>` table listing `↑`/`↓`,
    `Shift + ↓`/`Shift + ↑`, `←`/`→`, `Enter`, `⌘S`/`Ctrl+S`, and `Esc`.

## Non-goals

- Mounting `<md-editor>` or `<code-diff>` inside `<spl-tasks-app>` and wiring lazy full-body fetch
  via `read-card-file` (Phase 3).
- Host-side unlocked card write endpoints (Phases 4 & 6).

## Acceptance / completion checklist

- [x] `parseCardProjection` projects `excerpt` with bold heading segments capped at ~200 chars,
      skipping frontmatter and fenced code blocks, covered by unit tests in `cardProjection.test.ts`.
- [x] Single-clicking any card (tracked or linked) on Stage Matrix or Backlog expands it in place
      with unwrapped title, 2-line bold-heading excerpt, status pills, tags, and compact header
      SVG **Edit** + **Pin** icons (no footer bar, no file path, no double-click, no inline help
      text).
- [x] Pinning persists in `localStorage` across refresh on Stage Matrix and Backlog; unpinning
      collapses immediately unless selected; bottom-border drag on pinned cards resizes smoothly
      (with double-click reset and `localStorage` persistence) without interfering with card drag.
- [x] Spreadsheet-style 2D keyboard navigation (`↑`/`↓`, `Shift+↓`/`Shift+↑`, `←`/`→`, empty-cell
      selection with `Enter` no-op, `Escape` deselect) works on Stage Matrix and Backlog, covered
      by unit tests.
- [x] Top-bar `⋯` menu opens the **`Keyboard shortcuts…`** modal and **`Unpin all cards`**.
- [x] All styles use `--spl-*` tokens; `npm run check` passes across `surfaces`.
