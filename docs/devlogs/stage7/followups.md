# Stage 7 Follow-ups

Write-ahead log of knowingly deferred work — short bullets appended at the moment of deferral, by
humans and agents alike. No triage, estimates, or owners at capture time. Reviewed at the next
stage's setup. See [devlogs](../README.md#follow-up-wal).

Opened 2026-12-03 at stage 7's setup. The [stage 6 WAL](../stage6/followups.md) was drained at
each phase's close, and its last phase's fifteen entries were ruled on 2026-12-02. Five of its
entries are carried on
[Jamie's validation card](../../tasks/stage6/phase6/tests/stage-6-validation.test.md), which was
still to do on that day, with stage 6's tags and transcript. Nothing is carried here.

The log is drained at each phase's close, and a phase carries on at most three entries (the
[media previews brief](../../tasks/stage6/phase1/briefs/media_previews.md), kept by the
[media editors brief](../../tasks/stage7/phase1/briefs/basic_media_editors.md)).

## Phase 1

## Phase 2

- 2026-12-06 (the bytes write): a bytes version is the file's size and time. Where the file
  system's clock is coarse (a few milliseconds on older kernels), two writes of one size inside
  one tick share a validator, and a stale `If-Match` between them would pass. The spike's
  ruling 2 accepted the rare same-size, same-time file; the suite's stale cases use other sizes.
  - Closed 2026-12-07 (Jamie: "close").
- 2026-12-06 (the bytes write): a body refused before it is read is still read away whole, so
  a script that declares 100 GiB is answered 413 at once and then has all of it taken and
  dropped. The page's `putBytes` refuses such a file with no request.
  - Closed 2026-12-07 (Jamie: "close").
- 2026-12-06 (the bytes write): a failure of the write that is not a full disk (a folder that
  cannot be written) answers 500 and does not read the body away, so a browser still sending
  may report a network error and not the answer.
  - Jamie, 2026-12-07: "yes, fix".
  - Built 2026-12-07 ([#246](https://github.com/stillpointlab/surfaces/pull/246)): it answers `HOST_WRITE_FAILED` with the reason, the code a text
    write there answers, and the rest of the body is read away. Sent 64 MiB into a folder made
    read-only, Chromium and Firefox each received it in under 400 ms.
- 2026-12-06 (the bytes write): `curl` is answered `100 Continue` by Node before the route has
  checked anything, so it sends about 2 MB of a body that was never going to land. A
  `checkContinue` listener in `node-http.ts` could refuse first.
  - Closed 2026-12-07 (Jamie: "agree - close, sounds like a minor annoyance in cli testing
    harness"). Only a program that sends `Expect` meets it; a browser does not.
- 2026-12-06 (the bytes write), older than it: a `move` with no content answers the file's
  SHA-256, hashing it under the write lock (about 2 s for 2 GiB), and so answers a text's kind
  of version for a film.
  - Jamie, 2026-12-07: "build - what is the plan though, background worker or other?". No
    worker: a file over the text bound is never read as text, so its move answers the bytes
    version, which is one `stat`, and hashes nothing.
  - Built 2026-12-07 ([#246](https://github.com/stillpointlab/surfaces/pull/246)). A rename keeps the file's time, so the version answered is the
    one the file had. A file at or under the bound answers its SHA-256, as before.
- 2026-12-06 (the journal keeps bytes by link): a delete that carries the writer's own `base` is
  sent at that base, not at the kept file's version. A file replaced between the keep and the
  delete by one at exactly the writer's version would leave a kept file that is not what was
  deleted. The explorer sends no base for a picture today.
  - Jamie, 2026-12-07: "yes, fix", put to him with the explorer's missing `base` for an open
    picture (under Phase 3), which is what would make this one live.
  - Built 2026-12-07 ([#246](https://github.com/stillpointlab/surfaces/pull/246)): a writer's `base` of the bytes kind that is not the kept file's
    version refuses the step as a conflict, and nothing is kept. One of the text kind cannot be
    compared with a file the journal never read, and is sent as it is.
- 2026-12-06 (the journal keeps bytes by link): a bytes `create` is kept after it is written,
  by its path. A file replaced between the write and the keep is what gets kept for redo. An
  undo would refuse as a conflict first; comparing the kept version with the one the write
  answered would close it.
  - Jamie, 2026-12-07: "yes, fix if easy".
  - Built 2026-12-07 ([#246](https://github.com/stillpointlab/surfaces/pull/246)): it was easy. A kept file whose version is not the one the write
    answered is let go, and the create stands with no step and says `unkept`.
- 2026-12-06 (the journal keeps bytes by link): while its step lives, a file brought back by an
  undo shares its inode with the kept file and has a link count of 2. A program that minds
  the count would see it.
  - Closed 2026-12-07 (Jamie: "close"). A program that writes such a file in place changes
    the kept one too; the journal then finds another version and refuses the step as a
    conflict.

## Phase 3

- 2026-12-06 (the bytes editor contract): `describeFormatDescriptor` decides an editor's content
  check by the descriptor's `needs`, not the entry's. Nothing runs a descriptor whose editor has
  its own `needs` through that suite yet; the SVG's is the local host's.
  - Jamie, 2026-12-07: "build".
  - Built 2026-12-07 ([#246](https://github.com/stillpointlab/surfaces/pull/246)): the suite reads `needsOf`, gives each entry what it needs alone,
    and is run over a descriptor of the SVG's shape. The local host's own SVG descriptor is
    still not run through it.
- 2026-12-06 (the pane edits bytes): Save, "Save a copy" and the banner for an editor of bytes
  have not been tried in a browser. No format names such an editor until the image editor, in
  phase 4, where they are tried by hand.
  - **Carried** to phase 4 (Jamie, 2026-12-07: "I assume the 6th requires the image editor so
    there is something to test?"). It does: the sample editor is for tests, and no page ships
    it. The image editor's build tries all three by hand in both browsers.
  - Done 2026-12-07, by the image editor's build: Save, "Save a copy" and the banner, each by
    hand in Chromium 159 and Firefox 159, light and dark
    ([its "As built"](../../tasks/stage7/phase4/specs/the-image-editor.md#as-built)).
- 2026-12-06 (the pane edits bytes): after a copy lands, the pane clears "unsaved" before the
  page opens the copy. If that opening were ever declined, the original would show clean while
  it still held the edits. Nothing declines it today.
  - Jamie, 2026-12-07: "yes, build".
  - Built 2026-12-07 ([#246](https://github.com/stillpointlab/surfaces/pull/246)): the pane no longer clears it. The page opens the copy without
    asking, and the original shows unsaved until the copy is open.
- 2026-12-06 (the pane edits bytes), older than it: with a dialog open, Ctrl+S still reaches the
  pane's Save. And the explorer's rename or delete of an open picture sends no `base`, since
  the pane answers a version for a text session alone.
  - Jamie, 2026-12-07: "yes, fix", to each of the two. With the "Save a copy" dialog open on
    a JPEG, Ctrl+S would write over the original.
  - Built 2026-12-07 ([#246](https://github.com/stillpointlab/surfaces/pull/246)): while one of the page's dialogs is open, Ctrl+S saves nothing;
    and the pane answers the validator of a file given by its URL, so the explorer sends it.
    Tried by hand with the New file and Rename dialogs. The "Save a copy" dialog is by test,
    until the image editor can open it.
- 2026-12-06 (a file brought into the folder): after a cancelled run the Commit count is one too
  high for about a second. `/api/status` lists the temporary file the server is still removing,
  where the listing and the watcher pass over it.
  - Jamie, 2026-12-07: "build".
  - Built 2026-12-07 ([#246](https://github.com/stillpointlab/surfaces/pull/246)): the changes git reports pass over a write's temporary file by
    the listing's own rule.
- 2026-12-06 (a file brought into the folder): a name found taken by the host, after the
  listing said it was free, sends the whole file again under the next name, since an early
  refusal reads the body away.
  - Closed 2026-12-07 (Jamie: "close").
- 2026-12-06 (a file brought into the folder): not shown by any script: that a browser stays on
  the page when a hand drops a file on the pane, and that a drag ended with Escape clears the
  folder's mark. For Jamie's validation.
  - **Moved** to [the stage's validation card](../../tasks/stage7/phase5/tests/stage-7-validation.test.md),
    opened now to hold them (Jamie, 2026-12-07: "user validations held to stage close is fine,
    just make sure the user test task lists them", and "moving followups to the test task doc
    and tracking its completion as a single item is also valid"). Both are steps there. What
    this log carries from here on is one item, the card's sign-off, however many steps are
    moved to it.

## Phase 4

- 2026-12-07 (the follow-ups' build, [#246](https://github.com/stillpointlab/surfaces/pull/246)), older than it: a text write, delete or move that
  carries a writer's own `base` is sent at that base, while the journal's inverse holds the text
  it read itself. A file replaced between the read and the write by one at exactly the writer's
  version would leave an undo that puts back text that was not there. It is the race the same
  build closed for bytes. Found by reading; no test shows it.
  - Jamie, 2026-12-08: "build".
  - Built 2026-12-08 ([#251](https://github.com/stillpointlab/surfaces/pull/251)): a writer's
    own base of the text kind must be the version the journal read, or the step is refused as
    a conflict, and the change is sent at the version read. A base of the bytes kind given
    for a file read as text is the entry below.
- 2026-12-07 (the follow-ups' build), older than it: `HOST_WRITE_FAILED`'s message carries the
  server's temporary path in full (`open '/home/…/.name.surfaces-tmp-…'`), and the page shows
  it, for text and bytes alike. A text save into a folder made read-only shows it.
  - Jamie, 2026-12-08: "build".
  - Built 2026-12-08 ([#251](https://github.com/stillpointlab/surfaces/pull/251)): the
    message names the file that was saved and says why in words, from the error's code
    ("permission denied, EACCES"). Where a write could not be taken back, what is left is
    listed as paths in the folder.
- 2026-12-07 (the image editor): after "Save a copy", the explorer's Undo takes the copy away
  and the pane is left empty ("Select a file in the explorer."). The file the copy came from is
  not opened again.
  - Closed 2026-12-08 (Jamie: "close"). It is what the Undo of any newly made file that is
    open does.
- 2026-12-07 (the image editor), older than it: switching the view to Edit with the keyboard
  leaves the focus on the Edit button, for a text editor too. The pane moves the focus into an
  editor only when the tree opens a file in its Edit view, and after a copy lands.
  - Closed 2026-12-08 (Jamie: "close"). One more Tab reaches the editor, as in a tab control.
- 2026-12-07 (the image editor): the harness (`npm run dev`) cannot mount an editor of bytes.
  It reads every editor's `getContent()` and listens for `content-change`, so the image
  package's fixtures leave its editor out, and the editor is seen only in the local host.
  - Closed 2026-12-08 (Jamie: "close for now, that dev harness is probably more for agents
    working on formats and less for me doing validaton, etc.").
- 2026-12-07 (the image editor): `describeFormatDescriptor`'s editor case proves only that an
  editor of bytes settles. In jsdom its read of the file fails, and nothing in that suite
  checks what it holds; the bytes editor's own suite does, in the browser run.
  - Closed 2026-12-08 (Jamie: "this isn't a big deal because the browser pass will fail if
    that happens. If that is basically accurate, this is a close"). It is: jsdom has no server
    for the sample and decodes no picture, so the case passes on the ready signal alone, and
    the package's browser run checks the bytes.
- 2026-12-07 (the image editor): a save of 24 megapixels took 0.6 s in Chromium when measured
  by a probe in the page, and 1.4 to 1.6 s in the script that drives the checks by hand. The
  difference was not explained. Firefox took 0.6 to 1.0 s in both.
  - **Moved** to [the stage's validation card](../../tasks/stage7/phase5/tests/stage-7-validation.test.md)
    (Jamie, 2026-12-08: "Let's add to user validation and see how it feels"). He asked whether
    a folder in `/tmp`, which is kept in memory here, made one run faster. Both runs wrote to
    the same disk, under `~/.cache`, so that is not the cause.
- 2026-12-07 (the image editor): the crop's handles have pointer events of their own, since
  `common`'s pointer drag moves an item between containers and reports only the drop. A second
  editor with handles would want a drag that reports each move, in `common`.
  - Closed 2026-12-08 (Jamie: "close - crop handles feel distinct from other drag cases we've
    had").
- 2026-12-07 (a JPEG turned by its tag), older than it: Firefox 159 reads a JPEG's
  orientation from its first `APP1` segment alone. A file whose XMP packet comes before its
  EXIF block is shown unturned in Firefox and turned in Chromium, in the Preview and in the
  editor. And where a file has two EXIF blocks, the browsers and Pillow read the first, and
  ImageMagick the last. The editor encodes both kinds of file and does not set their tag.
  - Closed 2026-12-08 (Jamie: "as long as the functionality still works, if we fail to do
    the lossless rotate in some cases that is fine"). It works: such a file is turned and
    saved by an encode, from the picture as that browser showed it.
- 2026-12-07 (a JPEG turned by its tag): a turned JPEG was not opened in a desktop image
  viewer, which no script here drives.
  - **Moved** to [the stage's validation card](../../tasks/stage7/phase5/tests/stage-7-validation.test.md).
- 2026-12-08 (phase 4's fixes, [#251](https://github.com/stillpointlab/surfaces/pull/251)), older
  than it: a writer may give a base of the bytes kind (a validator) for a file the host reads
  as text. The journal's read gives no validator to compare it with, so the change is sent as
  it is, and the race the fix closed for a text base stays open for this one. The page sends
  the text kind for such a file, so nothing in it reaches this.
  - Closed 2026-12-08 (Jamie: "close").
  - Corrected 2026-12-08, by the [release review](../../tasks/stage7/phase5/reviews/stage-7-release-review.md)
    (its L12): the last sentence above is wrong. For an SVG open in its Preview the explorer's
    rename and delete send the validator, and the host reads an SVG as text. The race still
    needs a file of the same size and time put back between the journal's read and the write.
- 2026-12-08 (phase 4's fixes), older than it: where a write fails and the changes before it
  cannot be taken back, the temporary file of the change that failed stays on disk too. The
  message names the others and covers this one only by its closing line ("Other files kept on
  the way are beside them").
  - Closed 2026-12-08 (Jamie: "close").

## Phase 5

The [release review](../../tasks/stage7/phase5/reviews/stage-7-release-review.md)'s findings and
their rulings are on its card, under "Decided". What follows is what the fixes left.

- 2026-12-09 (the fix of the review's L26, [#264](https://github.com/stillpointlab/surfaces/pull/264)),
  older than the stage: a picture in a markdown note (`![](…)`) is a bare `<img>` in the note's
  preview, with no bound on its size. A note that names a picture of 400 megapixels would have
  it decoded in full. By reading; not run.
  - Closed 2026-12-09 (Jamie: "close").
- 2026-12-09 (the same fix): the preview's check reads a file's first 64 KiB and shows the
  picture where they do not give its size. A file that puts its size later (a JPEG with long
  segments before its frame header, a GIF with long extensions before its first frame) is shown
  as before the fix.
  - Closed 2026-12-09 (Jamie: "close").
- 2026-12-09 (the fix of L19, [#263](https://github.com/stillpointlab/surfaces/pull/263)): the
  code editor still draws its drop caret while files are dragged over it, though nothing can be
  dropped: CodeMirror draws it from an observer no handler stops.
  - Closed 2026-12-09 (Jamie: "close").
- 2026-12-09 (Context Manager's next pin): its `formatPreview.integration.test.ts` looks for the
  image preview's `<img>` right after mount. Since #264 the `<img>` comes after the check, so
  the test should wait for `whenReady()`.
  - Done 2026-12-17, in Context Manager's pin
    ([context-manager#1404](https://github.com/stillpointlab/context-manager/pull/1404)): the
    test waits for the preview's check. The same pin keeps the image editor off Context
    Manager's pages: only an editor that is given text is offered there.
- 2026-12-09 (the release walk), older than the stage: a save the file system refuses for want
  of permission is answered with status 500, which the browser's console shows as an error. The
  words on the page are right ("Could not write … (permission denied, EACCES); nothing was
  changed.").
  - Closed 2026-12-09 (Jamie: "close").
- 2026-12-09 (the release walk; the fix of the review's M3): after a Cancel the page looks for
  the file for a second, and each look that finds none shows in the browser's console as a 404,
  five of them. Nothing is wrong, and nothing shows on the page.
  - Closed 2026-12-09 (Jamie: "close").
- 2026-12-09 (the release walk): in Firefox the page paused for up to 0.2 s while a JPEG of 24
  megapixels was saved, against 0.05 s in Chromium.
  - **Moved** to [the stage's validation card](../../tasks/stage7/phase5/tests/stage-7-validation.test.md),
    whose step on the large photo now asks it of both browsers.
- 2026-12-09 (CI), of the fix of the review's H3 ([#254](https://github.com/stillpointlab/surfaces/pull/254)):
  the test "refuses a write when it is another file" failed twice in about twelve runs. The
  host knows the file it received by its device and inode number, and closes it once the body is
  in. On CI's ext4 a file made after that one is removed can be given its number, and the host
  then takes another program's file for its own. A link put there is still refused.
  - **Fixed** in [#269](https://github.com/stillpointlab/surfaces/pull/269): the host holds
    each file it makes open until it is in place, and a file that is open keeps its number. On
    an ext4 image mounted in user space H3's tests passed 0 runs of 220 without the fix and 220
    of 220 with it; on CI, four runs of four. What the flaw allowed is in that pull request:
    not H3's attack, but with two saves at once a second account in the folder could have one
    upload land at the other's path.
- 2026-12-09 (the fix above), older than it: an undo of a delete sets the file's bits by name
  once it is back. Between the two, another account that can write the folder could put a file
  of the person's at that name, and it would be given those bits. It is what the review's L23
  left: the journal does not know which file the host made, and closing it changes the contract
  between them. By reading.
  - Closed 2026-12-09 (Jamie: "close").
- 2026-12-09 (the same fix): a network disk was not tried. There another machine's removal
  frees a file's number even while the host holds it open. The README says so.
  - Closed 2026-12-09 (Jamie: "close").
- 2026-12-09 (the same fix): a test of the raw route or the journal leaves a file open past its
  end, most likely an answer's body never read. On a disk mounted in user space that held up the
  removal of the test's folder; on an ordinary disk nothing shows.
  - Closed 2026-12-09 (Jamie: "close").

### Jamie's validation

Jamie ran [the validation card](../../tasks/stage7/phase5/tests/stage-7-validation.test.md) on
2026-12-19, on a Mac, in Safari: a browser the stage did not try (the walk and every build ran
Chromium and Firefox). His notes are on the card. What they found:

- 2026-12-19 (the image editor, in Safari): a save of an edited WebP was refused: "The browser
  wrote image/png where WebP was asked for, so nothing was saved." Safari writes no WebP, and
  answers a PNG with no error. The refusal was right, and came only after the edits were made.
  - Built 2026-12-19 ([#280](https://github.com/stillpointlab/surfaces/pull/280)), for
    Jamie to rule on: the editor asks the browser, when it opens a JPEG or a WebP, whether it
    writes that type. Where it does not, the picture is saved as a copy, a PNG, and a line says
    so, as for a GIF. It makes what a WebP offers depend on the browser, which the table's own
    words had ruled out for a GIF; the other way to keep that rule is a copy alone for every
    WebP, in every browser.
- 2026-12-19 (the same): the same words on a save of a file he had as a JPEG. The editor names
  the type from the file's bytes and never from its ending, and asks for WebP only where the
  bytes are a WebP's, so that file was a WebP under a JPEG's ending. Read from the code; the file
  itself was not seen. A JPEG turned alone is not encoded at all, so the carried step (a turned
  JPEG in the desktop's viewer) was not reached, and is still to run with a JPEG.
- 2026-12-19 (the same): `moving.gif` opened with every tool and no line about its frames.
  Whether a picture moves was asked of `ImageDecoder` alone, which Safari does not have, so the
  file was taken as still. A moving PNG would have been saved over as its first frame.
  - Built 2026-12-19 ([#280](https://github.com/stillpointlab/surfaces/pull/280)): a GIF's,
    a PNG's and a WebP's frames are counted from the file's bytes first, in any browser.
- 2026-12-19 (a file brought in): Cmd+Z after a drop did nothing. The file opened in its Edit
  view with the focus in its editor, where the key is the editor's, and the image editor had
  nothing of its own to undo. The page's Undo button did take the file away. In every browser.
  - Built 2026-12-19 ([#280](https://github.com/stillpointlab/surfaces/pull/280)), for
    Jamie to rule on, since the spec he ruled said it opens "as New file opens what it made":
    one file brought in opens in its Preview with the focus on its row, where the key is the
    page's.
- 2026-12-19 (a file brought in, on a Mac): Escape pressed during a drag from the Finder took
  the "+" from the pointer, the drag went on, and the file was added on release. The page has no
  Escape of its own here and cannot have one: a browser sends a page no key while the system's
  drag runs. The card's step was written from Linux, where the desktop ends the drag at Escape
  and the browser tells the page the file has left. What Safari sends the page after an Escape
  is not known, and no agent here has a Mac to see it. Not built: a drop refused where no
  folder is marked was thought of and left, since Safari's order of events between rows is not
  known either, and a guess there could drop a file a person meant to add.
  - Closed 2026-12-20 (Jamie: accepted as macOS/Safari OS-drag behavior; no JS workaround. Cancel
    an unwanted drag by dragging off the tree onto the pane or outside the window, or undo an
    accidental drop immediately with `Cmd+Z` / `Ctrl+Z`, fixed in
    [#280](https://github.com/stillpointlab/surfaces/pull/280)).
- 2026-12-19 (the card): two steps were not run. The large photo (20 megapixels or more) was
  not tried. The other theme was not tried: the page follows the system's setting and has no
  switch of its own, and he would not change the system's for the step.
