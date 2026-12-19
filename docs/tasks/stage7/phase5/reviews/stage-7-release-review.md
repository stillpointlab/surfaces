---
column: done
pr: 253
completed: 2026-12-09
created: 2026-12-08T12:45:00-07:00
tags: [formats, local-host, host-contract, code]
---

# Stage 7 Release Review — 2026-12-08

> The review the stage's close asks for, as stage 6's was
> ([card](../../../stage6/phase6/reviews/stage-6-release-review.md)): a read of everything the
> stage added, looking for what would block a release. By the claude agent that orchestrated the
> stage. It changes no code. The walk of the built local host is its own card, and what it
> found is [below](#the-walk).

Scope: surfaces `main` at `a890f49` against the tag `stage6-complete`: 133 files, 15,228 lines
added and 380 removed. Under `packages/` that is 12,878 lines: the local host 6,404 (its server
3,225, its page 2,974), the image format's package 4,768, and `common` 1,706. Context Manager
has no code of the stage: the editors are in the local host alone. Two passes:

- **Five readers, one area each,** Opus 5.5 sub-agents with none of the build's context and the
  same brief: the bytes write on the server; the journal that keeps bytes by link; the bytes
  editor contract and the pane that drives it; a file brought into the folder; the image editor
  and the JPEG turned by its tag. Each was told what counts (a security hole, loss of a person's
  work, a crash or a hang, a regression, a contract not kept) and what is known (the stage's
  log with its rulings, each spec's "As built"). Each ran the built host over a scratch folder
  of its own. Three returned "no blocker"; the pane's and the image editor's each named one.
- **Every High and Medium checked again** by the orchestrating agent before it was written
  here: by the reader's own script run again, or by a script of its own through the built
  host's page, in Chromium 159 and Firefox 159. Each finding says which. One was narrowed: the
  size the image editor's reader used for H2 is one the page refuses, and a size the page
  allows was tried.

Not reviewed: Safari, macOS and Windows, a disk that is full, a file system without hard links,
and the tests themselves.

Overall / Verdict: **nothing here is Critical; three findings are High,** and each of the three
ends with a file on disk that is not what the person believes it is. An undo made while a save
is on its way leaves the edit in the file and the page saying nothing is unsaved (H1).
Chromium writes a smaller picture than was asked for when a WebP or a JPEG is enlarged past its
encoder's limit, over the original, and says nothing (H2). And a second account with a hand in
the served folder can turn a save into a change of permissions on a file outside it (H3). No
way was found for another origin or a request without the secret to write a file, for a path
to leave the folder through the raw `PUT`, for a written file or a file's name to run script
in the page, for one file to be written over another by a file brought in, or for an undo to
write over a file a person has since changed. The JPEG's tag was tried hardest and held: 680
saves over every starting orientation, and 29 hostile files, each decoding to the right
picture with one byte changed or 36 added. What was found is at the seams the stage opened: a
save that now takes seconds where a text save took none (H1, M2, M3, M4), a temporary file
that now lives for the length of an upload (H3, M1), and a browser's encoder or decoder
believed about what it made (H2, M6).

---

## High

### H1. An undo made while a save is on its way leaves the edit in the file, and the page clean

- **Where:** the contract, `packages/common/src/contracts.ts:115-118` and `:136-139` ("a count
  older than the latest edit is ignored"); the image editor,
  `packages/formats/image/src/editor/image-editor.ts:255-258` with `edits.ts:61-64`; the sample
  editor, `packages/common/src/testing/sample-bytes-editor.ts:169`; the suite's own case,
  `testing/bytes-editor.ts:255`; the pane, `packages/hosts/local/src/client/pane.ts:487`.
- **What:** an editor's "clean" state moves only when `markSaved` is given the latest count. A
  person edits, presses Save, and while the picture is encoded or sent, undoes the edit in the
  editor. The editor is back at the state it was given, so it says "nothing unsaved". The save
  lands, `markSaved` carries the older count, and it is ignored. The file holds the edit; the
  editor shows it undone and says it is clean.
- **Impact, reproduced** with nothing held back, in both browsers: a PNG of 24 megapixels,
  Flip across, Ctrl+S, Ctrl+Z 0.2 to 0.3 s later. The save landed about three seconds after.
  The file on disk held the flip; the page showed no unsaved mark, Save was disabled, and
  leaving asked nothing. A save over a file is not a step of the journal, so the page has no
  way back. The image editor's reader found the same from the other side (an edit made during
  the save, then two undos). The text pane does not have this: it compares what the editor
  holds with what it sent. First run by the pane's reader; run again by the orchestrating agent.
- **Fix:** change what the contract says `markSaved(edit)` means: the file now holds the state
  `getBytes` answered for that count. The editor keeps that state (the image editor: the
  transform `getBytes` read) and makes it its clean state, then says whether what it holds now
  differs from it. The suite's "stale count is ignored" case becomes a case for an undo between
  `getBytes` and `markSaved`. The sample editor and the README follow.

### H2. Chromium writes a smaller picture than was asked for, over the original, and says nothing

- **Where:** `packages/formats/image/src/editor/picture.ts:176-194` (`encode` checks that the
  blob is not empty and is of the kind asked for, and not its size), `kinds.ts:153-156` (one
  bound for every kind), `image-editor.ts:445` (the resize's check).
- **What:** the resize allows a side of up to 65,535 pixels for every kind. Chromium's WebP
  encoder writes at most 16,383 pixels a side and its JPEG encoder 65,500, and each cuts the
  picture to that with no error. Firefox refuses both, and the editor then says so in words.
- **Impact, reproduced** through the built host's page: `quarters.webp` resized to 20,000 ×
  4,000 and saved. In Chromium the page showed nothing unsaved and no error, and the file on
  disk was 16,383 × 4,000. In Firefox: "The browser wrote no WebP for this picture, so nothing
  was saved.", and the file as it was. A lossless WebP at 4,000 × 20,000 came out 4,000 ×
  16,383. A JPEG at 65,535 × 1,525 came out 65,500 × 1,525. The reader's own size (20,000 ×
  13,333) is over the 100 megapixels the page allows; the sizes here are ones it allows. It
  takes an enlargement past 16,383 pixels on one side, so a panorama, not a photo.
- **Fix:** after the encode, read the size from the written file's first bytes, with the
  reader the editor already has, and refuse a save whose size is not the one asked for. That
  catches any encoder's silent change. And give each kind its own longest side, refused at the
  resize in words, and said in the README.

### H3. A second writer in the folder can turn a save into a change of permissions outside it

- **Where:** `packages/hosts/local/src/server/port.ts:911` (`freshFile` sets the bits with
  `chmod` by path) and `:783` (the received file is made in the served folder, mode `0666`
  less the umask).
- **What:** a raw `PUT` streams its body into `.<name>.surfaces-tmp-<hex>` in the folder for
  the length of the upload, where anyone who can list the folder sees it. When the body is
  whole the port gives that path the replaced file's permission bits, and `chmod` follows a
  symbolic link, then renames whatever is at that path over the file.
- **Impact, reproduced** by the reader's script, run again: during a four-second upload over
  `bait.png` (mode `0777`), the temporary file was replaced by a link to a file outside the
  folder with mode `0600`. The host answered 200. The outside file was `0777`, `bait.png` was
  a link leading out of the folder, and the picture sent was nowhere. It needs no secret. It
  needs another account that can write in the served folder (a shared group folder), and a
  person saving a file there whose permission bits that account chose. That account then gets
  a file of the person's, anywhere, opened to it: a private key made readable. A text write has
  the same `chmod` by path, for microseconds; the bytes write holds the window open for the
  upload.
- **Fix:** make the received file `0600` and remember which file it is (device and inode).
  Before the rename, open it without following a link, check it is the same file, and set its
  bits through the open handle. That also closes L1.

## Medium

### M1. A host stopped during an upload leaves the partial file in the folder, out of sight

- **Where:** `packages/hosts/local/src/server/bin.ts:24-26` and `cli.ts:277-283` (the stop
  closes the connections and exits before `receive`'s cleanup at `port.ts:829-834` runs);
  `listing.ts:105` (the name is passed over).
- **What:** Ctrl+C while a picture saves or a file is brought in leaves
  `.<name>.surfaces-tmp-<hex>` in the folder. No start removes it. The tree, the Commit count
  and the watcher pass over the name, so the page never shows it; `git status` in a terminal
  does, and `git add .` would commit it. The README says a closed connection "leaves no
  temporary file".
- **Impact, reproduced** by two readers apart and run again: a 50 MB create at 5 MB a second,
  the host interrupted after two seconds: 10 MiB left, listed by `git status` as untracked,
  and by nothing in the page after a restart. Before the stage a temporary file lived for
  milliseconds.
- **Fix:** the port keeps the files it is receiving and removes them when the host stops. For
  a host that is killed, the run's process id in the temporary name, and a sweep at start of
  the names of runs that are gone, as the journal's kept files have.

### M2. Reload pressed while a save is on its way leaves the editor and the disk apart

- **Where:** `packages/hosts/local/src/client/pane.ts:1097-1138` (`reload`), `:481-487` (the
  save lands), `:1186` (Reload stays enabled while a save runs).
- **What:** under the "changed on disk" banner a person confirms Save, and while it runs,
  presses Reload and confirms. The editor is given the file as it was on disk; then the save
  lands and the pane takes the save's version as the one the editor holds.
- **Impact, reproduced** in both browsers with the save held back: the editor showed the other
  program's picture (50 × 50), the disk held the person's save (300 × 400), with no banner and
  nothing unsaved. The next edit and Save wrote the 50 × 50 over it with no question. It needs
  Reload confirmed before a slow save lands, so it is unlikely by hand.
- **Fix:** Reload is disabled while a save runs. And a save adopts its version and calls
  `markSaved` only if the editor has been given no new source since `getBytes`.

### M3. Cancel pressed after a file is wholly sent says nothing was kept, and the file lands

- **Where:** `packages/hosts/local/src/client/file-ops/bring-in.ts:244-256`;
  `packages/hosts/local/src/server/host.ts:759-792`.
- **What:** Cancel ends the page's request. Once the whole body has arrived the server goes on:
  it syncs the file to disk, puts it in place and records the step. The page sees only that its
  request ended.
- **Impact, reproduced** in Chromium: a file of 1.5 GB, Cancel pressed as its temporary file
  reached full size. The notice: "Stopped. No file was added. big.bin was stopped on its way,
  and nothing of it kept." The file was in the folder, whole, and the journal's top step was
  "Create big.bin". The window is the sync to disk, a second or more for a large file, which
  is when the line looks stuck.
- **Fix:** after a Cancel the page asks the host whether the file is there. If it is, it says
  the file was added before Cancel took effect, and counts it.

### M4. Any other notice during a run takes the run's line, and its Cancel with it

- **Where:** `bring-in.ts:211-217` (the line is drawn again only when the next file starts);
  `packages/hosts/local/src/client/page.ts:463-484` (one notice, the last writer wins).
- **What:** an Undo, a save or an app's notice during a run replaces the run's line.
- **Impact, reproduced** in Chromium: three files picked, Undo pressed while the large second
  one was sent. The notice read "Undone: Create small.bin" with no Cancel. A single large file
  could then be stopped only by closing the tab. The run ended "Added 3 files." though one had
  just been undone.
- **Fix:** the run's line is put back after another notice while the run is on its way, and
  the count at the end is of the files still there by the page's own steps. Or Undo and Redo
  are disabled during a run.

### M5. Kept files removed under a running host leave Undo stuck for the rest of the run

- **Where:** `packages/hosts/local/src/server/port.ts:311` (the sweep judges a run's folder by
  whether its process id is alive), `:1132` (the run's folder is made once), and
  `journal/journal.ts:771` (an undo that fails and is not a conflict stays on top).
- **What:** a host in another process namespace (a container with the home folder mounted)
  sees no such process and removes a running host's kept files at its own start. Anything else
  that empties `~/.cache` does the same. Then, in the running host: undo of the deleted picture
  fails, and stays on top of the journal, so no older step can be undone, text steps among
  them; every later delete of a picture asks "cannot be undone"; and every file brought in
  empties the journal.
- **Impact, reproduced** by the reader's script, run again, with a second host under
  `unshare`: two undos refused with "a file or folder on the way is gone", the older "Create
  older.md" out of reach, the next picture's delete refused as one that cannot be undone.
  `toolbox` and `distrobox` share the machine's process ids, so on this machine the likelier
  cause is a cache cleaner.
- **Fix:** an undo whose kept file is gone drops that step, says so, and leaves the older steps
  reachable. A keep that finds the run's folder gone makes it again. The sweep leaves a folder
  whose name carries another namespace or another machine.

### M6. A GIF opens past the editor's 100 megapixels

- **Where:** `packages/formats/image/src/editor/headers.ts:91-97` (`readGif` reads the size of
  the logical screen), `image-editor.ts:296-325` (the decoded size is not checked).
- **What:** a GIF's first frame may be larger than the screen its header names, and both
  browsers decode the frame at its own size.
- **Impact, reproduced** through the built host's page: a GIF of 108 kB, its header saying 100
  × 100, opened in Edit at 12,000 × 12,000 with every tool, in both browsers. The reader's file
  of 650 kB and 400 megapixels was decoded by both, and Firefox's process reached 6.4 GB as it
  saved a copy. A GIF is saved as a copy alone, so no file is written over; on a machine with
  less memory the tab would go.
- **Fix:** `readGif` reads on to the first frame and takes the larger of the two sizes. And
  the decoded picture's size is checked against the bound for every kind, and let go if over.

### M7. A save refused before its body is read is a network error in Firefox

- **Where:** `packages/hosts/local/src/server/host.ts:984-985` (the request checks answer
  before `rawPut`, and the body is not read away).
- **What:** the spec and the README say every refusal made before the body is read reaches the
  page with its code, and the raw `PUT` reads the body away for the refusals it makes itself.
  The request checks (the secret, the origin) come before it and do not.
- **Impact, reproduced** by the reader's script, run again: a page whose host was started
  again holds an old secret. Its save of 64 MiB got `403 HOST_TOKEN_REQUIRED` in Chromium
  after six seconds, and "NetworkError" in Firefox after twelve. So in Firefox a save after a
  restart says nothing of the address to open.
- **Fix:** the body of a refused raw `PUT` is read away before the answer, as for the other
  refusals.

### M8. In Firefox, a file that shrinks while it is sent holds the run with no end

- **Where:** `bring-in.ts:244`; `host.ts:759` (no limit on a body that has stopped arriving).
- **What:** Firefox says the file's first length, then stops sending without failing the
  request. Node cuts the request after 300 seconds, Firefox sends it again by itself, and it
  stops again. Chromium fails the request and the run goes on.
- **Impact, reproduced:** a file of 1.2 GB cut to 10 MB half a second in. The reader's run
  still read "Adding v.bin… 1 more after it." after 400 seconds; the orchestrating agent's
  after 75. Cancel ends it cleanly. It takes a file that another program is writing as it is
  brought in.
- **Fix:** the host refuses a raw `PUT` whose body has sent nothing for a time (30 seconds),
  as one that "stopped before it was whole". If Firefox sends that again too, the run is left
  as it is, since Cancel ends it.

### M9. The contract does not say an editor reads its file once

- **Where:** `packages/common/src/contracts.ts:100-123` and the README's section on an editor
  of bytes.
- **What:** the pane leaves an editor on its old address after a rename, under the "changed on
  disk" banner and after a save, and the raw route serves whatever is at that address now. The
  image editor keeps the bytes it read, so it is safe. A second editor that passed the suite
  and read its address again (to save memory on a large file) would, after a rename, read
  nothing, or another file now at the old name, and save that into the renamed file.
- **Impact:** by reading. No editor does this today.
- **Fix:** one rule in the contract and the README: an editor reads its address once for each
  source it is given, and `getBytes` answers from what it read. One case in the suite: a
  second request is refused, then an edit, `getBytes` and `markSaved` still work.

## Low

Each found by its reader, who ran it unless it says "by reading". None was run again by the
orchestrating agent.

**The bytes write**

- **L1. While a file arrives, its new bytes are readable by everyone.** The temporary file is
  made `0666` less the umask, and takes the file's own bits only when it is put in place. A
  private file's new content was readable for the length of its upload. Fixed with H3.
- **L2. A write may make a file with the host's temporary name,** which the page then never
  shows. `PUT /api/raw/.pic.png.surfaces-tmp-0123456789abcdef` answered 200, and the file was
  in no listing. Only the holder of the secret can, or a person who brings in a file so named.
- **L3. On a FAT disk the validator's tick is two seconds.** A JPEG turned by its tag keeps
  its size, so two windows that each turn and save one picture on a camera's card within two
  seconds share a validator, and the later save is written with no banner. By reading: no FAT
  disk was mounted. The log's closed entry on the validator speaks of milliseconds. The
  file's inode in the validator would close it, since every write is a new file.
- **L4. A received file can be left behind two more ways,** by reading: where the check of an
  app's lock or the journal throws after the body is received, and where the folder is moved
  by another program during the upload.

**The journal**

- **L5. Closing the terminal skips the cleanup.** Only an interrupt and a termination remove
  the run's kept files. A closed window or a dropped session sends a hangup, and up to 2 GiB
  of files a person deleted stay under `~/.cache/surfaces` until a host next starts.
- **L6. A delete can be written with no step and no question,** by reading: where the
  journal's read finds the file gone and it is back by the port's own check (a `git checkout`
  under way), the explorer's asking port writes the change as it was sent.
- **L7. Kept files are not let go when the port throws** in place of answering, by reading.
  The link stays until the host stops.
- **L8. On a served folder on another disk, a file brought in and "Save a copy" empty Undo,**
  as the spec says and the README tells. The page says only that the one file cannot be
  undone, not that the earlier steps went too.
- **L9. A picture of 2 MiB or less is read whole before it is kept.** The journal reads a
  file to learn it is not text. A folder of a thousand screenshots is read in full before its
  delete.

**The contract and the pane**

- **L10. "Save a copy" under a name with a `.` segment is written, and the dialog says it was
  not.** The browser makes `./x.png` into `x.png` before it is sent; the page then looks for
  the version under the name as typed, finds none, and says "The copy could not be saved."
  The copy is on disk and in the journal.
- **L11. Renaming a picture that is open in its Preview breaks the preview,** older than the
  stage. The pane rewrites the addresses in a note's pictures after a rename, and does so for
  every preview: the picture's own address becomes one that answers 404, and the pane says
  "Couldn't load this image." until the file is opened again.
- **L12. The log's last closed entry is wrong about the page.** It says the page sends the
  text kind of version for a file the host reads as text. For an SVG open in its Preview the
  explorer's rename sends the validator. The race it leaves open still needs a file of the
  same size and time.
- **L13. After a rename an editor of bytes keeps the old name,** by reading: `x.png` renamed
  `x.webp` in the explorer while it is open is then saved as a PNG's bytes under the new
  name. The log has the label; it does not have the kind.

**A file brought in**

- **L14. A drop on a nested repository's row lands inside it, out of sight.** "Add files…" is
  disabled there; a drop and a paste are not. The notice says "Added 2 files." and the tree
  shows no row for them.
- **L15. A file git ignores lands and opens, and has no row.** The notice does not say it is
  ignored.
- **L16. A name of more than 224 bytes cannot be brought in,** though the disk allows 255:
  the temporary name adds 31. About 75 characters of Japanese. New file has had the same
  limit since stage 6.
- **L17. The notice grows without bound.** 150 files dropped twice made it 5,431 pixels tall;
  the tree had no height left and the close button was off the screen.
- **L18. A name is not kept apart from the words around it.** A name holding a right-to-left
  override reversed the rest of its line in the notice.
- **L19. A file dropped on the code editor is read whole and typed in,** older than the
  stage: it is CodeMirror's own handling, and the page leaves an editor's drop to the editor.
  A text file of 150 MB went in, in about a second. A drop meant for the tree that misses it
  lands here.

**The image editor**

- **L20. The whole file is read before its first bytes are checked.** A file of 1.5 GB named
  `.png`, with a small picture's header, took 20 s to open in Chromium and 39 s in Firefox,
  whose process reached 6.3 GB. The bound is on pixels, not on bytes.
- **L21. A malformed EXIF block that Firefox stops reading, at a half turn.** Where a broken
  entry comes before the orientation in an unsorted directory, Firefox ignores the tag and
  Chromium reads it. At a quarter turn the editor's size check sees it and encodes; at a half
  turn the sizes agree and the tag is set, which Firefox then does not read. A hand-made file;
  cameras write sorted directories. It is the kind the log closed for the first `APP1`.

**Found by the fixes of the Highs,** by reading, by the sub-agent that built H3's
([#254](https://github.com/stillpointlab/surfaces/pull/254)). None was run.

- **L22. A file system that gives a file a new inode number on a rename would have every
  save refused,** text among them, once #254 is in: the host knows its own file by device and
  inode, and checks the target after the rename. Some FUSE mounts and SMB with `noserverino`
  may be such. No such mount was tried.
- **L23. The journal's restore of a file's bits after an undo sets them by name,** after an
  `lstat`, in a window of microseconds. It is H3's pattern, with no upload to hold it open.
- **L24. In a folder with a default ACL a new picture and a new note may get different
  bits:** since #254 a new picture's come from the umask, where a new note's follow the ACL.
- **L25. The old file kept aside during a write sits at a temporary name too.** A second
  writer who swaps it before a failed write is taken back has their file put in place. No
  bits change, and that writer could replace the file itself.

**Found by the fixes of the Mediums,** by the sub-agent that built M6's and L20's
([#257](https://github.com/stillpointlab/surfaces/pull/257)), which ran it.

- **L26. The image preview has no bound on a picture's size,** older than the stage: it hands
  the file's address to an `<img>` and checks nothing. The GIF of 400 megapixels that the
  editor now refuses, opened in its Preview, took Chromium from 463 MB to 4,033 MB at its peak
  and Firefox from 821 MB to 2,342 MB. Preview is the view a click on a file opens.

## Read and held

- **Who may write:** a raw `PUT` without the secret, from another origin, with no origin,
  from the same site, or with another host's name is refused, before any route; a preflight
  gets no permission. The order of the checks before the body is the README's, M7 aside.
- **Where a write may land:** `..` in every encoding tried, an absolute path, a backslash, a
  NUL, `.git` in its disguises, and a link that leads to a folder or a file outside, into
  `.git`, or nowhere, are each refused for a create and for a write.
- **What a written file can do:** the raw route sends a sandbox policy and `nosniff` on every
  answer, and refuses to be a script, a style or a worker. A file's name was never run as
  markup: in the notice, the tree, the title, the pane, the dialogs or the SVG preview, for
  names of HTML and an SVG holding script, in both browsers.
- **One file over another:** a create is a link, which fails where the name is taken. Two
  tabs that each dropped fifteen files of one name left thirty files with thirty contents.
- **A cut upload:** a request ended by the page, a body shorter than its length, and a body
  that stalls each left no temporary file and the old file whole. Five writes at one
  validator: one landed and four were refused. Twenty creates of 50 MB at once: all landed,
  with memory at 175 MB and no handle left open.
- **Undo:** a deleted picture came back with its bytes, its inode and its bits, and a clean
  `git status`. An undo never wrote over a file changed since: a taken name refuses the
  link, and a kept file changed in place by another program was refused as a conflict. The
  host's own writes always replace a file and never write into it. A dropped step's kept file
  was let go in every case tried. The bounds hold at 2 GiB to the byte. The run's folder is
  the person's alone (`0700`).
- **Leaving with edits:** another file, Preview, Back and closing the tab each ask first. A
  second Save does nothing. Ctrl+S with a dialog open saves nothing. A change on disk under
  edits raises the banner and keeps them, and a second change during that save is refused.
- **The JPEG's tag:** files at each of the eight orientations in both byte orders and one
  with no EXIF block, ten sequences of turns and flips each, saved in both browsers, 680
  saves: each decodes to the expected picture in Chromium, Firefox, Pillow and ImageMagick,
  against a reference made apart, with one byte changed or 36 added. 29 hostile JPEGs (false
  lengths, a directory outside its block or pointing at itself, the tag in odd shapes or
  twice, a file cut in its scan, a second picture after the first, a progressive file) were
  each tagged by one byte or encoded, decoded right, and read nothing past their end.
- **The edits:** 20,000 random sequences of crops, turns and flips against a model of the
  pixels, and 240 through the real save in each browser, exact. Pictures at the bound opened
  and saved exactly.
- **Kinds:** judged from the first bytes in the order the browsers do. A moving PNG, WebP
  and GIF, an SVG under a picture's name, an empty file and a cut one are each refused in
  words.

## Not checked

- Safari, touch, a Mac's keys, and a machine with little memory: every large picture was
  tried on one with 46 GB.
- A real drag from the desktop or from another page, and a real paste of files in Firefox: a
  script's events carry no files there.
- A disk that is full, a FAT disk, and a file system without hard links.
- A real camera's file with a maker's note, and a JPEG with a second picture listed in it
  (MPF) and no EXIF block: by reading, the 36 bytes written in would leave that list's
  address 36 short.
- A crop or resize box that is open and not applied is dropped by a change on disk or by
  leaving, with no question: it is not an edit under the contract. Noted by the pane's
  reader, not run.
- M9 and the Lows marked "by reading" were not run.

---

## Decided

Jamie, 2026-12-08 and 2026-12-09, on the Highs and the Mediums, then on the Lows one at a time.

**The Highs and the Mediums:** "I agree we should fix all nine Mediums, for lows fix the cheap
ones and bring the rest one at a time". The Highs' fixes were built before he ruled, since each
needed fixing whatever was ruled. H1 changes the bytes editor contract he ruled on in phase 3:
"H1 chagnes sound fine".

**The cheap Lows,** chosen by the orchestrating agent and told to him: L1, L2, L4, L5, L6, L7,
L8, L10, L11, L12, L14, L17, L18 and L23.

| Finding                     | Ruling                                                                                                                                                                                                                                        | Where                                                                                                                           |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| H1, H2                      | Fix.                                                                                                                                                                                                                                          | [#255](https://github.com/stillpointlab/surfaces/pull/255)                                                                      |
| H3, L1                      | Fix.                                                                                                                                                                                                                                          | [#254](https://github.com/stillpointlab/surfaces/pull/254)                                                                      |
| M1, M5, M7, M8              | Fix.                                                                                                                                                                                                                                          | [#258](https://github.com/stillpointlab/surfaces/pull/258)                                                                      |
| M2, M4, M9                  | Fix.                                                                                                                                                                                                                                          | [#259](https://github.com/stillpointlab/surfaces/pull/259)                                                                      |
| M3                          | Fix. The page asks the host after a Cancel, and the host writes nothing for a request that has ended.                                                                                                                                         | [#259](https://github.com/stillpointlab/surfaces/pull/259), [#258](https://github.com/stillpointlab/surfaces/pull/258)          |
| M6                          | Fix.                                                                                                                                                                                                                                          | [#257](https://github.com/stillpointlab/surfaces/pull/257)                                                                      |
| L2, L4, L5, L6, L7, L23     | Cheap: fixed. L4's second case, a folder moved by another program during an upload, is left.                                                                                                                                                  | [#258](https://github.com/stillpointlab/surfaces/pull/258)                                                                      |
| L8, L10, L11, L14, L17, L18 | Cheap: fixed.                                                                                                                                                                                                                                 | [#259](https://github.com/stillpointlab/surfaces/pull/259)                                                                      |
| L12                         | Cheap: the log's entry is corrected. Told of it, 2026-12-09, he let the entry's ruling stand: "keep close".                                                                                                                                   | the [log](../../../../devlogs/stage7/followups.md#phase-4)                                                                      |
| L3                          | "close".                                                                                                                                                                                                                                      |                                                                                                                                 |
| L9                          | "close".                                                                                                                                                                                                                                      |                                                                                                                                 |
| L13                         | "close". The kind a save writes comes from the file's bytes and never its ending, so only the editor's label and the ending a copy is offered go stale.                                                                                       |                                                                                                                                 |
| L15                         | "let's build, but also have a seed for "show hidden files" feature so we can see things normally hidden".                                                                                                                                     | [#259](https://github.com/stillpointlab/surfaces/pull/259); the [seed](../../../unassigned/seeds/files-the-tree-hides-shown.md) |
| L16                         | "build".                                                                                                                                                                                                                                      | [#258](https://github.com/stillpointlab/surfaces/pull/258)                                                                      |
| L19                         | "let's drop it", and then "yes, drop meant to ignore the file": a file dropped on a text editor does nothing.                                                                                                                                 | [#263](https://github.com/stillpointlab/surfaces/pull/263)                                                                      |
| L20                         | "build, we should acoid downloading the full content of files larger than we support". A file over 512 MiB is not read, and one its first bytes refuse is not read past them. On the limit, 2026-12-09: "lets keep 512 and see if we hit it". | [#257](https://github.com/stillpointlab/surfaces/pull/257)                                                                      |
| L21                         | "close".                                                                                                                                                                                                                                      |                                                                                                                                 |
| L22                         | "close", with a line in the README on what the refusal means on such a file system.                                                                                                                                                           | [#258](https://github.com/stillpointlab/surfaces/pull/258)                                                                      |
| L24                         | "close".                                                                                                                                                                                                                                      |                                                                                                                                 |
| L25                         | "close".                                                                                                                                                                                                                                      |                                                                                                                                 |
| L26                         | "build".                                                                                                                                                                                                                                      | [#264](https://github.com/stillpointlab/surfaces/pull/264)                                                                      |

**In all,** of the 38 findings: the 3 Highs, the 9 Mediums and 18 Lows were fixed, one Low was a
log entry corrected (L12), and 7 Lows were closed (L3, L9, L13, L21, L22, L24, L25). The fixes of
#254, #255, #257, #258 and #259 were run together before they merged, on 2026-12-09: the check
passed with 5,050 tests, the image package's browser run with 116, and a Cancel pressed after a
file of 1.5 GB was wholly sent left no file and no step, in Chromium and Firefox (M3's two
halves).

## The walk

By an Opus 5.5 sub-agent's Playwright drivers, on 2026-12-09, at `b7e093f`: `main` with every
fix of this review in it, the last two ([#263](https://github.com/stillpointlab/surfaces/pull/263)
and [#264](https://github.com/stillpointlab/surfaces/pull/264)) merged in by hand, and the same
code as `main` once they had merged. It is the ticked copy in this phase's
[tests](../tests/local-host-release-walk.test.md): the fifteen sections of the
[release walk](../../../unassigned/tests/local-host-release-walk.test.md), which gained its
sections 14 (files brought in) and 15 (the image editor) and a step for each fix here that a
person can see, in Chromium 159, and sections 11 to 15 in Firefox 159 too. There was no walk
before the fixes: each High and Medium was run before and after its fix, by the fixing agent and
again by the orchestrating agent.

- **Sections 1 to 12, 14 and 15:** every step driven passed, in both browsers where both ran.
  Among them the fixes here: an edit undone while its save is on its way (H1), a WebP resized
  past its encoder's limit refused in words (H2), a host stopped mid-upload leaving nothing
  (M1), Reload not to be pressed while a save runs (M2), a Cancel pressed once a file of 1 GiB was
  wholly sent leaving no file and no step (M3), a file of 600 MiB under a picture's ending
  refused in 0.1 s (L20), a file dropped on a text editor changing nothing (L19), and a picture
  of 400 megapixels refused by the preview with the browser's memory flat (L26).
- **13.7, the fast drag on `text.pdf`:** did not pass by script, as at stage 6. A drag in three
  moves loses the line's last letters and one in forty takes the whole line; a hand's passed in
  Jamie's validation of stage 6. It is the behaviour that validation found and closed "as
  designed": a selection in pdf.js takes the letters the pointer crosses, and three moves jump
  past the line's end. The pool's card now asks for a drag that passes over every letter.
- **Not driven:** a second screen (13.4), VoiceOver (13.10), Safari, a browser's offer to save a
  PDF's password, a sound heard, and how the image editor reads in light and dark (15.16), which
  went to Jamie's validation. In Firefox a script's drop carries no folder and brings none of
  the browser's own handling, and its paste carries no file: those halves are Chromium's alone,
  and a real drag from the desktop is Jamie's validation.
- **Section 0:** [CI run 48404946592](https://github.com/stillpointlab/surfaces/actions/runs/48404946592)
  on `main` at `488cbb4`, the merge of the last fix, started on Jamie's word: every package's
  browser tests, 161 passed and 6 skipped, in 51 s.
- **The validation card** was driven beside it: every step of its sections 2 and 3 that a script
  can drive passed in both browsers, and section 1 in Chromium.
- **The cards were corrected** where the walk showed their words off: the validation card's
  `art` folder was empty, so the tree had no row for it; "Save a copy" on a GIF offers
  `<name> copy.png` where a PNG of its name is there; a folder git ignores whole has no row to
  drop on.
- **Seen beside it,** in the [stage's log](../../../../devlogs/stage7/followups.md#phase-5): a
  save refused for want of permission is answered with status 500, its words right; the page's
  look for a file after a Cancel shows as 404s in the console; in Firefox the page paused for up
  to 0.2 s while a picture of 24 megapixels was saved.
- **A test of H3's fix fails now and then in CI** (twice in about twelve runs since #254
  merged): on ext4 a file made after another is removed can be given its inode number, so the
  host takes another program's file for the one it made. A link is still refused. It is fixed
  in [#269](https://github.com/stillpointlab/surfaces/pull/269), which holds each file the host
  makes open until it is in place; the log has what it allowed and how the fix was shown.
