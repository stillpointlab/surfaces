---
column: in-progress
created: 2026-12-03T10:30:00-07:00
tags: [formats, common, host-contract, feature, major-feature]
---

> A brief captures the _why_ and the desired outcome before any task breakdown exists. Keep it short
> — one page. Specs derived from it live in the sibling `specs/` folder, built from
> `spec.template.md`. The `column:` frontmatter above drives this file's card on the task board.

# Brief: very basic media editors, the image editor first

_Drafted by the claude agent on 2026-12-03, at stage 7's opening, from Jamie's rulings on the
[spike on writing bytes](../../../stage6/phase6/spikes/writing-bytes-through-the-storage-port.md).
The phases, the constraints marked "proposed" and the open questions are the agent's draft and
wait for his word._

## High-level goal

A person opens a picture in the local host, crops it, resizes it, turns or flips it, and saves
it. To do that a host can write a file that is not text, and a format that is given a URL can
have an editor. Sound and film follow on the same write.

## Background

- At stage 6's opening Jamie named two candidates for stage 7: a
  [media manager](../../../unassigned/seeds/media-manager.md), or
  [very basic media editors](../seeds/basic-media-editors.md) first, "so I can do extremely basic
  media manipulation". On 2026-12-02 and 2026-12-03, ruling on the spike, he chose the editors and
  their order: "for me, image, sound and video are more important. signature seems like it comes
  in pdf editor later", and "yes, image editor first sounds correct".
- The stage opens before stage 6's last steps are done (his validation, the tags, the
  transcript). Jamie, 2026-12-03: "now is probably a good time, before we start on a new stage,
  to update npm outdated in surfaces. we can make that a part of phase 1 of the next phase that we
  can start now. phase 1 then can also contain spikes, briefs and specs for the image editor".
- The seeds this grows from are in [`../seeds/`](../seeds/):
  [very basic media editors](../seeds/basic-media-editors.md) and the
  [basic image editor](../seeds/image-editor-basic.md) (import; crop, resize, rotate and flip; a
  source view for SVG). Left in the pool: the
  [intermediate image editor](../../../unassigned/seeds/image-editor-intermediate.md) (drawing
  and shapes), the [video editor](../../../unassigned/seeds/video-editor.md), which is a title
  and no more, and [a drawn signature on a PDF](../../../unassigned/seeds/a-drawn-signature-on-a-pdf.md).

### What is there today

From the spike, which read and ran the local host at surfaces `1e6bc30`; the files it names did
not change in what is said here up to `ddfb990`.

- **Image is a preview and no more.** Its descriptor `needs: 'url'`, opens `.jpg`, `.jpeg`,
  `.png`, `.gif`, `.webp`, `.avif`, `.bmp` and `.svg`, and names no editor. No format that needs
  a URL names one.
- **The storage port carries text.** `get` refuses a file that is not UTF-8 or is over 2 MiB.
  `put` takes JSON and refuses content that is not a string. Below that check the port already
  writes a `Buffer` to a temporary file and renames it into place.
- **The raw route reads and does not write.** `GET /api/raw/<path>` gives the bytes, answers a
  range, and carries a validator made of the file's size and time. There is no `PUT`.
- **The pane's Edit view is for text.** It decides "unsaved" by comparing text, and when a file a
  URL format shows changes on disk it makes a new element, which for an editor would drop its
  edits without asking.
- **The journal keeps text.** A delete of a file that is not text asks first and cannot be
  undone.
- **Context Manager cannot save bytes.** Its drafts are strings of at most 10 MiB, and its
  [spike on binary goods](https://github.com/stillpointlab/context-manager/pull/1322) is not run.
  What surfaces would ask of it is a comment there.

## Desired outcome

- In the local host a picture has an Edit view. Crop, resize, rotate and flip change what is
  shown; Save writes the file; the tree and the commit dialog show it changed, as they do for any
  file.
- Unsaved edits are guarded as a text file's are: leaving asks first, and a change on disk under
  them raises the banner.
- An SVG has a source view, its text in the code editor.
- A file over the bound, or one the disk has no room for, is refused in words before it is read.
- Deleting a picture in the explorer can be undone.
- `common` has an editor's contract for bytes with a conformance suite, so the next editor of
  bytes is an element and a descriptor entry.

Proposed, in order. Phases 2 to 4 follow the spike's sizes (1,000 to 1,600 lines with tests for
what the editors share; the image editor itself has no estimate yet).

| Phase | What                                                                                                                                                                                                                     |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1     | The dependencies brought up to date; this brief; a spike on the image editor in the page (what each browser reads, changes and writes back); a spike on cutting sound and film in the page; the specs for phases 2 and 3 |
| 2     | The bytes write: a bytes change in `common`'s port and its suite, the local host's port, `PUT /api/raw/<path>` with its bound and its check of free space, the client's `putBytes`; the journal keeps bytes by link      |
| 3     | The editor's contract for bytes in `common` and its conformance suite; a URL format's descriptor may name an editor; the pane's Save, "unsaved" and banner for one                                                       |
| 4     | The image editor: crop, resize, rotate and flip; the source view for SVG                                                                                                                                                 |
| 5     | Sound and film, planned after their spike                                                                                                                                                                                |
| Last  | The close: release review, release walk, Jamie's validation; Context Manager's pin                                                                                                                                       |

## How the stage runs

As [stage 6 ran](../../../stage6/phase1/briefs/media_previews.md): the follow-up log is drained at
each phase's close and a phase carries on at most three entries; one spec is one work package for
a sub-agent in a worktree of its own; the stage's end is for the release review and Jamie's
validation, and what they find is built then. From stage 6's close: threads are closed one at a
time, in Jamie's order.

## Constraints

- **The spike's rulings hold** (its card, "Decided"):
  - one file per request, as a raw `PUT` to the address it is read from; a stream as input may
    come later;
  - the version of a bytes file is the raw route's validator, an opaque string to the pane and
    the editor, so a host may make it of a hash later;
  - an editor reads by the URL a preview is given;
  - 2 GiB at most, enforced;
  - a saved picture is not a step to undo: the editor keeps its own history while the file is
    open, and git has it after a commit;
  - the journal keeps the bytes of what a step deletes by a hard link;
  - no base64 through the text route.
- **Nothing text does changes.** `get` stays text, and the JSON `put` and its bounds stay as they
  are.
- **The page policy is not loosened.** Images already allow `blob:`; a worker comes from the
  host's own origin.
- **Browser tests do not slow CI** (Jamie's standing rule). A file at the bound is sent by hand
  once, not in CI.
- **Proposed: no new dependency for the image editor,** a canvas and the browser's own encoders,
  unless its spike shows a need.

## Open questions

For Jamie. The first spike can answer parts of 3 and 4 with what it sees; the choices are still
his.

1. **What "import" means** in the image editor's seed. Lean: bringing a picture into the folder
   (dropped on the tree, pasted, or picked), which is the explorer's work and a create through
   the bytes write. A small spec of its own once the write exists, not part of the editor.
2. **Save over the file, or a copy beside it.** A save is not undone, and for a picture git does
   not track nothing else brings the original back. Lean: Save writes over the file, as a text
   editor's does, and "Save a copy" writes beside it; the signature will need the second.
3. **What it writes.** Lean: the format it opened, where the browser can write that format. For
   a format it can show and not write (to be seen in the spike; AVIF, BMP and GIF are the likely
   ones), the Edit view offers a copy as PNG and no save over the file. A moving picture (a GIF,
   an animated WebP) is not edited in a first version.
4. **A JPEG loses a little at every save,** and a canvas drops what a camera wrote beside the
   picture (its settings, the place, the colour profile). Lean: accepted and said in the README,
   with the quality fixed high; the spike measures the loss and says what is dropped.
5. **An SVG.** Lean: the source view alone in a first version, and no crop or turn of one. It is
   the one format that is a URL to its preview and text to its editor, which the spike on bytes
   left unsettled; phase 3's spec has to say how a descriptor names both.
6. **Context Manager in this stage.** Lean: the local host alone. Context Manager takes the pin
   with its previews unchanged, and an editor of bytes there waits for its own spike.
