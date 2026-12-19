---
column: done
created: 2026-12-18T14:45:00-07:00
tags: [feature, apps, polish]
---

# Condensed unified sheet-matrix board UI

Condense the Tasks Stage board into a compact, Google-Sheets-inspired unified table so an entire
multi-phase stage is scannable at a glance.

## Why

Current board cards stack three rows each (title + `⋯`, repeated filename + verbose badges, wrapped
tag chips) inside separated bordered phase boxes with repeated column headers, taking up too much
vertical and horizontal space.

## Settled direction (2026-12-18)

- **Merged Stage + Phase header section:** Combine Stage tabs + Backlog (row 1) and the Phase filter
  - `Filter tags` trigger (row 2) into one compact bordered section — no separate boxes or horizontal
    rule between them.
- **Unified sheet table (no `Phase` column):**
  - One shared column header row at the top (`Todo | In progress | Done` with stage-level counts),
    not repeated per phase.
  - Each phase renders as a full-width `colspan` divider row (`Phase N`, optional `★ current`, card
    count, and tucked `⋯` phase actions) directly above its single columns row inside the same
    continuous table. Empty phases collapse to their divider row alone.
- **Compact 1-line cards:**
  - Kind left accent stripe + short kind badge (`sd`, `sk`, `b`, `sp`, `r`, `t`), truncated title,
    compact status indicators (`●`, `⛔`, `⇅`, `PR` chip), and hover-revealed `⋯` menu.
  - **Hide tags and repeated filenames on cards by default** — surface filename and full tag list on
    hover (tooltip) and in the card detail/edit dialogs.
- **Styling & themes:** Must adopt `surfaces`'s `--spl-*` design tokens and look clean in both light
  and dark modes in both the local host and Context Manager (see the
  [redesign mockup spike](../spikes/tasks-app-redesign-mockup.md)).
