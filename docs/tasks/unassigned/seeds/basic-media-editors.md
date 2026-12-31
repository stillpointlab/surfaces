---
created: 2026-11-25T13:40:00-07:00
tags: [formats, feature, host-contract]
---

# Very basic media editors

Jamie, 2026-11-25, at stage 6's opening, on what follows the previews: "very basic editors for
image/video/audio might actually come first so I can do extremely basic media manipulation". A
candidate for stage 7, before or beside the [media manager](media-manager.md).

What the pool already holds:

- [Image editor (basic)](../../stage7/phase1/seeds/image-editor-basic.md): import, crop, resize, rotate and flip, and a
  source view for SVG.
- [Video editor](../../../../packages/formats/video/docs/tasks/unassigned/seeds/video-editor.md): a title and no more.
- Nothing for audio. The [dictation editor](../../../../packages/formats/audio/docs/tasks/unassigned/seeds/dictation-editor.md) records; it does not edit.
- For a PDF: [a drawn signature](../../../../packages/formats/pdf/docs/tasks/unassigned/seeds/a-drawn-signature-on-a-pdf.md), decided (Jamie, 2026-11-27) and
  placed in a PDF editor, after the image editor and sound and film (Jamie, 2026-12-03).
  Context Manager, end to end with bytes on images, comes before sound and film (the brief,
  answer 6).

What stands in the way today, in both hosts' shared parts:

- **An editor of bytes reads in ranges too** (Jamie, 2026-11-27, on Context Manager's adoption of
  the previews: "we should extend the preview and edit interfaces for the range request"). A
  preview gets its ranges from the URL it is given; an editor has no such contract yet.
- **The storage port carries text.** `get` refuses a file that is not UTF-8 or is over 2 MiB, and
  `put` writes text. An editor that saves an image, a clip or a sound needs a way to write bytes.
- **Undo cannot keep such a file.** The local host's journal keeps the text of what it replaces
  or deletes; for a file that is not text it asks first and the step cannot be undone.
- **A format that `needs: 'url'` is given a URL and nothing to write with.** Its descriptor has
  no editor entry today.

The [spike on writing bytes](../../stage6/phase6/spikes/writing-bytes-through-the-storage-port.md)
was run at stage 6's close and ruled on, 2026-12-03: a raw `PUT` of one file, the raw route's
validator as its version, the read by the URL, an editor's contract for bytes, and the image
editor first.

Stage 7 opened on this on 2026-12-03, the image editor first: the
[brief](../../stage7/phase1/briefs/basic_media_editors.md).

Stage 7 closed on 2026-12-19 with the image editor built
([spec](../../stage7/phase4/specs/the-image-editor.md)) and, in the local host, the four things
above no longer in the way: [the bytes write](../../stage7/phase2/specs/the-bytes-write.md),
[the journal that keeps bytes](../../stage7/phase2/specs/the-journal-keeps-bytes-by-link.md) and
[the bytes editor's contract](../../stage7/phase3/specs/the-bytes-editor-contract.md).

What the seed still holds: Context Manager end to end with bytes on images, which the brief's
sixth answer puts before any other editor of bytes, and then sound and film. Back in the pool on
2026-12-19.
