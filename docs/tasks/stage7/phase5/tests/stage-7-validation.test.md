---
column: todo
created: 2026-12-07T15:30:00-07:00
tags: [local-host, formats]
---

# Stage 7 Validation (local)

> Jamie's own validation of stage 7, the last step before the stage's tag
> ([milestones](../../../../devlogs/README.md#milestones)). **Opened early, at the close of
> phases 1 to 3, to hold what is carried to it** from the stage's
> [log](../../../../devlogs/stage7/followups.md), each marked **carried**. The log tracks this
> card's sign-off as one item. The rest (the image editor, Save, "Save a copy", a deleted
> picture brought back) is written at the stage's close, when there is an editor to open. What
> a script could not do is here: a hand's drag and drop.

## Setup (once)

- [ ] In this repository, on `main`: `npm ci && npm run build`.
- [ ] A scratch folder with a note and a folder in it:

  ```sh
  S=$PWD   # this repository
  mkdir -p ~/s7/art && cd ~/s7 && git init -q
  echo '# Stage 7' > readme.md
  git add -A && git commit -qm start
  ```

- [ ] `node $S/packages/hosts/local/bin/surfaces.js ~/s7`. Nothing here touches a remote.
- [ ] A picture on the desktop or in the file manager, outside `~/s7`, to drag.

---

## 1. A file brought into the folder

- [ ] **Carried (phase 3):** open `readme.md`, then drag the picture from the file manager and
      drop it on the pane, not on the tree → the page stays as it was, the note still open; the
      browser does not leave the page to show the picture. In Chromium, and in Firefox. The
      scripts' browsers do not open a dropped file on any page, so no script could show this.
- [ ] **Carried (phase 3):** drag the picture over the `art` folder in the tree → the folder is
      marked. Press Escape while still dragging → the mark clears, and nothing is added.
- [ ] Drop the picture on `art` → it lands there, the tree shows it, and it opens. Undo takes
      it away.

## 2. The image editor

To be written at the stage's close. Held for it:

- [ ] **Carried (phase 4):** open a JPEG from a camera or a phone in Edit, press Turn right,
      and Save. Open the saved file in the desktop's own image viewer, outside the browser →
      it shows turned, as the Preview does. The save set the file's orientation tag and
      encoded nothing, and no script here drives a desktop viewer.
- [ ] **Carried (phase 4):** open a large photo (20 megapixels or more) in Edit, crop it, and
      Save → the save feels prompt, about a second. The scripts measured 0.6 to 1.6 s for 24
      megapixels in Chromium and could not say why it varied; this step is how it feels.

---

## Sign-off

- [ ] All sections above pass, or every failure is written in the stage's
      [log](../../../../devlogs/stage7/followups.md) before the pass is called done.
