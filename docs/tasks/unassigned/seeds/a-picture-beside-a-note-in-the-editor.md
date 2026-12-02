---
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
