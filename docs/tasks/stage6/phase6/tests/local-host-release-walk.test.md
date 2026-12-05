---
column: done
completed: 2026-12-03
created: 2026-11-22T20:20:00-07:00
tags: [local-host, apps]
---

# Local Host Release Walk, stage 6 (local)

> A walk of the [release walk's card](../../../unassigned/tests/local-host-release-walk.test.md)
> at stage 6's close: surfaces `main` at `bccae36`, the commit with the release review's fixes,
> built, on 2026-11-28. Driven by an Opus 5.5 sub-agent's Playwright scripts over a scratch
> repository, in Chromium 158; sections 11 to 13 in Firefox 159 too, with the same result in
> each. A full run took 14.6 minutes. The scripts stay in scratch.
>
> A ticked box was driven and seen. A note in italics under a step says what was not, or what
> failed. A script hears no sound and judges no picture: "plays" is a player's clock moving, and
> "drawn" is a canvas that is not blank. A hidden tab, a slow network and a network cut were
> imitated.
>
> **Two steps did not pass** (1.1 and 13.7) and **two were not driven** (13.4 and 13.10). An
> earlier run at `840ba8b`, before the fixes, is on the
> [review's card](../reviews/stage-6-release-review.md#the-walk-first-run).
>
> **Walked again on 2026-12-03,** at the code of `main` after
> [#223](https://github.com/stillpointlab/surfaces/pull/223) (the walk's own log, built) and
> [#228](https://github.com/stillpointlab/surfaces/pull/228) (the dependencies), which
> `30a22bc` holds: the same scripts, brought up to the card as #223 changed it, in Chromium
> 159.0.8154.6, which Playwright 1.65.2 brings, and Firefox 159 for sections 11 to 13. A full run
> took 14.3 minutes. **1.1 passes now, and so does the new step after it. 13.7 did not pass, as
> before, and the same two were not driven.** The notes below say "third run" where that run
> differs from the second.

## Setup (once)

- [x] `npm ci && npm run build`, then `node packages/hosts/local/bin/surfaces.js <folder>`: the
      built page with its content security policy, not the dev mode. Open the address it
      prints, with its `?code=`. An address opens the page once; Enter in the command's
      terminal prints another, for a second browser or a private window.
- [x] `<folder>` is a scratch git repository holding: three markdown notes; a CRLF file; a file
      with no final newline; a markdown file with links whose text is code, a table, a bare URL
      and an autolink; a code file; a `.csv`; an image; a `755` script; two inventories; a tasks
      board with a pool (a copy of this repository's `docs/tasks` at `docs/tasks` serves); one
      audio file of each ending the audio format opens (`.mp3`, `.wav`, `.flac`, `.ogg`, `.oga`,
      `.opus`, `.m4a`, `.aac`, `.weba`: `packages/formats/audio/dev/media/` has them), a long one
      (a few minutes; `ffmpeg` makes one from a tone, and no README has the line), and a file of
      noise under an audio ending; one video file of each ending
      the video format opens (`.mp4`, `.m4v`, `.webm`, `.mov`, `.mkv`:
      `packages/formats/video/dev/media/` has them, and its `no-picture.mkv`, sound with a picture
      no browser here shows), a long one (a minute or more, made the same way from a test
      picture), and a file of noise under a video ending; the four streams in
      `packages/formats/video/dev/media/hls-*/`, each its folder
      (fMP4, MPEG-TS, byte ranges of one file, and a playlist whose segments are missing), and
      the MPEG-TS stream again with `.ts` segments, and a long one (two minutes) of them (the
      package's README says how, in prose; `-t 120` for the long one); a copy of the fMP4
      stream under a top playlist that names a steering file
      (`#EXT-X-CONTENT-STEERING:SERVER-URI="steer.json"`), with a `steer.json` of
      `{"VERSION":1}` beside it; and a top playlist of two variants, the first a file that is not
      there at a low `BANDWIDTH`, the second the fMP4 stream at `BANDWIDTH=5000000` (so hls.js tries
      the missing one first); the PDFs in
      `packages/formats/pdf/dev/media/` (text, twelve pages, Japanese text through a character
      map, a JPEG 2000 image, fonts embedded, dense text, a password, a file that is not a PDF,
      and `count.pdf`, which says it has four thousand million pages and holds one, named twice
      in its page tree), a 200-page
      one, a 200-page one of dense text and a fax scan (the PDF package's README has the three
      lines), and one of 3,000 pages (`node dev/make-pdfs.ts --pages 3000 <folder>`).
- [x] Chromium, by hand or driven by Playwright. Driver scripts stay in scratch: the repository
      keeps no walk of the host (its browser tests are packages' unit tests, section 0). A
      script starts the command with `SURFACES_TOKEN` set to 32 random characters or more, and
      sends that as `Authorization: Bearer`, or sets it as the cookie `surfaces-<port>` in each
      browser context: a printed address serves one context only.
- [x] Nothing here touches a remote but section 0's run: no push, no pull request.

## 0. Every package's browser tests

- [x] CI run by hand on `main` at the stage's last commit (`gh workflow run CI --ref main`, or
      Actions → CI → Run workflow; it starts a run on GitHub, so Jamie starts it or says to) →
      the `browser` job ran every package's browser tests and passed. A pull request runs only
      those of the packages it changes; this is where a change to `common` or the tooling meets
      them all. Run: `<link>`; `browser` job: `<time>`.
      _Run: [46196821853](https://github.com/stillpointlab/surfaces/actions/runs/46196821853) on
      `main` at `bccae36`, started on Jamie's word; `browser` job: 32 tests, 75 s._
      _Third run, 2026-12-03: the full run was not started again on GitHub. The same 32 tests pass
      on this machine in Chromium 159, and the pdf package's 17 ran on GitHub on the close's pull
      request._

---

## 1. Hostile names and content

- [x] A file and a folder named as markup (`<img onerror>`, `<svg onload>`); markdown holding
      script, handlers, `javascript:` links, an iframe, a form and a remote `https:` image; a
      card and an item with markup in every field; an SVG with script; a branch named as markup.
      Open every view, the row's menu, the rename and delete dialogs, the commit review, the
      notice, and `/api/raw` as a page → no script runs and no policy violation. One request
      leaves the origin, for the remote image, which the page's policy lets load: it carries no
      referrer and no cookie. The walk does not need it answered.
      _Third run: passed, the step as #223 rewrote it. Over 22 views nothing ran and the page
      reported nothing. The remote image was asked for once, with no referrer and no cookie; the
      walk answered that request itself, so nothing left the machine. At the second run the
      step, as it then read, did not pass: the page reported two refusals by its policy, the
      remote image (refused by `img-src`, which now allows `https:`) and the SVG with an `onload`
      handler (Chromium reported it when the preview's sizing check parsed the file; the check
      now reads the root tag as text)._
- [x] A note with a picture beside it (`![](pic.png)`), one in the folder above (`../`), one
      named from the served folder (`/art/a.png`) and one that climbs out of it → the first
      three show in the preview, each asked for at `/api/raw/…`; the last shows as a broken
      image and nothing outside the folder is asked for. Move the note to another folder → its
      pictures are asked for from there.
      _Third run, the step's first: passed. The three drew, each asked for once at its
      `/api/raw/…` address and never at the address as written. The fourth is a broken image:
      the host answered 404 at its own `/out.png`, and the raw route was asked for nothing
      outside. Renamed into another folder with the note open, the pane followed and the two
      pictures named from the note's folder were asked for from the new one. The folder moved to
      is as deep as the first: from a deeper one the fourth address no longer climbs out, and
      is asked for inside the served folder._
- [x] A repository's `.js` asked for through `/api/raw` by a `<script>` added from the console →
      refused (403), and nothing runs.

## 2. Files

- [x] One word typed in the rich view of each markdown fixture and in the code file, saved →
      only the edited block changes; CRLF and a missing final newline are kept; a link whose
      text is code is still a link; an autolink's address is as written.
- [x] A change on disk under unsaved edits → the banner; Save asks "Save anyway"; Cancel keeps
      both; leaving asks; closing the tab is held.
- [x] New file, Rename and Delete from a row's menu, by pointer and by keyboard → each lands,
      and the open file follows a rename with its edits.
- [x] "Delete…" chosen with Enter held down, on a text file and on an image → nothing is
      deleted; the question is open with the focus on Cancel.
- [x] A link in the folder to `.git/config`, opened → refused, with no editor; the page's own
      write sent to that path from the console → refused, and git's config is as it was.

## 3. Undo and redo

- [x] A rename under unsaved edits, undone, then saved; a create undone under unsaved text; an
      undo of a file changed since → edits follow the file both ways; the conflict is refused
      with nothing written.
- [x] Two folders deleted (the CRLF file, the one with no final newline, the script), undone,
      redone, undone → bytes, mode `755` and a clean `git status` come back.
- [x] Ctrl+Z inside an editor → the editor's own undo, not the page's.

## 4. Inventory

- [x] A zone added; an item added, edited and deleted in a YAML file with comments and flow
      lists; all undone, redone, undone → only the named lines change; a clean tree after undo.
- [x] A check-in beside a stray change elsewhere → only the inventory's paths are committed.

## 5. Tasks

- [x] A card moved, created, retitled with quotes and a `#`, tagged, sent to the pool; "+ stage";
      Set current; all undone, redone, undone → a clean tree after undo, the same tree after
      redo.
- [x] A pool card moved onto the board → the count says two changes, and the review lists the
      move and the pool's order file.
- [x] A card sent to the pool, then a new card of the same name made on the board (a card whose
      file is named with underscores: a new card's file is, so one with hyphens cannot be made
      again at its old path) → the new card shows, the review has a row for each, and checking
      in one commits that one.

## 6. Commit

- [x] The explorer's commit with one of three rows unchecked, one of them staged → only the
      chosen paths are committed; the staged file stays staged.
- [x] `git switch -c elsewhere` in a terminal while the review is open, then Commit → refused,
      with both branches named and nothing committed.
- [x] A new branch from the review → the commit is on it and the page says so.
- [x] A `pre-commit` hook that leaves a child running (`(sleep 30 &)`) → the commit answers at
      once, and so does a save sent after it.

## 7. The lock and create

- [x] A write into a locked app's files by `fetch`; Show files…; the same write; Lock files →
      refused `HOST_SCOPE_LOCKED`, allowed, refused again. The same write through a link to the
      app's folder → refused.
- [x] An inventory created in a new folder; a task project inside another app; one in a folder
      that already holds files; undone → created; refused; created, and the dialog said the
      files would sit behind the app's row; undone to nothing.
- [x] Escape, Cancel and the close button pressed while a create runs → the dialog stays until
      the create lands.
- [x] A reload at `#/edit/<a locked app's file>` → the preview with the locked line, never the
      editor.

## 8. Staying current

- [x] Eight tabs on the one host → each lists its rows and opens a file.
- [x] A tab left hidden while a file changes on disk, then shown → it shows the change.
- [x] `git rebase` or a checkout that removes and makes a folder again, then an edit and a new
      file in it → the open file and the tree follow.

## 9. No repository

- [x] A folder with no git: a save, an item added, undone → no commit button, no Changes view,
      no check-in bar; the rest works.
- [x] A folder its repository ignores, served by itself → its files are listed, the server said
      at its start that it is served without git, and the page shows nothing of git.

## 10. Who the host answers

- [x] The address without a code, in a browser that has no cookie for it (a private window)
      → refused (403) with "Open the address the `surfaces` command printed in its terminal.
      Each address opens the page once: for a new one, press Enter in that terminal, or start
      the command again.", and nothing about the folder.
      _Third run: the longer words, which #223 gave it._
- [x] The printed address, once it has opened the page, opened again in the private window →
      refused (403) with "This address has been used, or it is from an earlier run. …", no
      cookie set, and nothing about the folder. Reloaded in the first browser, and opened
      there again → the page. The address bar never shows the code.
- [x] Enter in the command's terminal → a new "Serving … at …" line, whose address opens the
      page in the private window. `surfaces … &` in the background, then anything typed at the
      shell → the job still runs (Linux); brought back with `fg`, Enter prints an address.
- [x] `curl -i http://127.0.0.1:<port>/api/list` with nothing → 403 `HOST_TOKEN_REQUIRED`; with
      a printed code as `Authorization: Bearer`, and as `/api/list?code=<code>` → 403, and that
      address still opens the page after; `/?token=<anything>` → 403.
- [x] The command started with `SURFACES_TOKEN` set to 32 random characters or more → `curl`
      with `-H "Authorization: Bearer $SURFACES_TOKEN"` gets the list; the value is in none of
      the command's output. Set to something short → the command says why and does not start.
- [x] A second tab opened at the address without a code → it loads, lists its rows and opens
      a file.
- [x] A page left open while the server is stopped and started again → "This page’s server was
      started again. Open the address its terminal printed." stays, with no close button;
      Undo, Redo and Commit are disabled; the event stream is not tried again (the network
      panel); the old printed address gets the used-address page; the new one opens.

## 11. Audio

- [x] Each audio file opened from the tree → its name over the browser's player, which does not
      start by itself; each plays. In the long one, a seek forward and back plays from there.
- [x] A track playing, then another file opened → the first falls silent.
- [x] A track playing, then the tab hidden (another tab in front) and shown again, then the
      server's event stream cut (the network off and on) → it plays on, where it was, through
      both.
- [x] In the long one, a seek back into a part already played → the network panel shows no
      bytes downloaded again for it (a `304`, or nothing asked). Then the file replaced on disk
      → the player is new, and plays the new file from its start.
- [x] The file of noise → "This browser can't play this audio." A file deleted in a terminal
      while its row still shows, then clicked → "Couldn't load this audio.", or the page's "This
      file was deleted on disk."
- [x] The same files played in the harness (`npm run dev`, format audio) in Firefox.

## 12. Video

- [x] Each video file opened from the tree → the browser's player, filling the pane on a dark
      ground with the picture's proportions kept, which does not start by itself; each plays.
- [x] In the long one, a seek to its last ten seconds → it plays from there within two seconds.
- [x] A video playing, then another file opened → the first falls silent.
- [x] A video playing, then the tab hidden (another tab in front) and shown again → it plays on,
      where it was.
- [x] `no-picture.mkv` → "This browser can't show this video's picture. Its sound plays." above
      the player; it plays and its sound is heard.
- [x] The file of noise → "This browser can't play this video."
- [x] Each stream's `index.m3u8` opened from the tree (fMP4, MPEG-TS with `.m2t` segments and
      with `.ts` ones, and the byte ranges) → the player, which does not start by itself, knows
      a length of 6 s; each plays, and a seek to its last two seconds plays from there. The
      network panel: the playlist and then each segment asked for by its path beside it (for the
      byte ranges, each a `Range` of the one file, answered `206`); one file of hls.js, the first
      time a stream opens and not for a file; no policy report in the console.
- [x] The playlist whose segments are missing → "Couldn't load this video.", after about three
      seconds (hls.js asks twice more first).
      _After 3.3 to 3.5 s, the segment asked for three times._
- [x] The playlist with a steering file → it plays; the network panel shows `steer.json` asked
      for not at all. The playlist of two variants → the missing one is asked for and refused (the
      network panel), and the second plays.
      _The steering file asked for not at all. The missing variant asked for and refused, then the
      second played._
- [x] The long stream playing, opened again with the browser's cache off and its network slowed
      (the network panel), then another file opened while its segments still arrive → it falls
      silent, and the network panel asks for no more of them.
- [x] The same files and streams played in the harness (`npm run dev`, format video) in Firefox.
      There too the stream whose segments are missing says "Couldn't load this video.".

## 13. PDF

- [x] Each PDF opened from the tree → its pages one under another on a quiet ground, each as wide
      as the pane allows up to its size at 100%, sharp; the Japanese line, the JPEG 2000 image
      and the fax scan drawn, not blank (the scans take a second or two).
- [x] The 200-page PDF scrolled from its first page to its last → each page drawn as it comes into
      view, the scroll bar's length the same from the start. The elements panel: a few `<canvas>`
      in its shadow root, never 200.
- [x] The window made narrower and wider → the pages follow, and are drawn sharp again once it
      stops.
- [ ] With two screens of different pixel density: the window moved from one to the other → the
      pages drawn sharp again within a moment, with no change of width. (A script could only
      imitate the change; no real screen was tried.)
      _Not driven: no second screen. A script's imitation of the change was not dependable. Jamie's,
      in his validation._
- [x] The 3,000-page PDF → its first page shows at once; dragged to its middle and its end,
      each page drawn, and the page in view not jumping as the others' sizes arrive. A page
      near view not yet drawn carries a quiet moving band until it is.
      _The band checked as `aria-busy` on the page boxes near view, gone within two seconds; its
      motion is a look._
- [x] `count.pdf` → its first page drawn under "This PDF says it has 4,294,967,296 pages. Only the
      first 10,000 are shown.", within a second, and the page still answers at once. The column
      holds 10,000 page boxes, labelled by the file's own count; those after the first few say "This
      page couldn't be drawn." as they come into view.
- [ ] `packages/formats/pdf/dev/media/text.pdf`: a fast drag across its first line and on past
      its end → "A text PDF, its fonts not embedded", its last letter too. (A script's coarse
      drag selected "…embedde"; a hand's was not tried. Jamie's to try in his validation.)
      _**Not passed by script:** a drag in three moves selected "A text PDF, its fonts not emb"; in
      forty, the whole line. A hand's has not been tried. Jamie's, in his validation (carried)._
- [x] A line of `text.pdf` dragged across → it shows selected, in a light blue over the page's
      white; copied and pasted into a text file → its words, nothing more. On the 200-page dense
      PDF, a drag from a page's last lines into the next page's first → pasted, both, in order. A
      drag on past a line's end → the selection keeps to that line, and does not take the rest of
      the page.
- [x] The browser's find (Ctrl+F) for a word on the page in view → found, and shown; for "page
      150" on the dense PDF at its top → not found (only the pages near view hold their text);
      scrolled to page 150 → found.
      _By `window.find`; the browser's find bar is Jamie's, in his validation (carried)._
- [ ] A page heard read aloud (Jamie, on a Mac, with VoiceOver): "Page 1 of 1", a group, then its
      lines, and no picture; the fax scan → "Page 1 of 1", an image.
      _Not driven: a Mac and VoiceOver. The page offers a group labelled "Page 1 of 1", its canvas
      hidden from a screen reader, and its lines; the fax scan an image with that label._
- [x] The password PDF → "This PDF needs a password to open.", a field and Open, in place of the
      pages, the focus left where it was. "wrong" and Enter → "That password didn't open it. Try
      again.", the focus still in the field; Open with the field empty → "Type the password
      first."; "secret" and Enter → its page drawn, its text selectable; another file and back →
      asked again. The password in no address (the network panel) and no console line, the
      page's or the worker's, and no policy report. In a profile of its own with passwords
      saved: Chromium offers no save; Firefox may (the PDF package's README, "Known and left").
      _Not driven: a browser's offer to save the password (a headless browser shows none)._
- [x] The file that is not a PDF → "This file can't be read as a PDF." A PDF deleted in a terminal
      while its row still shows, then clicked → "Couldn't load this PDF.", or the page's "This
      file was deleted on disk."
- [x] A PDF replaced on disk → drawn anew. The 200-page PDF scrolled to its middle, then the
      server's event stream cut (the network off and on) → it stays where it was.
- [x] The network panel: a text file and an image opened first ask for nothing of pdf.js; the
      first PDF asks for the PDF preview, pdf.js's file and its worker; no `.wasm`, ever. No
      policy report in the console, the worker's included (its own context in the console).
- [x] The same files in the harness (`npm run dev`, format pdf) in Firefox, and on a Mac in
      Safari, where it is decided whether pdf.js's `legacy/` build ships (the PDF spec's
      "Known and left").
      _Firefox. Safari on a Mac not driven._

---

## Sign-off

- [x] All sections pass, or every failure is a bullet in the stage's
      `docs/devlogs/stage<N>/followups.md` before the walk is called done.
