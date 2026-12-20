---
column: done
pr: 277
completed: 2026-12-19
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
>
> The [walk](local-host-release-walk.test.md) drove this card too, on 2026-12-09, in Chromium and
> Firefox. A script saw the steps of sections 2 and 3 pass in both but the three that are a
> hand's: how the crop's drag feels, the desktop's viewer, and how the large save feels. Of
> section 1 it saw the Chromium half, by the browser's own drag of a file from disk: a real
> drag from the desktop, the Escape during one, and all of it in Firefox are a hand's.

## Setup (once)

- [x] In this repository, on `main`: `npm ci && npm run build`.
- [x] A scratch folder with a note, a code file, a folder, and a few of the image package's test
      pictures:

  ```sh
  S=$PWD   # this repository
  mkdir -p ~/s7/art && cd ~/s7 && git init -q
  echo '# Stage 7' > readme.md
  echo 'const stage = 7;' > app.js
  echo 'A folder shows in the tree once it holds a file.' > art/about.txt
  cp $S/packages/formats/image/dev/media/{quarters.gif,moving.gif,square.svg} .
  git add -A && git commit -qm start
  ```

- [x] `node $S/packages/hosts/local/bin/surfaces.js ~/s7`. Nothing here touches a remote.
- [x] Outside `~/s7`, on the desktop or in the file manager: a picture to drag, and two photos of
      your own from a camera or a phone, JPEGs, one of them large (20 megapixels or more). Copies:
      the steps below write over them.

---

## 1. A file brought into the folder

- [x] **Carried (phase 3):** open `readme.md`, then drag the picture from the file manager and drop
      it on the pane, not on the tree → the page stays as it was, the note still open; the browser
      does not leave the page to show the picture. In Chromium, and in Firefox. The scripts'
      browsers do not open a dropped file on any page, so no script could show this.
- [x] With `readme.md` in Edit, and then `app.js` in Edit: drop the picture on the text → nothing is
      typed in, nothing is added, and the page stays. In Firefox too: no script drives a real drag
      from the desktop there, so this is the one place it is shown.
- [ ] **Carried (phase 3):** drag the picture over the `art` folder in the tree → the folder is
      marked. Press Escape while still dragging → the mark clears, and nothing is added.
  - NOTE: dragging here over the folder has the + icon on MacOS and if I press Escape that plus icon
    disappears. However, the file still is dragging (probably an OS thing) and if I release drag
    with the + sign missing it still adds the file to the art folder
  - Ruling (2026-12-20): closed as macOS/Safari OS-drag behavior (the page receives no Escape key
    during an external Finder drag). Cancel by dragging off the tree onto the pane or outside the
    window, or undo immediately with `Cmd+Z` / `Ctrl+Z` (fixed in #280).
- [x] Drop the picture on `art` → it lands there, the tree shows it, and it opens.
- [ ] Undo takes it away.
  - If I press Cmd-Z on MacOS after the successful drop the image remains in the art folder (nothing
    seems to happen at all)

## 2. The image editor

Bring the two photos in first: drop them on the tree.

- [x] Open a photo and choose Edit → the picture, with Crop, Turn left, Turn right, Flip across,
      Flip down, Resize, Undo and Redo above it, and its size in pixels.
- [x] Crop: drag a corner and a side of the box → what will be cut away is shaded; the four fields
      follow the box. Apply → the picture is the box. Does the drag feel right under the hand?
- [x] Ctrl+Z with the focus in the editor → the crop is undone, and the page's own Undo button did
      nothing to the folder. Ctrl+Shift+Z → cropped again.
- [x] Resize: halve the width with "Keep proportions" ticked → the height follows. Apply, then Save
      → the Preview shows the smaller, cropped picture, and the tree marks the file changed.
  - NOTE: I was editing a webp image I got an error on save: "Your edits could not be saved. The
    browser wrote image/png where WebP was asked for, so nothing was saved."
- [ ] **Carried (phase 4):** open the other photo, a JPEG from a camera or a phone, in Edit, press
      Turn right, and Save. Open the saved file in the desktop's own image viewer, outside the
      browser → it shows turned, as the Preview does. The save set the file's orientation tag and
      encoded nothing, and no script here drives a desktop viewer.
  - NOTE: I was editing a jpeg here and got the same error as above: "Your edits could not be saved.
    The browser wrote image/png where WebP was asked for, so nothing was saved."
- [ ] **Carried (phase 4):** on the large photo (20 megapixels or more), in Edit: crop it, and Save
      → the save feels prompt, about a second, and the page answers while it works. In Chromium, and
      in Firefox. The walk's scripts measured 0.4 s in Chromium and 0.5 s in Firefox for 24
      megapixels, where the build's had measured 0.6 to 1.6 s, and in Firefox the page paused for up
      to 0.2 s while it worked; this step is how it feels.
  - NOTE: did not test large photo
- [x] Turn a photo and do not save. Click another file in the tree → asked first. Stay, then turn it
      back the other way → nothing is unsaved, and leaving asks nothing.
- [x] Turn a photo and do not save. In a terminal, `touch` the file → "This file changed on disk
      after you opened it. Your edits are not saved.", and the turn is still there.
- [x] `quarters.gif` in Edit → the tools, no Save, and a line that says the browsers cannot write a
      GIF. Turn it, then "Save a copy" → the dialog offers `quarters.png`; saved, it opens, turned.
      The page's Undo takes the copy away.
- [ ] `moving.gif` in Edit → a line that says it moves and has 3 frames, and no tool.
  - NOTE: no line that shows the number of frames, just the "The browsers cannot write a GIF, so
    this picture is saved as a copy, a PNG.". All tools are shown
- [ ] With the system in its other theme, dark or light: the tools, the crop's shade and the crop
      and resize panels read well. The walk kept screenshots of each and no script judges a look.
  - NOTE: no control in surfaces allows me to set dark/light mode. I won't change system settings to
    test this

## 3. A picture deleted, and an SVG's source

- [x] Delete a photo from its row's menu, then the page's Undo → it is back, and opens.
- [x] `square.svg` → its Preview is a red rectangle. Edit → its source, as text. Change `red` to
      `blue` and save → the Preview is blue.

---

## Sign-off

- [ ] All sections above pass, or every failure is written in the stage's
      [log](../../../../devlogs/stage7/followups.md) before the pass is called done.
