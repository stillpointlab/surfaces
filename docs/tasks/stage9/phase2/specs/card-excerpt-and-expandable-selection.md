---
column: todo
created: 2026-12-22T19:22:00-07:00
tags: [apps, feature, polish, code]
---

# Spec: card excerpt projection, expandable single-click selection, and 2D keyboard navigation

_From the [Stage 9 brief](../../phase1/briefs/in_app_editing_and_git.md), phase 2. Pure `surfaces`
work (no host changes yet; the `✎ Edit` button wires to a new `edit-card` event consumed in Phase
3). One PR in `surfaces`._

## High-level goal

Upgrade task cards in both `<spl-task-board>` (Unified Sheet Matrix) and `<spl-tasks-backlog>` so a
single click selects and expands a card vertically in place — showing its unwrapped full title, a
2-line body excerpt with bold headings, status pills, tags, and a single footer **`✎ Edit`** button
— while dropping double-click and introducing spatial 2D keyboard navigation.

## Related context

- Brief: [Stage 9 — In-app task card editing and PR amendment flow](../../phase1/briefs/in_app_editing_and_git.md)
- UI spike & mockup:
  - [inline-card-editing-ui](../../phase1/spikes/inline-card-editing-ui.md)
  - [inline-card-editing-ui-mockup.html](../../phase1/spikes/inline-card-editing-ui-mockup.html)
- Main files in `stillpointlab/surfaces`:
  - `packages/apps/tasks/src/types.ts` (`SharedTaskCard`, `SharedTaskExcerptSegment`)
  - `packages/apps/tasks/src/cardProjection.ts` + `cardProjection.test.ts`
  - `packages/apps/tasks/src/projection.ts` + `projection.test.ts`
  - `packages/apps/tasks/src/element/task-board.ts`, `board.scss`, `task-board.test.ts`
  - `packages/apps/tasks/src/element/tasks-backlog.ts`, `backlog.scss`, `tasks-backlog.test.ts`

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

### 2. Single-click selection & inline expansion (`task-board.ts`, `tasks-backlog.ts`, SCSS)

- **Selection gesture:**
  - Single-click on a card row (when not dragging and not clicking an interactive button inside the
    card) toggles `selectedPath` (clicking a different card moves selection; clicking the already
    selected card collapses it).
  - **Allow selecting tracked cards too** (previously `task-board.ts` excluded `!card.tracked` from
    selection and redirected tracked clicks to `tracked-preview`).
  - **Remove double-click handling** (`lastSelectPath` / `lastSelectAt` synthetic dblclick logic in
    both `task-board.ts` and `tasks-backlog.ts`).
- **Expanded card layout (both Sheet Matrix cells and Backlog rows):**
  - Keeps the card's left kind accent stripe (`data-kind-index`), adds a clear selected highlight
    (`--spl-primary-color` outline and subtle tinted surface using `--spl-*` tokens).
  - **Header row:** full **unwrapped** title (no `text-overflow: ellipsis` while selected), existing
    status badges, and `⋯` menu trigger — **no duplicate edit icon in the header row**.
  - **Expanded detail region (indented cleanly below the title):**
    1. **2-line excerpt** (`-webkit-line-clamp: 2`, rendering `{ bold: true }` segments in
       `<strong>` via `html` templates) when `card.excerpt?.length` is non-empty.
    2. **Compact metadata row:** kind label pill, sync/draft state pill, blocked reason pill (when
       set), completed date pill (when set), and **tag chips** (when `card.tags?.length` is
       non-empty). **Do not show the file path** inside the expanded card.
    3. **Footer action bar:** single right-aligned primary **`✎ Edit`** button (no separate
       `Preview` button). Clicking **`✎ Edit`** dispatches a bubbling, composed `edit-card` event
       with `{ path: card.path }` (the `⋯` menu also adds **`Edit document`** at the top, replacing
       any legacy preview-only wording).
- **Drag-and-drop safety:** Pointer drag (`enablePointerDrag`) must continue working on both
  collapsed and expanded cards without accidentally toggling selection on drag release.
- **No helper text:** Do not add on-screen gesture or keyboard shortcut hint text.

### 3. Spatial 2D keyboard navigation (`task-board.ts`, `tasks-backlog.ts`)

- On `<spl-task-board>` (Sheet Matrix), ignore keystrokes when focus is inside an `INPUT`,
  `TEXTAREA`, `SELECT`, or `[contenteditable]`, or when a modal dialog is open:
  - **`ArrowDown` / `ArrowUp`:** Stay in the **same column** across all visible phases (top-to-bottom
    order of rendered cards in that column), clamping at the ends and scrolling the newly selected
    card into view (`scrollIntoView({ block: 'nearest' })`). If nothing is selected yet, select the
    first card in the first non-empty column of the first visible phase.
  - **`ArrowRight` / `ArrowLeft`:** Stay within the **same phase** and move to the **top card of the
    next/previous non-empty column** in that phase (skipping empty columns; staying put if none
    exist in that direction).
  - **`Enter`:** When a card is selected, dispatch `edit-card` (`{ path: selectedPath }`).
  - **`Escape`:** Collapse the currently selected card (when no dialog or pointer drag is active).
- On `<spl-tasks-backlog>` (1D ordered list):
  - **`ArrowDown` / `ArrowUp`** moves selection up/down the visible backlog rows; **`Enter`**
    dispatches `edit-card`; **`Escape`** collapses selection.

## Non-goals

- Mounting `<md-editor>` or `<code-diff>` inside `<spl-tasks-app>` (Phase 3).
- Host-side unlocked card write endpoints (Phases 4 & 6).
- Removing the legacy `.tracked-preview` modal until Phase 3 wires `edit-card` end-to-end (keep a
  temporary fallback in Phase 2 or handle `edit-card` cleanly without breaking existing host tests).

## Acceptance / completion checklist

- [ ] `parseCardProjection` projects `excerpt` with bold heading segments capped at ~200 chars,
      skipping frontmatter and fenced code blocks, covered by unit tests in `cardProjection.test.ts`.
- [ ] Single-clicking any card (tracked or linked) on Stage Matrix or Backlog expands it in place
      with unwrapped title, 2-line excerpt, status pills, tags (no file path), and a single footer
      `✎ Edit` button; no duplicate header icon, no double-click, no help text.
- [ ] Drag-and-drop still works cleanly across columns, phases, collapsed empty phase rows, and
      Backlog reordering without spuriously toggling selection.
- [ ] Spatial 2D keyboard navigation (`↑`/`↓` same column across phases, `←`/`→` top card of
      adjacent column within same phase, `Enter` → `edit-card`, `Escape` → deselect) works on Stage
      Matrix and Backlog, covered by unit tests.
- [ ] All styles use `--spl-*` tokens; `npm run check` passes across `surfaces`.
