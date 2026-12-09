---
column: done
completed: 2026-12-09
created: 2026-11-22T20:20:00-07:00
tags: [local-host, apps]
---

# Local Host Release Walk, stage 7 (local)

> A walk of the [release walk's card](../../../unassigned/tests/local-host-release-walk.test.md)
> at stage 7's close: surfaces at `b7e093f`, which is `main` at `5e92f11` with
> [#263](https://github.com/stillpointlab/surfaces/pull/263) and
> [#264](https://github.com/stillpointlab/surfaces/pull/264) merged into it, so every fix of the
> [release review](../reviews/stage-7-release-review.md) is in it; built, on 2026-12-09. `main`
> held the same code once the two had merged. Driven by an Opus 5.5 sub-agent's Playwright
> scripts over a scratch repository, in Chromium 159 and Firefox 159: sections 11 to 15 in both,
> with the same result in each but where a note says. The scripts stay in scratch.
>
> A ticked box was driven and seen. A note in italics under a step says what was not, or what
> failed, or a figure worth keeping. A script hears no sound and judges no picture: "plays" is a
> player's clock moving, and "drawn" is a canvas that is not blank. A drop in Chromium is the
> browser's own drag of a file from disk, through its dev-tools protocol; in Firefox it is an
> event the script makes, which carries files and brings none of the browser's own handling.
>
> **One step did not pass** (13.7, a script's coarse drag, as at stage 6: it is how pdf.js
> selects) and **three were not driven** (13.4, 13.10 and 15.16: a second screen, VoiceOver,
> and how the editor reads in light and dark). Sections 14 and 15 were run a second time by the
> orchestrating agent, with the same verdicts.

## Setup (once)

- [x] `npm ci && npm run build`, then `node packages/hosts/local/bin/surfaces.js <folder>`: the
      built page with its content security policy, not the dev mode. Open the address it
      prints, with its `?code=`. An address opens the page once; Enter in the command's
      terminal prints another, for a second browser or a private window.
      _The build was the check's: `npm run check` on the tree walked builds every package. The
      command was run as written._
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
      and `count.pdf`, which says it has four thousand million pages and holds one), a 200-page
      one, a 200-page one of dense text and a fax scan (the PDF package's README has the three
      lines), and one of 3,000 pages (`node dev/make-pdfs.ts --pages 3000 <folder>`).
- [x] The folder also holds pictures: those in `packages/formats/image/dev/media/` (the
      four-quarter picture as a JPEG, a PNG, a 16-bit PNG, a WebP, a GIF, an AVIF and a BMP;
      `quarters-at-6.jpg`, which its orientation tag turns; `moving.gif`; `square.svg`); a photo
      with what a camera writes in it (a date, a position and a thumbnail: Pillow or `exiv2`
      writes them into any JPEG); and a JPEG of 24 megapixels
      (`magick -size 6000x4000 plasma: big.jpg`). Outside the folder, to bring in: a picture, a
      text file, a folder, and a file of 1 GiB (`truncate -s 1G big.bin`).
- [x] Chromium, by hand or driven by Playwright. A script starts its browsers with no sound
      (`--mute-audio`; in Firefox the preference `media.volume_scale` at `0.0`). Driver scripts
      stay in scratch: the repository
      keeps no walk of the host (its browser tests are packages' unit tests, section 0). A
      script starts the command with `SURFACES_TOKEN` set to 32 random characters or more, and
      sends that as `Authorization: Bearer`, or sets it as the cookie `surfaces-<port>` in each
      browser context: a printed address serves one context only.
      _Chromium 159.0.8154.6 and Firefox 159.0, by Playwright 1.65, headless. Sections 1 to 11 ran
      with sound, before Jamie asked for none; section 12 on ran silent, and a probe showed that
      muting changes no verdict._
- [x] Nothing here touches a remote but section 0's run: no push, no pull request.

## 0. Every package's browser tests

- [x] CI run by hand on `main` at the stage's last commit (`gh workflow run CI --ref main`, or
      Actions → CI → Run workflow; it starts a run on GitHub, so Jamie starts it or says to) →
      the `browser` job ran every package's browser tests and passed. A pull request runs only
      those of the packages it changes; this is where a change to `common` or the tooling meets
      them all. Run: `<link>`; `browser` job: `<time>`.
      _Run: [48404946592](https://github.com/stillpointlab/surfaces/actions/runs/48404946592) on
      `main` at `488cbb4`, the merge of the last fix
      ([#269](https://github.com/stillpointlab/surfaces/pull/269)), started on Jamie's word on
      2026-12-09; `browser` job: 8 files, 161 tests passed and 6 skipped, 51 s. The `check` job
      passed too._

---

## 1. Hostile names and content

- [x] A file and a folder named as markup (`<img onerror>`, `<svg onload>`); markdown holding
      script, handlers, `javascript:` links, an iframe, a form and a remote `https:` image; a
      card and an item with markup in every field; an SVG with script; a branch named as markup.
      Open every view, the row's menu, the rename and delete dialogs, the commit review, the
      notice, and `/api/raw` as a page → no script runs and no policy violation. One request
      leaves the origin, for the remote image, which the page's policy lets load: it carries no
      referrer and no cookie. The walk does not need it answered.
- [x] A note with a picture beside it (`![](pic.png)`), one in the folder above (`../`), one
      named from the served folder (`/art/a.png`) and one that climbs out of it → the first
      three show in the preview, each asked for at `/api/raw/…`; the last shows as a broken
      image and nothing outside the folder is asked for. Move the note to another folder → its
      pictures are asked for from there.
- [x] A file whose name is markup (`<img src=x onerror=alert(1)>.png`) dropped on a folder in
      the tree → it is added under that name; the notice, its row, the row's menu, the rename
      and delete dialogs and the image editor show the name as text, and no script runs.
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
- [x] A note saved into a folder made read-only (`chmod a-w`) → the save is refused in words
      that name the note and say why ("permission denied"), with no path of the server's and
      no temporary file's name; the note on disk is as it was, and the edits are still in the
      editor.
- [x] A link in the folder to `.git/config`, opened → refused, with no editor; the page's own
      write sent to that path from the console → refused, and git's config is as it was.

## 3. Undo and redo

- [x] A rename under unsaved edits, undone, then saved; a create undone under unsaved text; an
      undo of a file changed since → edits follow the file both ways; the conflict is refused
      with nothing written.
- [x] Two folders deleted (the CRLF file, the one with no final newline, the script), undone,
      redone, undone → bytes, mode `755` and a clean `git status` come back.
- [x] A picture deleted from its row's menu, then Undo → it is back with the same bytes (its
      SHA-256) and mode; Redo deletes it again; after the undo `git status` is clean. While
      the host runs, its cache (`~/.cache/surfaces`, or `$XDG_CACHE_HOME/surfaces` where that
      is set) holds the kept file; once the host stops, nothing of this run.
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
      _Its sound was not heard: a script hears nothing. Its sound's track was decoded, and the clock
      moved._
- [x] The file of noise → "This browser can't play this video."
- [x] Each stream's `index.m3u8` opened from the tree (fMP4, MPEG-TS with `.m2t` segments and
      with `.ts` ones, and the byte ranges) → the player, which does not start by itself, knows
      a length of 6 s; each plays, and a seek to its last two seconds plays from there. The
      network panel: the playlist and then each segment asked for by its path beside it (for the
      byte ranges, each a `Range` of the one file, answered `206`); one file of hls.js, the first
      time a stream opens and not for a file; no policy report in the console.
- [x] The playlist whose segments are missing → "Couldn't load this video.", after about three
      seconds (hls.js asks twice more first).
- [x] The playlist with a steering file → it plays; the network panel shows `steer.json` asked
      for not at all. The playlist of two variants → the missing one is asked for and refused (the
      network panel), and the second plays.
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
      _Not driven: no second screen._
- [x] The 3,000-page PDF → its first page shows at once; dragged to its middle and its end,
      each page drawn, and the page in view not jumping as the others' sizes arrive. A page
      near view not yet drawn carries a quiet moving band until it is.
- [x] `count.pdf` → its first page drawn under "This PDF says it has 4,294,967,296 pages. Only the
      first 10,000 are shown.", within a second, and the page still answers at once. The column
      holds 10,000 page boxes, labelled by the file's own count; those after the first few say "This
      page couldn't be drawn." as they come into view.
- [ ] `packages/formats/pdf/dev/media/text.pdf`: a fast drag across its first line and on past
      its end → "A text PDF, its fonts not embedded", its last letter too. (A script's drag
      in three moves loses the line's last letters, and one in forty moves takes the whole
      line: this step is a hand's.)
      _Did not pass by script, as at stage 6: a drag in three moves selected "A text PDF, its
      fonts not emb", and one in forty moves the whole line, in both browsers. A hand's drag
      passed in Jamie's validation of stage 6. Jamie, 2026-12-09, asked whether it is the
      pdf.js behaviour his validation found then, and it is: a selection takes the letters the
      pointer crosses, and three moves jump from "emb" to the space past the line's end. The
      pool's card now words the step so._
- [x] A line of `text.pdf` dragged across → it shows selected, in a light blue over the page's
      white; copied and pasted into a text file → its words, nothing more. On the 200-page dense
      PDF, a drag from a page's last lines into the next page's first → pasted, both, in order. A
      drag on past a line's end → the selection keeps to that line, and does not take the rest of
      the page.
- [x] The browser's find (Ctrl+F) for a word on the page in view → found, and shown; for "page
      150" on the dense PDF at its top → not found (only the pages near view hold their text);
      scrolled to page 150 → found.
- [ ] A page heard read aloud (Jamie, on a Mac, with VoiceOver): "Page 1 of 1", a group, then its
      lines, and no picture; the fax scan → "Page 1 of 1", an image.
      _Not driven: VoiceOver, on a Mac._
- [x] The password PDF → "This PDF needs a password to open.", a field and Open, in place of the
      pages, the focus left where it was. "wrong" and Enter → "That password didn't open it. Try
      again.", the focus still in the field; Open with the field empty → "Type the password
      first."; "secret" and Enter → its page drawn, its text selectable; another file and back →
      asked again. The password in no address (the network panel) and no console line, the
      page's or the worker's, and no policy report. In a profile of its own with passwords
      saved: Chromium offers no save; Firefox may (the PDF package's README, "Known and left").
      _Whether a browser offers to save the password was not driven: a headless browser shows no
      password manager._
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

## 14. Files brought in

- [x] A picture dropped on a folder's row → the row is marked while the file is over it; then
      "Adding …" and "Added 1 file."; the file is in that folder with the original's SHA-256,
      and it opens, in its Edit view. The page's Undo takes it away and Redo brings it back.
- [x] Three files picked from "Add files…" on a folder's menu, by the keyboard alone → each
      lands; three steps of undo, the newest first.
- [x] A file whose name is taken in that folder → added as `<name> 2.<ending>`, and the notice
      says the name was taken. The file that was there is as it was.
- [x] A folder, and a file named `.git`, dropped with a good file → each is said and passed
      over, and the good file is added.
      _In Chromium. In Firefox a script's drop cannot carry a folder: the file named `.git` and the
      good file were driven there, and the folder was not._
- [x] A screenshot pasted while the tree has the focus, twice → `image.png` and `image 2.png`
      in the folder of the row in focus. Pasted while an editor has the focus → the editor's
      own paste, and nothing is added.
      _In Chromium, a real paste. In Firefox the paste was an event the script made, with the
      picture put on it by hand: a script's paste event there carries no file._
- [x] The file of 1 GiB dropped, then Cancel part-way → "… was stopped on its way, and nothing
      of it kept."; the folder, the tree, the Commit count and `git status` show nothing of
      it, and no temporary file is left beside it.
      _Cancel was pressed with 64 MiB of the 1,024 arrived._
- [x] A file dropped on the pane, on the header and on an open dialog → nothing is added and
      the page is as it was. (That the browser does not leave the page for the file is a
      hand's to show: Jamie's validation.)
      _In Chromium, by the browser's own drag. In Firefox a script's drop brings none of the
      browser's own handling with it, so that the page stays is shown there by Jamie's validation
      alone._
- [x] A file dropped on the text of an open code file, of an SVG's source and of a markdown
      file → the text is as it was, and nothing is added. A selection of text dragged within
      each still moves.
      _In Chromium by the browser's own drag, and in Firefox by an event the script made. A real
      drag from the desktop in Firefox is a step of Jamie's validation._
- [x] A file dropped on a row of a locked app's files → not added, and the notice names the
      app.
- [x] Cancel pressed on a large file once all of it has been sent → either "… was stopped on
      its way, and nothing of it kept." with no file in the folder and no step to undo, or "…
      was added: it had all been sent before Cancel took effect." with the file there. Never
      the first words with the file there.
      _Only the first outcome was seen, in both browsers: Cancel pressed once all 1 GiB had been
      sent left no file and no step._
- [x] A file brought into a folder whose files git ignores (a `.gitignore` of `*` in it; a
      folder git ignores whole has no row to drop on) → "… was added. Git ignores it, so the
      tree does not show it."; the file is on disk, and the page's Undo takes it away.
- [x] The host stopped with Ctrl+C while a large file is on its way → no temporary file is
      left in the folder. Started again, a file brought in and the page's Undo work.

## 15. The image editor

- [x] Each picture opened in its Edit view: the JPEG, the PNG and the WebP → the tools and
      Save; the GIF, the AVIF and the BMP → the tools, no Save, "Save a copy", and a line that
      says the browsers cannot write that kind; the 16-bit PNG → its own line, and a copy
      alone; `moving.gif` → a line that counts its frames, and no tool. `square.svg` → its Edit
      view is its source, in the code editor.
- [x] A crop by a drag of a handle and by its four fields → what will be cut away is shaded
      while the box is open; Cancel leaves the picture as it was; Apply, then Turn right, then
      Save → the file on disk has the cropped and turned size, the tree marks it changed, the
      commit review lists it, and the Preview shows it.
- [x] Resize with proportions kept, to half and to twice → the size beside the tools, and on
      disk after Save. A size over 100 megapixels → "The largest picture here is 100
      megapixels, …"; an empty field → "Width and height are whole numbers of pixels, 1 or
      more."; neither applies. A WebP given a side over 16,383 pixels → refused in words
      that name the WebP's longest side, and nothing is written.
- [x] Undo and Redo by their buttons, and Ctrl+Z and Ctrl+Shift+Z with the focus in the editor
      → the editor's own steps, and the page's Undo button and the journal are untouched. An
      edit and its undo → nothing unsaved, and leaving asks nothing. Four turns right → nothing
      unsaved.
- [x] A JPEG edited, saved, edited again and saved, in one sitting → the second file is, byte
      for byte, what one save of both edits gives in a new sitting from the first file.
- [x] The camera's photo, Turn right alone, Save → the file is the same length to the byte;
      `exiv2` still lists its date and position, and its orientation is the turned one; the
      Preview shows it turned. The same photo turned and cropped, saved → `exiv2` lists no
      date and no position.
      _A file made like a camera's (a date, a position, a thumbnail), not a camera's own: 181,137
      bytes before and after the turn._
- [x] `quarters-at-6.jpg`, Turn right, Save → opened again, its four colours are where a
      quarter turn of what was shown puts them.
- [x] "Save a copy" on a GIF with no PNG of its name beside it → the dialog offers
      `<name>.png` (`<name> copy.png` where that name is taken); a name with another ending is
      refused in words; saved → a PNG beside it, which opens; the page's Undo takes it away.
      On a JPEG with unsaved edits → the copy holds the edits, and the JPEG on disk is as it
      was.
- [x] A picture changed on disk under unsaved edits → the "changed on disk" banner, and the
      edits are kept; Save asks first; Reload asks, then shows the file as it is on disk.
      Changed on disk with no edit → the editor shows the new picture.
- [x] An edit undone while its save is on its way (the save held by a slowed request) → once
      the save lands, the file holds the edit and the page says there are unsaved edits; a
      second Save writes the file as it was. Reload cannot be pressed while a save runs.
- [x] A file of over 512 MiB with a picture's ending → refused at once, in words that give its
      size and the 512 MiB the editor opens; the page's memory does not climb.
      _A file of 600 MiB: refused in 0.11 s in Chromium and 0.14 s in Firefox, and the browser's
      memory moved by 4 MiB._
- [x] A picture of over 100 megapixels in its Preview (a GIF of 20,000 pixels a side is a
      small file) → a line that gives its size and the largest the preview shows, no picture,
      and the browser's memory does not climb. In its Edit view → refused in the editor's own
      words.
      _The GIF of 20,000 pixels a side, 296,635 bytes: the browser's memory moved by 2 MiB in each
      browser._
- [x] Another file opened, the tab closed, and Preview chosen, each with unsaved edits → asked
      first, or held. Ctrl+S with the "Save a copy" dialog open → nothing is written over the
      original.
- [x] The keyboard alone: a crop by its fields, a turn, Ctrl+S → saved.
- [x] The JPEG of 24 megapixels, cropped and saved → saved, in about a second; the page
      answers while it works, and its memory comes back down after.
      _Saved in 0.45 s in Chromium and 0.51 s in Firefox. A timer of 10 ms was late by 53 ms at
      worst in Chromium and by 219 ms in Firefox: whether that pause is felt is a step of Jamie's
      validation._
- [ ] In light and in dark, and in Firefox: the tools, the crop's shade and the panels read
      well, and a save writes the same kinds.
      _A save wrote the same kinds in both browsers (driven). How it reads is a look, which no
      script has: the orchestrating agent read the walk's screenshots of the crop and the resize
      panels in light and in dark, in both browsers, and found each legible. Jamie's validation has
      the step._

---

## Sign-off

- [x] All sections pass, or every failure is a bullet in the stage's
      `docs/devlogs/stage<N>/followups.md` before the walk is called done.
