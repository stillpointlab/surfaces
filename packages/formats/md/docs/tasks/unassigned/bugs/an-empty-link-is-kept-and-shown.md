---
created: 2026-12-21T14:40:00-07:00
tags: [formats, code, polish]
---

# An empty link is kept and shown

Finding MD-H5 of the review [a save without an edit](../../../../../../../docs/tasks/stage8/phase7/reviews/a-save-without-an-edit.md). A link with no text, `[](empty.md)`, is deleted from the file
when a letter is typed elsewhere in its block: `Two here [](empty.md) end.` is written
`TwoX here  end.`

## Jamie's ruling (2026-12-21)

Keep it, and show it: "I agree on the recommendation for keeping it and showing a small marker."

He asked first what other editors do. GitHub's renderer writes an anchor with nothing inside
(`<a href="empty.md"></a>`, tried on 2026-12-21), which shows nothing, and its editor is a text
box, so the link stays in the file. Obsidian edits the source too and keeps it; its forum says
an empty link shows nothing in Live Preview until the cursor is on it. Neither deletes it. This
editor was the one that did.

## What it needs

- The editor's document holds a link as a mark on text, and an empty link has no text to mark.
  It needs a node of its own.
- A small marker where the link is: a link icon, the address in its tooltip, and the same way
  to edit or remove it as any link. Showing nothing would leave a link nobody can find.
- A save writes it back as `[](address)`, with its title if it had one.

## Its test

The case marked `known('MD-H5', …)` in `packages/formats/md/src/editor/save-keeps-the-file.test.ts` holds what the editor writes today. The fix turns
it over.
