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
- 2026-12-06 (the journal keeps bytes by link): a delete that carries the writer's own `base` is
  sent at that base, not at the kept file's version. A file replaced between the keep and the
  delete by one at exactly the writer's version would leave a kept file that is not what was
  deleted. The explorer sends no base for a picture today.
  - Jamie, 2026-12-07: "yes, fix", put to him with the explorer's missing `base` for an open
    picture (under Phase 3), which is what would make this one live.
- 2026-12-06 (the journal keeps bytes by link): a bytes `create` is kept after it is written,
  by its path. A file replaced between the write and the keep is what gets kept for redo. An
  undo would refuse as a conflict first; comparing the kept version with the one the write
  answered would close it.
  - Jamie, 2026-12-07: "yes, fix if easy".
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
- 2026-12-06 (the pane edits bytes): Save, "Save a copy" and the banner for an editor of bytes
  have not been tried in a browser. No format names such an editor until the image editor, in
  phase 4, where they are tried by hand.
  - **Carried** to phase 4 (Jamie, 2026-12-07: "I assume the 6th requires the image editor so
    there is something to test?"). It does: the sample editor is for tests, and no page ships
    it. The image editor's build tries all three by hand in both browsers.
- 2026-12-06 (the pane edits bytes): after a copy lands, the pane clears "unsaved" before the
  page opens the copy. If that opening were ever declined, the original would show clean while
  it still held the edits. Nothing declines it today.
  - Jamie, 2026-12-07: "yes, build".
- 2026-12-06 (the pane edits bytes), older than it: with a dialog open, Ctrl+S still reaches the
  pane's Save. And the explorer's rename or delete of an open picture sends no `base`, since
  the pane answers a version for a text session alone.
  - Jamie, 2026-12-07: "yes, fix", to each of the two. With the "Save a copy" dialog open on
    a JPEG, Ctrl+S would write over the original.
- 2026-12-06 (a file brought into the folder): after a cancelled run the Commit count is one too
  high for about a second. `/api/status` lists the temporary file the server is still removing,
  where the listing and the watcher pass over it.
  - Jamie, 2026-12-07: "build".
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
