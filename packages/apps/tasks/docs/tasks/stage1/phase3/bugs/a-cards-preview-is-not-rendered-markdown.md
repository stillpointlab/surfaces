---
column: done
created: 2026-12-30T21:30:00-07:00
tags: [apps, formats, polish, code]
---

# A card's preview is not rendered Markdown

A card whose first paragraph is in italics over more than one line shows the opening `_` in its
preview. Seen in the local host on the
[stage 9 phase 3 spec](../../../../../../../../docs/tasks/stage9/phase3/specs/in-app-markdown-editor-and-diff-pane.md):
"\_From the Stage 9 brief, phase 3. Builds on Phase 2 (card-excerpt-and-expandable-...".

Jamie, 2026-12-30: "I think there is a janky formatter attempting to show markdown in the preview
space - we might want to do. a full markdown render in there and simply use a stylesheet that works in
that small space".

## What is there (read in the code)

There are two hand-written formatters, and neither is the Markdown format's renderer:

- **The short preview:** `extractCardExcerpt` in `packages/apps/tasks/src/cardProjection.ts` strips
  Markdown with regular expressions, one line at a time. Markers that open on one line and close on
  another are left in.
- **The pinned, resized preview:** `renderFormattedBody` in
  `packages/apps/tasks/src/element/card-expansion.ts` knows headings, bullets and paragraphs. Inline
  marks and links show as source, each line is its own paragraph, and code blocks and quotes are left
  out.

## Direction

Render both with `@stillpointlab/md-format`, under a stylesheet made for the small space.

To settle in the spec:

- The renderer's own output is not sanitized. Each host sanitizes what it shows, so the preview has to
  go through the host's renderer.
- The short preview is made in the core as about 200 characters of plain text, so it needs a source
  the renderer can take: the start of the body cut at a block, or the whole body clamped by the
  stylesheet.
- What a link inside a preview does, when a click on the card already opens and closes it.

Medium: a short spec, and Context Manager's side with it.

## Fixed (2026-12-30, phase 3)

Both previews are drawn by `<md-preview>`, in a compact style made for them. What was chosen is in
[the spec](../specs/a-cards-preview-in-markdown.md). The card above now shows its first paragraph in
italics, tried in the local host.

Context Manager shows the plain excerpt, as before, until it installs its renderer ahead of the board (in
the [follow-ups](../../phase5/followups/stage1-followups.md)).
