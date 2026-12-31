---
column: done
pr: 295
created: 2026-12-19T18:00:00-07:00
tags: [formats, feature, quick-win]
---

# Spec: a copy button on the preview's code blocks

_One of stage 8's small backlog tasks. Jamie, 2026-12-19: "Can we also sneak in the copy button on
code blocks? that would be nice QoL". From the seed
[markdown editor: copy code](../../../../../packages/formats/md/docs/tasks/unassigned/tweaks/copy-code-button.md)._

## High-level goal

A code block in a rendered note has a button that puts its code on the clipboard: the code
alone, with no fences.

## Related context

- Main files: `packages/formats/md/src/preview/copy-code.ts` (new), `md-preview.ts`,
  `preview.scss`.
- Both hosts give `<md-preview>` a renderer that sanitizes, and a sanitizer drops a `<button>`
  (the local host's forbids the tag), so the button cannot come from the renderer.

## Technical requirement

- `<md-preview>` adds the buttons after the renderer's markup is placed and before
  `md-preview-rendered` is sent. Each `<pre>` that holds a `<code>` is wrapped in a
  `div.md-code-block`, which holds the button, so the button stays at the corner while a long
  line scrolls the block.
- A press copies the code's text without the line break the renderer ends a block with, so a
  paste into a terminal runs nothing by itself.
- The clipboard API, and where the page has none the older `document.execCommand('copy')`.
- After a press: a tick and "Copied" for two seconds, or "Could not copy", on the button and in
  a live region.
- The button is named for a screen reader, takes the focus by Tab, shows on hover and on focus,
  always where there is no pointer to hover, and never in print. Colours from the tokens.

## Non-goals

- The editor's rich view, where a code block is edited in place: a button there is a node view
  of ProseMirror's, and is what the seed still holds.
- A copy button on inline code, or on the raw view.
- The block's language shown beside the button.

## Acceptance / completion checklist

- [x] A fenced block and an indented block each have a button; inline code has none.
- [x] The clipboard holds the code without fences or a final line break.
- [x] The outcome shows for two seconds and is said in a live region.
- [x] Works with the local host's sanitizing renderer, light and dark, by pointer and by keyboard.

## As built

Tried by script on the built local host, in Chromium and Firefox, light and dark: the button is
hidden until the pointer is over the block, 28 px square and 4 px in from the block's top right;
a press and Enter each copy; the clipboard, read back in Chromium, held the two lines of the
block and no more; the label returned to "Copy code" after two seconds; no console errors.
Firefox's clipboard was not read back, and Safari was not tried.

Known and left: on a block of one long line the button lies over the line's end while it shows.
