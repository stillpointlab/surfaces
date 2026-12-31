---
column: done
pr: 226
completed: 2026-12-03
created: 2026-12-03T10:30:00-07:00
tags: [formats, common, host-contract, feature, major-feature]
---

> A brief captures the _why_ and the desired outcome before any task breakdown exists. Keep it short
> — one page. Specs derived from it live in the sibling `specs/` folder, built from
> `spec.template.md`. The `column:` frontmatter above drives this file's card on the task board.

# Brief: very basic media editors, the image editor first

_Drafted by the claude agent on 2026-12-03, at stage 7's opening, from Jamie's rulings on the
[spike on writing bytes](../../../stage6/phase6/spikes/writing-bytes-through-the-storage-port.md),
and amended the same day with his answers to its six questions ("Decided", below). The phases are
the agent's draft._

## High-level goal

A person opens a picture in the local host, crops it, resizes it, turns or flips it, and saves
it, or brings a new picture into the folder. To do that a host can write a file that is not text,
and a format that is given a URL can have an editor. Context Manager follows in the next stage,
and sound and film after that.

## Background

- At stage 6's opening Jamie named two candidates for stage 7: a
  [media manager](../../../unassigned/seeds/media-manager.md), or
  [very basic media editors](../../../unassigned/seeds/basic-media-editors.md) first, "so I can do extremely basic
  media manipulation". On 2026-12-02 and 2026-12-03, ruling on the spike, he chose the editors and
  their order: "for me, image, sound and video are more important. signature seems like it comes
  in pdf editor later", and "yes, image editor first sounds correct".
- The stage opens before stage 6's last steps are done (his validation, the tags, the
  transcript). Jamie, 2026-12-03: "now is probably a good time, before we start on a new stage,
  to update npm outdated in surfaces. we can make that a part of phase 1 of the next phase that we
  can start now. phase 1 then can also contain spikes, briefs and specs for the image editor".
- The seeds this grows from are in [`../seeds/`](../seeds/):
  [very basic media editors](../../../unassigned/seeds/basic-media-editors.md) and the
  [basic image editor](../seeds/image-editor-basic.md) (import; crop, resize, rotate and flip; a
  source view for SVG). Left in the pool: the
  [intermediate image editor](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/image-editor-intermediate.md) (drawing
  and shapes), the [video editor](../../../../../packages/formats/video/docs/tasks/unassigned/seeds/video-editor.md), which is a title
  and no more, and [a drawn signature on a PDF](../../../../../packages/formats/pdf/docs/tasks/unassigned/seeds/a-drawn-signature-on-a-pdf.md).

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
  shown. Save writes over the file, and "Save a copy" writes beside it. The tree and the commit
  dialog show it changed, as they do for any file.
- A picture is brought into the folder by dropping it on the tree, pasting it or picking it.
- The image package's README says, format by format, what is shown and what can be saved. The
  first set that can be saved is small, and a format is added to it later without a new design.
- Unsaved edits are guarded as a text file's are: leaving asks first, and a change on disk under
  them raises the banner.
- An SVG has a source view, its text in the code editor.
- A file over the bound, or one the disk has no room for, is refused in words before it is read.
- Deleting a picture in the explorer can be undone.
- `common` has an editor's contract for bytes with a conformance suite, so the next editor of
  bytes is an element and a descriptor entry.

Proposed, in order. Phases 2 and 3 follow the spike's sizes (1,000 to 1,600 lines with tests for
what the editors share; the image editor itself has no estimate yet).

| Phase | What                                                                                                                                                                                                                 |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | The dependencies brought up to date; this brief; a spike on the image editor in the page (what each browser reads, changes and writes back); the specs for phases 2 and 3                                            |
| 2     | The bytes write: a bytes change in `common`'s port and its suite, the local host's port, `PUT /api/raw/<path>` with its bound and its check of free space, the client's `putBytes`; the journal keeps bytes by link  |
| 3     | The editor's contract for bytes in `common` and its conformance suite; a URL format's descriptor may name an editor; the pane's Save, "Save a copy", "unsaved" and banner for one; a picture brought into the folder |
| 4     | The image editor: crop, resize, rotate and flip; the table of what is shown and saved; the source view for SVG                                                                                                       |
| 5     | The close: release review, release walk, Jamie's validation; Context Manager's pin, its previews unchanged                                                                                                           |

After this stage (Jamie, 2026-12-03, answer 6 below): a stage for Context Manager, end to end with
bytes on images, and only then the editors of sound and film. The spike on cutting sound and film
in the page, which the first draft put in this phase beside the image editor's, moves with them.
Jamie, the same day: "yes, defering spikes on other editors makes sense; we'll have info on both
the image build and the integration to help shape them better later".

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
- **No animated picture is edited,** and none is expected at this stage (answer 3).
- **Nothing shuts a format out later.** What can be saved is a list the editor reads, not a
  shape built around today's set (answer 3).
- **The local host alone.** Nothing in Context Manager changes in this stage but its pin (answer
  6).
- **No new dependency for the image editor, ideally.** A canvas and the browser's own encoders.
  Jamie, 2026-12-03: "ideally no dependencies, the place I would let this slide is if it gains
  import/export options, although we might just defer that kind of support for later".

## Decided

Jamie's answers on 2026-12-03 to the first draft's six questions:

1. **Bringing a picture into the folder is the host's work, and in this stage.** "agree - that is
   the host not the editor, but let's plan to support in this stage". Dropped on the tree, pasted
   or picked; a create through the bytes write, with a spec of its own.
2. **Save, and Save a copy.** "yes on save + save a copy". Save writes over the file, as a text
   editor's does; "Save a copy" writes beside it.
3. **A small set that can be saved, written down, and open to more.** "yes, let's keep some kind
   of doc on what is supported (view vs. save) and we can aim for a minial easy set for now as
   long as we don't lock out ability to add new types later. no animated image types expected at
   this stage". For a format that is shown and cannot be saved, the Edit view offers a copy in one
   that can. The [spike](../spikes/the-image-editor-in-the-page.md) on the image editor in the page says which are which.
4. **One JPEG profile.** "a single JPEG profile is fine for now, but let's add a spike to give
   some export controls at a later date (e.g. instead of Save we could have Export As that
   triggers a config dialog)". What a save loses and drops is said in the README. The later spike
   is the seed [Export As, with its settings](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/export-as-with-its-settings.md).
5. **An SVG has a source view and no more.** "I agree on defer SVG for full editing". It is the
   one format that is a URL to its preview and text to its editor; phase 3's spec says how a
   descriptor names both.
6. **The local host alone, and Context Manager before any other editor of bytes.** "Localhost ok,
   but that suggests we add another stage before we get to the other editors. I want end-to-end in
   CM with bytes on images before we add bytes editors". So the stage after this one is Context
   Manager's, and sound and film wait for it.

## Open questions

None. The [spike on the image editor in the page](../spikes/the-image-editor-in-the-page.md)
had seven of its own, answered on its card under "Decided".
