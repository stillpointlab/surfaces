---
column: done
created: 2026-12-21T13:20:00-07:00
tags: [formats, apps, polish]
---

# Phases 7 and 8 by hand

> What phases 7 and 8 of stage 8 left for a hand, in one place. Both phases were driven by script
> in headless Chromium and Firefox and by Context Manager's walks. Nothing in them was tried in
> Safari, with a Mac's keys in a real browser, or in a Firefox window; the
> [follow-up log](../../../../devlogs/stage8/followups.md) carried that to Jamie's final walk
> twice without saying what to try. These are the steps, about ten minutes. It is not
> [the stage's validation](../../phase5/tests/stage-8-validation.test.md), which is the tasks
> app's and is signed off.
>
> Move this card to Done when it is walked. A step that fails goes in the follow-up log.

## 1. Context Manager on production, in Safari

- [x] **Inventory.** Your own inventory opens with its zones and its total. A zone's address says
      `/zone/<slug>`.
- [x] "Download zone CSV" on a zone downloads `<slug>.csv`.
- [x] **Diff page**, on a file with a draft: the Whitespace choices read Ignore, Normal and Visual,
      and each changes the view. A choice made before the release is still the one selected.
- [ ] A draft that changes only spaces or tabs shows "The two sides differ in whitespace alone."
      between the labels and the diff.
  - NOTE: I added trailing whitespace to a line and changed to "Ignore" and it still showed the line
    as having changed. also tried with adding new lines -- ignore seems to be not working on Safari
    at least
- [x] **Code editor.** In a file indented with tabs, Tab types a tab. In a file indented with four
      spaces, Tab adds four and Shift+Tab takes four.
- [x] **md editor.** Rest the pointer on a link: the hint reads "⌘-click to follow". ⌘-click follows
      it, in a tab of its own, where the local host stays in its pane (Jamie, 2026-12-21: "new tab
      is what I prefer").
- [x] A picture that sits beside a note in its repository shows in the editor.
- [x] **Sheet editor.** ⌘C and ⌘V copy and paste cells in the grid, and to and from a spreadsheet
      application.

## 2. The local host, in Safari

Serve any folder that is a git repository, with a file changed in it.

- [x] **Changes view.** The three whitespace choices change the diff, and a change in whitespace
      alone shows the note.
  - NOTE: it works for space at the end of a line but not for new empty new lines
- [x] **A format told by bytes.** Copy a picture to `picture.bin` and a PDF to `paper.json`: each
      opens in its own preview.
- [x] A `.ts` file that is a segment of a video stream opens in the video preview, which says "This
      is one segment of a stream. Open its playlist to play it." A TypeScript file still opens as
      code.
- [x] **md editor.** ⌘-click on a link to another file of the folder opens that file in the pane.

## Sign-off

- [x] Every step passes, or each failure is written in the
      [follow-up log](../../../../devlogs/stage8/followups.md) before the stage is tagged.
