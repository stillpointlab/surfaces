---
created: 2026-12-21T14:40:00-07:00
tags: [formats, code, polish]
---

# A heading in a list item stays in the list

Finding MD-H6 of the review [a save without an edit](../../../../../../../docs/tasks/stage8/phase7/reviews/a-save-without-an-edit.md). With
[two neighbouring lists](two-neighbouring-lists-stay-two.md), first in the order Jamie agreed on
2026-12-21.

## What happens

`- # Title` is a list item that holds a heading. Type a letter elsewhere in that list and it is
written as an empty item with a heading below it, which reads back as a list, a heading and a
second list. The file says something else.

## What it needs

The serializer writes a heading that is the first thing in a list item on the item's own line,
after the marker. Whether the editor's document lets a heading sit there after other edits (a
second paragraph added to the item, the item split) was not looked at.

## Its test

The case marked `known` with `MD-H6` in `packages/formats/md/src/editor/save-keeps-the-file.test.ts`.
