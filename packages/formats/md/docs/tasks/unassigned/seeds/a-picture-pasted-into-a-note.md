---
created: 2026-12-20T00:50:00-07:00
tags: [formats, md, hosts]
---

# A picture pasted into a note being written

A screenshot pasted while a note's editor has the focus does not become a picture in the note.
A paste of files is taken by the local host only while the focus is in the tree
([a file brought into the folder](../../../../../../../docs/tasks/stage7/phase3/specs/a-file-brought-into-the-folder.md),
its third ruling: a paste in an editor is the editor's), and the md editor has nothing that takes
one: it refuses a drop of files, and what it does with a pasted picture was not tried. To put a
picture in a note, a person brings the file into the folder and then types its address.

That spec left this to the seed
[a picture beside a note, in the editor](../../../../../../../docs/tasks/stage8/phase7/seeds/a-picture-beside-a-note-in-the-editor.md).
That seed was built on 2026-12-20 as what its own words asked for: the editor shows a picture
that is already beside the note. The paste was not built, so it is kept here.

What follows is the claude agent's reading, not a design Jamie has agreed.

## What it would take

- The editor would hand the pasted bytes to its host and be told the address to write, since
  the host is what writes files. The editor already asks its host two things by event
  (`link-follow`, `image-resolve`); this would be a third, and the first with an answer that
  waits on a write.
- The host would choose where the file goes and what it is called: beside the note, or in a
  folder the note's project keeps for pictures. Jamie's call.
- The written address would be relative to the note, and the picture would show at once, by
  the `image-resolve` answer the local host already gives.
- An undo of the paste in the editor would leave the file in the folder. Whether the host's own
  Undo should take it away is part of the design.
