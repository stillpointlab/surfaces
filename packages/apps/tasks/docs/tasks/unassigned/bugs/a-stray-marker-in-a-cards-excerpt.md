---
created: 2026-12-30T21:30:00-07:00
tags: [apps, polish, code]
---

# A stray marker in a card's excerpt

A card whose first paragraph is in italics over more than one line shows the opening `_` in its
excerpt. Seen in the local host on the
[stage 9 phase 3 spec](../../../../../../../docs/tasks/stage9/phase3/specs/in-app-markdown-editor-and-diff-pane.md):
"\_From the Stage 9 brief, phase 3. Builds on Phase 2 (card-excerpt-and-expandable-...".

`extractCardExcerpt` in `packages/apps/tasks/src/cardProjection.ts` strips inline Markdown one line at
a time, so a pair of markers that opens on one line and closes on another is never matched. From the
code, bold, strikethrough, inline code and a link's text broken over two lines have the same fault.

Small. The likely fix is to join a paragraph's lines before stripping them.
