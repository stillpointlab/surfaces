---
column: done
pr: 247
completed: 2026-12-08
title: 'Image editor (basic)'
tags: [feature, formats]
created: 2026-08-11T22:06:12-07:00
---

- import
- crop, resize, rotate/flip
- a source view for SVG, which is text, under the raw view convention. Image has no raw view
  today (stage 1 follow-ups, phase 5). Jamie, 2026-11-25: it goes with the image editor, not
  with stage 6's previews.
- Moved from Context Manager's backlog pool, 2026-11-10.
- Built in stage 7: crop, resize, rotate and flip in
  [the image editor](../../phase4/specs/the-image-editor.md); the SVG's source view with
  [the pane that edits bytes](../../phase3/specs/the-pane-edits-bytes.md); and import as
  [a file brought into the folder](../../phase3/specs/a-file-brought-into-the-folder.md), which
  Jamie placed in the host and not in the editor.
