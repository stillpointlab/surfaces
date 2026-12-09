---
column: todo
created: 2026-12-07T15:30:00-07:00
tags: [local-host, formats]
---

# Stage 7 Validation (local)

> Jamie's own validation of stage 7, the last step before the stage's tag
> ([milestones](../../../../devlogs/README.md#milestones)). About twenty minutes by hand in the
> local host. It touches what the stage added once each (a file brought in, a picture deleted
> and brought back, the image editor, an SVG's source) and holds the four steps carried to it
> from the stage's [log](../../../../devlogs/stage7/followups.md), each marked **carried**. The
> log tracks this card's sign-off as one item. It is not the
> [release walk](../../../unassigned/tests/local-host-release-walk.test.md), which holds the
> ways each goes wrong and is driven by script. What a script could not do is here: a hand's
> drag and drop, a desktop's own image viewer, and how a thing feels.

## Setup (once)

- [ ] In this repository, on `main`: `npm ci && npm run build`.
- [ ] A scratch folder with a note, a folder, and a few of the image package's test pictures:

  ```sh
  S=$PWD   # this repository
  mkdir -p ~/s7/art && cd ~/s7 && git init -q
  echo '# Stage 7' > readme.md
  cp $S/packages/formats/image/dev/media/{quarters.gif,moving.gif,square.svg} .
  git add -A && git commit -qm start
  ```

- [ ] `node $S/packages/hosts/local/bin/surfaces.js ~/s7`. Nothing here touches a remote.
- [ ] Outside `~/s7`, on the desktop or in the file manager: a picture to drag, and two photos
      of your own from a camera or a phone, JPEGs, one of them large (20 megapixels or more).
      Copies: the steps below write over them.

---

## 1. A file brought into the folder

- [ ] **Carried (phase 3):** open `readme.md`, then drag the picture from the file manager and
      drop it on the pane, not on the tree → the page stays as it was, the note still open; the
      browser does not leave the page to show the picture. In Chromium, and in Firefox. The
      scripts' browsers do not open a dropped file on any page, so no script could show this.
- [ ] With `readme.md` in Edit, and then a code file in Edit: drop the picture on the text →
      nothing is typed in, nothing is added, and the page stays. In Firefox too: no script
      drives a real drag from the desktop there, so this is the one place it is shown.
- [ ] **Carried (phase 3):** drag the picture over the `art` folder in the tree → the folder is
      marked. Press Escape while still dragging → the mark clears, and nothing is added.
- [ ] Drop the picture on `art` → it lands there, the tree shows it, and it opens. Undo takes
      it away.

## 2. The image editor

Bring the two photos in first: drop them on the tree.

- [ ] Open a photo and choose Edit → the picture, with Crop, Turn left, Turn right, Flip
      across, Flip down, Resize, Undo and Redo above it, and its size in pixels.
- [ ] Crop: drag a corner and a side of the box → what will be cut away is shaded; the four
      fields follow the box. Apply → the picture is the box. Does the drag feel right under
      the hand?
- [ ] Ctrl+Z with the focus in the editor → the crop is undone, and the page's own Undo button
      did nothing to the folder. Ctrl+Shift+Z → cropped again.
- [ ] Resize: halve the width with "Keep proportions" ticked → the height follows. Apply, then
      Save → the Preview shows the smaller, cropped picture, and the tree marks the file
      changed.
- [ ] **Carried (phase 4):** open the other photo, a JPEG from a camera or a phone, in Edit,
      press Turn right, and Save. Open the saved file in the desktop's own image viewer,
      outside the browser → it shows turned, as the Preview does. The save set the file's
      orientation tag and encoded nothing, and no script here drives a desktop viewer.
- [ ] **Carried (phase 4):** on the large photo (20 megapixels or more), in Edit: crop it, and
      Save → the save feels prompt, about a second. The scripts measured 0.6 to 1.6 s for 24
      megapixels in Chromium and could not say why it varied; this step is how it feels.
- [ ] Turn a photo and do not save. Click another file in the tree → asked first. Stay, then
      turn it back the other way → nothing is unsaved, and leaving asks nothing.
- [ ] Turn a photo and do not save. In a terminal, `touch` the file → "This file changed on
      disk after you opened it. Your edits are not saved.", and the turn is still there.
- [ ] `quarters.gif` in Edit → the tools, no Save, and a line that says the browsers cannot
      write a GIF. Turn it, then "Save a copy" → the dialog offers `quarters.png`; saved, it
      opens, turned. The page's Undo takes the copy away.
- [ ] `moving.gif` in Edit → a line that says it moves and has 3 frames, and no tool.

## 3. A picture deleted, and an SVG's source

- [ ] Delete a photo from its row's menu, then the page's Undo → it is back, and opens.
- [ ] `square.svg` → its Preview is a red square. Edit → its source, as text. Change `red` to
      `blue` and save → the Preview is blue.

---

## Sign-off

- [ ] All sections above pass, or every failure is written in the stage's
      [log](../../../../devlogs/stage7/followups.md) before the pass is called done.
