---
column: todo
created: 2026-11-28T18:10:00-07:00
tags: [apps, formats]
---

# Stage 6 Validation (local, then Context Manager)

> Jamie's own validation of stage 6, the last step before the stage's tag
> ([milestones](../../../../devlogs/README.md#milestones)). About twenty minutes by hand for
> the local host, and a few more in Context Manager once the stage's pin is released. It touches
> what the stage added once each (a sound, a film, a stream, a PDF, the address that opens once)
> and holds the five entries carried to it from the stage's
> [log](../../../../devlogs/stage6/followups.md), each marked **carried**. It is not the
> [release walk](../../../unassigned/tests/local-host-release-walk.test.md), which holds the
> ways each goes wrong and is driven by script. What a script could not do is here: a hand's
> drag, the browser's own find bar, a second screen, Safari, an iPhone, a screen reader.

## Setup (once)

- [ ] In this repository, on `main`: `npm ci && npm run build`.
- [ ] A scratch folder with one of each, from the packages' own test files:

  ```sh
  S=$PWD   # this repository
  mkdir ~/s6 && cd ~/s6 && git init -q
  cp $S/packages/formats/audio/dev/media/tone.mp3 .
  cp $S/packages/formats/video/dev/media/clip.mp4 .
  cp -r $S/packages/formats/video/dev/media/hls-fmp4 .
  cp $S/packages/formats/pdf/dev/media/{text,cjk,password,count}.pdf .
  (cd $S/packages/formats/pdf && node dev/make-pdfs.ts --pages 3000 ~/s6)
  git add -A && git commit -qm start
  ```

- [ ] `node $S/packages/hosts/local/bin/surfaces.js ~/s6`. Nothing here touches a remote.

---

## 1. The address opens once

- [ ] Click the address the command printed → the page opens, and the address bar shows no
      code.
- [ ] Open the same printed address in a private window → "This address has been used, or it is
      from an earlier run. …", and nothing of the folder.
- [ ] Press Enter in the command's terminal → a new address; it opens the page in the private
      window.

## 2. A sound, a film, a stream

- [ ] `tone.mp3` → its name over the browser's player; it plays, and a click on the bar seeks.
- [ ] `clip.mp4` → the player on a dark ground; it plays. Open `tone.mp3` while it plays → the
      film falls silent.
- [ ] `hls-fmp4/index.m3u8` → a player that knows a length of 6 s; it plays, and a seek near the
      end plays from there.

## 3. A PDF

- [ ] `text.pdf` → its page, sharp. Drag across a line, copy, paste into a text file → that
      line's words.
- [ ] **Carried (phase 4):** a fast drag across the first line and on past its end → "A text
      PDF, its fonts not embedded", its last letter too. A script's drag in three moves lost
      the last five letters and in forty took them all; a hand's has not been tried.
- [ ] **Carried (phase 4):** the browser's own find, Ctrl+F, for a word on the page → found and
      shown. No script can press the find bar.
- [ ] `cjk.pdf` → the Japanese line drawn, not blank or boxes.
- [ ] `password.pdf` → asked for a password in place of the pages; "wrong" → asked again;
      "secret" → its page.
- [ ] `count.pdf` → its first page under "This PDF says it has 4,294,967,296 pages. Only the first
      10,000 are shown.", at once. Scrolled down, the pages after say "This page couldn't be
      drawn.": the file holds one page.
- [ ] **Carried (phase 4):** `pages-3000.pdf` → its first page at once; drag the scroll bar to
      the middle and the end, scroll by wheel, make the window narrower and wider. Is it as
      quick as a short PDF, and does anything stutter? All 3,000 page boxes are made at once;
      this entry stays open until you say whether that cost shows.
- [ ] With two screens of different pixel density, if you have them: move the window from one
      to the other → the pages are sharp again within a moment. A script could only imitate it.

## 4. A Mac

Run the same host on a Mac, or the harness (`npm run dev` in a format's package).

- [ ] In Safari: `tone.mp3` and `clip.mp4` → each shows its player and is not left at
      "Loading…"; each plays. `text.pdf` → its page.
- [ ] With VoiceOver on `text.pdf`: "Page 1 of 1", a group, then its lines, and no picture.

## 5. Context Manager, once the stage's pin is released

In a project with a repository that holds a sound, a film and a PDF (`stillpointlab/scratch`
has them in its `media-previews/` folder, `cjk.pdf` among them).

- [ ] **Carried (phase 5):** on production, each opens as a preview in the repository's tree; a
      seek in the film plays from there; `cjk.pdf` shows its Japanese line (its character maps
      come from the asset host, and its worker from `/workers/` on the app, both through
      CloudFront, which no walk has run).
- [ ] **Carried (phase 3):** on an iPhone, in Safari: the sound and the film each show their
      player and are not left at "Loading…". A browser that loads nothing of a file before a
      person presses play may never say it is ready; if so, say what you see.

---

## Sign-off

- [ ] Every step passes, or each failure is a bullet in
      [the stage's follow-up log](../../../../devlogs/stage6/followups.md).
