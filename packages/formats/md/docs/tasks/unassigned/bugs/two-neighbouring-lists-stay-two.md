---
created: 2026-12-21T14:40:00-07:00
tags: [formats, code, polish]
---

# Two neighbouring lists stay two

Finding MD-H3 of the review [a save without an edit](../../../../../../../docs/tasks/stage8/phase7/reviews/a-save-without-an-edit.md). First of the md editor's open findings in the order Jamie agreed
on 2026-12-21: this and
[a heading in a list item](a-heading-in-a-list-item-stays-in-the-list.md), then
[the gap after an edited block](the-gap-after-an-edited-block.md), then the block's own spelling
([a save keeps the rest of the file](../seeds/a-save-keeps-the-file.md)).

## What happens

A `-` list, a blank line, then a `*` list. Markdown reads two lists, because the marker
changed. Type a letter in the second:

- it is written with `-`, so the two now read as one loose list;
- the check that guards the kept text then fails, and the whole document is written the old way,
  every block respelled, as before
  [#111](https://github.com/stillpointlab/surfaces/pull/111).

The same for a `1.` list beside a `1)` list.

## Two things to settle

- **The lists.** An edited list keeps the marker it had (`*`, `+`, `1)`), at least where a
  neighbour needs it to stay apart.
- **The fallback.** When the kept text cannot be trusted, the whole file is respelled. That is
  safe and it is the largest change a save can make. Whether it can fall back for the one block
  alone is the question.

## Its test

The case marked `known` with `MD-H3` in `packages/formats/md/src/editor/save-keeps-the-file.test.ts`.
