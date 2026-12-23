---
column: done
created: 2026-12-22T19:54:00-07:00
tags: [apps, feature, polish]
---

> Tech-spike working notes: capture the question, what you find, and where it points — enough that a
> brief can be distilled from it later. Keep it honest about uncertainty; link sources. The
> `column:` frontmatter above drives this file's card on the task board (absent for pooled spikes).

# Spike: card pinning, bottom-edge content resize, Backlog edit parity, and 2D grid keyboard navigation

## Question

Following the initial inline editing UI spike ([inline-card-editing-ui](inline-card-editing-ui.md)),
how should we tighten expanded card density, bring full inline editing parity to `/backlog`, allow
users to pin cards open (and pull them taller to read more content), and make 2D keyboard navigation
behave predictably across sparse columns and multiple phases?

## Findings

### Interactive mockup v2 validated (2026-12-22)

A self-contained interactive prototype capturing all five additions sits beside this spike:
[`card-pinning-backlog-and-grid-navigation-mockup.html`](card-pinning-backlog-and-grid-navigation-mockup.html).

**Settled UI and interaction decisions:**

- **Compact header Edit & Pin icons (remove card footer bar):**
  - Moving **Edit** to a crisp SVG pencil icon in the expanded card header next to the SVG **Pin**
    icon and `⋯` removes the bottom footer bar, eliminating extra vertical whitespace below the tags
    and making expanded/pinned cards substantially more compact.
- **Full `/backlog` edit parity:**
  - Backlog rows support the same single-click expansion (unwrapped full title, bold-heading
    excerpt, status pills, tags, header Edit & Pin icons, plus Backlog priority `↑`/`↓` buttons),
    `↑`/`↓` keyboard navigation, `Enter` to edit, and the exact same responsive editor behavior
    (side-by-side with resizable divider at `>= 1100px`, in-place full view with `← Back to Backlog`
    below `1100px`).
- **Card pinning (Stage Matrix & Backlog):**
  - Clicking the header **Pin** icon pins a card open so it remains expanded even when another card
    is selected or selection is cleared (`Escape`).
  - Pinned cards (when not currently selected) render with a subtle pinned surface and active pin
    icon without stealing the active selection highlight.
  - Pin state persists across browser refresh in `localStorage` (scoped to the board's storage key).
  - Unpinning collapses the card **immediately** unless it is currently selected (if selected, it
    stays open until deselected).
- **Bottom-border drag handle on pinned cards:**
  - Pinned cards expose a subtle horizontal resize grip (`ns-resize`) along their bottom border.
  - Dragging downward increases the card's vertical height and transitions smoothly from the 2-line
    bold-heading excerpt into scrollable formatted task Markdown content (headings, lists,
    paragraphs); dragging back to minimum or double-clicking the grip resets back to the compact
    2-line excerpt.
  - Custom pinned heights persist in `localStorage` alongside pin state.
  - **Payload hygiene:** Keep `SharedTaskCard` lean by projecting only the ~200-char bold-heading
    excerpt on the board payload and lazy-fetching full Markdown via `read-card-file` when a pinned
    card is dragged taller (or restored at a custom height on refresh).
- **Spreadsheet-style 2D grid keyboard navigation (with empty cells):**
  - Selection on the Stage Matrix can rest on either a **card** or an **empty cell** `(phase, col)`
    (visually outlined cleanly; `Enter` is a no-op on an empty cell).
  - **`↓` / `↑`:** Moves card-by-card within a cell, then crosses into the next/previous phase in
    the **same column** — landing on the empty cell when a phase has nothing in that column, and
    continuing to the following phase on the next press.
  - **`Shift + ↓` / `Shift + ↑`:** Skips remaining cards in the current cell and leaps directly to
    the **first item (or empty cell)** of the next/previous phase in the same column.
  - **`←` / `→`:** Moves across columns within the same phase, landing on the top card (or empty
    cell).
- **Top-bar `⋯` menu → `Keyboard shortcuts…` modal:**
  - Adds a compact `⋯` menu in the Tasks top bar containing **`Keyboard shortcuts…`** (opening a
    `<modal-dialog>` listing every board and editor shortcut) and **`Unpin all cards`**.

## Recommendation

Fold all of these refinements directly into Stage 9's brief and Phase 2–4 & Phase 7 specs before
starting Phase 2 implementation.

## References

- Interactive mockup v2:
  [`card-pinning-backlog-and-grid-navigation-mockup.html`](card-pinning-backlog-and-grid-navigation-mockup.html)
- Prior UI spike: [`inline-card-editing-ui.md`](inline-card-editing-ui.md)
- Stage 9 brief: [`in_app_editing_and_git.md`](../briefs/in_app_editing_and_git.md)
- Updated specs:
  - [`card-excerpt-and-expandable-selection.md`](../../phase2/specs/card-excerpt-and-expandable-selection.md)
  - [`in-app-markdown-editor-and-diff-pane.md`](../../phase3/specs/in-app-markdown-editor-and-diff-pane.md)
