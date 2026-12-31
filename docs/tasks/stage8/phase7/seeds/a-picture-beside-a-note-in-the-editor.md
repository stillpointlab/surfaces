---
column: done
pr: 312
created: 2026-12-02T15:10:00-07:00
tags: [formats, md, hosts]
---

# A picture beside a note, in the editor

On the local host a note's picture shows in its preview and not in its editor. A note that
names a picture beside it (`![](pic.png)`) has that address pointed at the file once the preview
has rendered ([#223](https://github.com/stillpointlab/surfaces/pull/223),
`packages/hosts/local/src/client/note-images.ts`). The editor draws each image straight from the
address as the note wrote it, so the browser asks the page's own address for `/pic.png` and is
answered 404. Someone reading a note sees its picture, switches to Edit, and sees a broken image.
Nothing is lost: the text and the saved file are untouched.

Found while building the preview's fix, and run in Chromium. Jamie, 2026-12-02: "yes, seed is
right for this".

What follows is the claude agent's reading, not a design Jamie has agreed.

## What it would take

- The address in the note must stay as written, since it is what is saved. So the editor has to
  draw an image from one address and keep another: a node view for images in md's editor
  (`packages/formats/md/src/editor/prosemirror-schema.ts` draws `['img', node.attrs]` today).
- The host has to say where a picture is. The preview's fix needed nothing from the format,
  because `<md-preview>` announces each render and the host rewrites what it finds. The editor
  would need a resolver the host gives it, as it is given its sanitizing renderer and its log.
- Context Manager resolves a repository note's pictures in its preview the same way the local
  host now does. Whether its editor shows them was not looked at.

## Built

**2026-12-20**, as one of stage 8's small backlog tasks (on the list Jamie agreed on 2026-12-19).

- **The md editor asks its host where a picture is**, with an `image-resolve` event that carries
  the address as the Markdown writes it and a `use(address)` to answer with
  (`packages/formats/md/src/editor/image-view.ts`). Left alone, the picture is drawn from the
  address as written, as before.
- **The note keeps its own address.** The view draws an `<img>` from the host's address and
  keeps the note's beside it (`data-md-src`). What is saved, what is copied, and what is read
  back from a picture the view drew are all the note's address.
- **`refreshImages()`** asks again for every picture, for a host whose answer has changed.
- **The local host answers for a file in the folder** with the raw route's address, as it does
  in the preview, and has the editor ask again when the note moves.

Calls made in the build, for Jamie to confirm or change:

- **An event the editor sends**, and not a resolver the host hands it, which is what this card
  first read. The local host's pane makes every format's element the same way and listens on
  what holds it, as it does for `md-preview-rendered`. An event needs nothing new there.
- **The event's name**, `image-resolve`, and the method's, `refreshImages()`.
- **The answer is given at once**: a host cannot wait on a request before it answers.

Built on top of [Ctrl-click follows a link](good-editor-ctrl-click.md), which changes the same
lines of the pane and the READMEs.

Tried by script on the built host in Chromium 159 and Firefox 159, 15 checks in each: a picture
in a folder beside the note, one above it, one with a space in its name, one written as data and
one that climbs out of the folder; nothing asked of the page's own folder; the note as it was and
not unsaved; an edit and a save, and the file's addresses as written; a click selecting the
picture; the note's folder renamed with unsaved edits, and the pictures found where they are
now; the preview. Before the change the same script found three pictures broken, each asked for
at the page's own address and answered 404. Safari not tried.

Known and left:

- **Context Manager** answers `image-resolve` from its pin of this change
  ([context-manager#1413](https://github.com/stillpointlab/context-manager/pull/1413)), with the routes its preview draws a picture through.
- **A picture that is not in the folder** (`../../out.png`) shows as a broken image, as in the
  preview.
- **A picture pasted into a note being written** is not built. Stage 7's spec for a file
  brought into the folder left it to this seed, whose own words ask only that a picture already
  beside the note shows. It is kept as the seed
  [a picture pasted into a note being written](../../../../../packages/formats/md/docs/tasks/unassigned/seeds/a-picture-pasted-into-a-note.md).
