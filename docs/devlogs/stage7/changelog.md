# Stage 7: Very Basic Media Editors Changelog

- **Dates:** 2026-12-03 – (open)
- **Stage Tag:** `stage7-complete`, at the stage's close

> Agent-drafted from evidence (merged PRs, git history, task cards). Appended per phase at phase
> close. Regenerable at any time; see [devlogs](../README.md). Reflections do NOT belong here — they
> go in `reflections.md`.

> The stage's theme is the
> [media editors brief](../../tasks/stage7/phase1/briefs/basic_media_editors.md): very basic
> editors for media, the image editor first, in the local host alone. Phase 1 opens the stage
> and writes the specs; phase 2 lets a host write a file that is not text, and lets the journal
> keep one; phase 3 says what an editor of bytes is, teaches the pane to drive one, and brings
> files into the folder; phase 4 is the image editor; phase 5 is the close.

---

## Phase 1: The stage opened, the image spike, and the specs (`stage7-phase1-complete`)

Range: 2026-12-03 – 2026-12-07. The stage opened before stage 6's tag, so the phase is not one
range between two tags: three of its merges
([#226](https://github.com/stillpointlab/surfaces/pull/226),
[#228](https://github.com/stillpointlab/surfaces/pull/228),
[#229](https://github.com/stillpointlab/surfaces/pull/229)) are older than `stage6-complete`
(`251e57b`), and two
([#235](https://github.com/stillpointlab/surfaces/pull/235),
[#236](https://github.com/stillpointlab/surfaces/pull/236)) are after it. Together: 14 commits
and six merges. All of it is words but the dependencies: 19 files under `packages/`, +37/−37.

### Shipped

- Stage 7 opened ([#226](https://github.com/stillpointlab/surfaces/pull/226)):
  - the [media editors brief](../../tasks/stage7/phase1/briefs/basic_media_editors.md), with
    Jamie's six answers to its first draft;
  - two seeds moved from the pool into the phase (very basic media editors, the basic image
    editor), and a new one in the pool, Export As with its settings;
  - Jamie's rulings on the spike on
    [writing bytes through the storage port](../../tasks/stage6/phase6/spikes/writing-bytes-through-the-storage-port.md),
    written onto its card;
  - [stage 7's log](followups.md) opened, and the board's pointer moved to stage 7.
- The dependencies brought up to date
  ([#228](https://github.com/stillpointlab/surfaces/pull/228);
  [spec](../../tasks/stage7/phase1/specs/the-dependencies-brought-up-to-date.md)).
- The spike [the image editor in the page](../../tasks/stage7/phase1/spikes/the-image-editor-in-the-page.md)
  ([#229](https://github.com/stillpointlab/surfaces/pull/229)), with his seven rulings, and the
  seed for an image editor that works off the page's main thread.
- Phase 2's two specs ([#235](https://github.com/stillpointlab/surfaces/pull/235)):
  [the bytes write](../../tasks/stage7/phase2/specs/the-bytes-write.md) and
  [the journal keeps bytes by link](../../tasks/stage7/phase2/specs/the-journal-keeps-bytes-by-link.md),
  with his five rulings. The same PR closed three loose ends of stage 6 in its changelog: its
  dates, the run behind CloudFront, and the full browser run on GitHub.
- Phase 3's three specs ([#236](https://github.com/stillpointlab/surfaces/pull/236)):
  [the bytes editor contract](../../tasks/stage7/phase3/specs/the-bytes-editor-contract.md),
  [the pane edits bytes](../../tasks/stage7/phase3/specs/the-pane-edits-bytes.md) and
  [a file brought into the folder](../../tasks/stage7/phase3/specs/a-file-brought-into-the-folder.md),
  with his six rulings.

### Decisions

Jamie's:

- **On the brief** (2026-12-03, its "Decided", 1 to 6): bringing a picture in is the host's
  work, in this stage; Save, and "Save a copy"; a small set that can be saved, written down and
  open to more; one JPEG profile, with Export As for later; an SVG has a source view and no
  more; the local host alone, and Context Manager end to end with bytes on images before any
  other editor of bytes ("I want end-to-end in CM with bytes on images before we add bytes
  editors").
- **On the image spike** (2026-12-03, 1 to 7): a lossless turn and flip for a JPEG "when
  possible"; 100 megapixels at most; a worker deferred; metadata dropped and said; sRGB; a
  16-bit PNG is a copy only, and the cases that offer a copy alone are listed; a lossless WebP
  stays lossless.
- **On phase 2's specs** (2026-12-06, 1 to 5): a bytes create is a step of the journal, and a
  bytes write is not; `HOST_NO_SPACE` is the local host's own, and a quota in Context Manager
  would be a code of its own; a raw `PUT` with no condition is refused ("let's refuse for now
  and see if any issues popup"); the journal's folder is the person's cache folder, Windows
  written for; the kept bound is 2 GiB.
- **On phase 3's specs** (2026-12-06, 1 to 6): the element says what it can save; after "Save
  a copy" the copy is open; it asks for the name, with one filled in; any file may be brought
  in, not pictures alone; a taken name gets a free one beside it; a paste is taken only while
  the focus is in the tree ("if a person focuses a folder, for example, and pastes then it
  landing in that folder as a new file makes sense").
- **On stage 6's loose ends** (2026-12-06): production behind CloudFront was run by him and
  shows the media previews; the iPhone step stays skipped.

### Testing & review

- The image spike ran every way of reading and writing a picture in Playwright's Chromium and
  Firefox, on a scratch server that sent the local host's page policy. Safari was not run.
- The orchestrating agent read phase 2's specs against main before they were ruled, and
  changed four things: the cheap checks come before the body; a `416` gains the `ETag`; the
  journal's folder is named by the run's pid, and only dead runs' folders are removed; a bytes
  create that cannot be kept is written with no step, and the answer says so.
- The full browser run by hand on GitHub at `251e57b`: 32 of 32.

### Deferred

- Nothing in the [follow-up log](followups.md#phase-1).

### At the phase's close

- The tag is on the merge of phase 3's specs (`21d0080`).
- The image editor's spec was not written in this phase: it waited for the bytes editor
  contract to be ruled, and is phase 4's first PR
  ([#243](https://github.com/stillpointlab/surfaces/pull/243)).
- Phase 2 and phase 3 were built before this close, as stacked pull requests on Jamie's word
  ("begin on next steps and deliver as stacked PRs"), and reached main in one merge.
- Two seeds stay in the phase's folder as cards to do: each closes with the phase that builds
  it.

---

## Phase 2: A host writes bytes, and the journal keeps them (`stage7-phase2-complete`)

Range: `ee8d975..ce4e7d8`, built 2026-12-06, merged 2026-12-07: 14 commits, 30 files,
+3,576/−219; under `packages/`, 27 files, +3,390/−201, in `common`'s host entry and the local
host. The two builds were a stack under phase 3's, and the whole stack reached main in one
merge (`8a1e635`), so the tag is on the journal's tip.

### Shipped

- The bytes write ([#237](https://github.com/stillpointlab/surfaces/pull/237);
  [spec](../../tasks/stage7/phase2/specs/the-bytes-write.md)):
  - a `PortChange` that writes or creates may carry `bytes`, a `Blob`, in place of text;
  - a file of bytes has its own kind of version, the raw route's validator (its size and
    time), where a text's is its SHA-256;
  - `PUT /api/raw/<path>` writes at `If-Match: <validator>` and creates at
    `If-None-Match: *`; with neither it is refused;
  - 2 GiB at most (`HOST_BODY_TOO_LARGE`, 413), and a check of the disk's room
    (`HOST_NO_SPACE`, 507);
  - every cheap check is made before the body is read, and a refused body is read away, so a
    browser that is still sending receives the refusal;
  - the page's `putBytes(path, blob, { base } | { create: true })`;
  - the storage port suite gains 21 bytes cases, run on the memory port and the node port.
- The journal keeps bytes by link ([#238](https://github.com/stillpointlab/surfaces/pull/238);
  [spec](../../tasks/stage7/phase2/specs/the-journal-keeps-bytes-by-link.md)):
  - a deleted picture can be undone: the journal keeps it by a hard link in a folder of the
    run's own under the person's cache folder (`~/.cache/surfaces/journal-<pid>-…`, mode
    `0700`), and Undo links it back;
  - a bytes create is a step, and its redo is made from the kept file;
  - where a file cannot be kept (another file system, over 2 GiB kept), a delete asks first as
    it did, and a create is written with no step and says `unkept`;
  - a start removes the folders of runs that are dead, and no others.

### Decisions

Jamie's are phase 1's, on the specs. The builds' own calls are in each spec's "As built", and
he merged them on 2026-12-07 without ruling on each. The ones a person would meet:

- **A refused body is read away whole.** Measured in both browsers: nothing else reaches
  Firefox with the refusal. The cost is that the browser sends the body before it sees the
  answer.
- **A host given no journal folder keeps nothing by link.** The `surfaces` command passes the
  cache folder; a host made in a test, or inside another program, behaves as before. So no
  test writes into the real cache folder.
- **Undo links the kept file back,** so a file brought back has a link count of 2 while its
  step lives.

### Testing & review

- `npm run check` from a clean tree: 4,455 tests on the bytes write, 4,495 on the journal. CI
  on [#237](https://github.com/stillpointlab/surfaces/pull/237) passed.
- With `curl` on the built command: a PNG replaced at its validator, a stale validator, a file
  of 2 GiB (2.8 s, the same SHA-256, the server's memory not growing with the body), one byte
  over, an empty file.
- In Chromium 159 and Firefox 159 from the built page's origin: a create and a write of
  64 MiB, and each of the eleven refusals made before the body is read reaching the page with
  its code.
- By hand in Chromium on the built command: a PNG deleted with no question, Undo and Redo, a
  folder holding a PNG and a note as one step, the run's folder gone after the stop; and on a
  served folder under another file system, the delete asking as before and a create landing
  `unkept`.
- Not tried: Safari; a Mac or Windows; a disk that is in fact full; a crash of the host.

### Deferred

- Eight entries in the [follow-up log](followups.md#phase-2), each ruled by Jamie on
  2026-12-07.
  - Four built at this close ([#246](https://github.com/stillpointlab/surfaces/pull/246)):
    a write that fails for a reason other than a full disk reaches a browser with its answer;
    a delete at the writer's `base` checks the file it kept; a bytes create is kept only if it
    is still what was written ("fix if easy"); a move of a file over the text bound answers
    its bytes version and hashes nothing.
  - Four closed: two same-size writes inside one tick of the clock; a refused body read to its
    end; `curl`'s early body ("a minor annoyance in cli testing harness"); a link count of 2
    after an undo.
  - None is carried.

### At the phase's close

- The tag is on the journal's last commit (`ce4e7d8`), which main holds through the stack's
  one merge.

---

## Phase 3: An editor of bytes, the pane that drives it, and files brought in (`stage7-phase3-complete`)

Range: `ce4e7d8..8a1e635`, built 2026-12-06, merged 2026-12-07. The three builds are 19
commits, 31 files, +3,804/−74, all under `packages/`: `common`, and the local host's client.
The range also holds the "as built" notes
([#242](https://github.com/stillpointlab/surfaces/pull/242)), four files of words.

### Shipped

- The bytes editor contract ([#239](https://github.com/stillpointlab/surfaces/pull/239);
  [spec](../../tasks/stage7/phase3/specs/the-bytes-editor-contract.md)):
  - `BytesEditorElement`: `getSaves()`, `getBytes('over' | 'copy')`, `markSaved(edit)`, and
    the events `dirty-change` and `saves-change`;
  - a descriptor's editor entry may say what it is given (`needs`), so a format that is given
    a URL may name an editor, of its bytes or of its text; `needsOf(format, role)`;
  - `describeBytesEditorContract`, and a sample editor for tests, both in the `./testing`
    entry.
- The pane edits bytes, and an SVG has a source view
  ([#240](https://github.com/stillpointlab/surfaces/pull/240);
  [spec](../../tasks/stage7/phase3/specs/the-pane-edits-bytes.md)):
  - for an editor of bytes: unsaved from the editor's event, Save at the file's validator,
    "Save a copy" beside the file through the path dialog, and the "changed on disk" banner
    where a change would have dropped the edits;
  - an SVG's Preview is the picture and its Edit view is its source in the code editor, saved
    as text.
- A file brought into the folder ([#241](https://github.com/stillpointlab/surfaces/pull/241);
  [spec](../../tasks/stage7/phase3/specs/a-file-brought-into-the-folder.md)):
  - dropped on the tree, pasted while the tree has the focus, or picked from "Add files…";
  - each file is one create and one step of undo; a taken name gets a free one
    (`image 2.png`); a folder, a name the host would refuse and a file over 2 GiB are said and
    passed over;
  - a notice says what is on its way, with Cancel, and then what landed;
  - a file dropped anywhere else on the page no longer leaves the page.

### Decisions

Jamie's are phase 1's, on the specs. The builds' own calls are in each spec's "As built", and
he merged them on 2026-12-07 without ruling on each. The ones a person would meet:

- **A drop made while a run is on its way joins that run,** and Cancel drops all of it.
- **One file is opened only when exactly one landed** and the run was not cancelled.
- **A rename never gives an editor of bytes a new source,** since that would drop its own
  undo.
- **A stale validator raises the banner and no error line,** as for text.
- The words of each button, notice and refusal, listed in the two specs' "As built".

### Testing & review

- `npm run check` from a clean tree: 4,539 tests on the contract, 4,581 on the pane, 4,615 on
  the bring-in. CI by hand on the stack's tip (`df4c50a`): the check, and 32 browser tests.
- The contract's suite: each case shown to fail when the sample is broken in the way it
  guards, 22 breaks. One break failed nothing at first, and added a case.
- By hand on the built command, in Chromium 159 and Firefox 159:
  - an SVG edited as its source and saved, its Preview showing the change, and the banner
    under unsaved edits;
  - a PNG dropped on a folder, with the original's SHA-256, its Undo and Redo; a screenshot
    pasted twice; "Add files…" by the keyboard alone; a file of 1 GiB cancelled part-way,
    leaving nothing.
- Both sets were run again on the two builds together: 35 of 35 and 14 of 14.
- One fault found by hand and fixed before the PR: Firefox sends a paste to the page's body
  while a row has the focus.
- **Not tried in a browser: Save, "Save a copy" and the banner for an editor of bytes.** No
  format names one until phase 4, so they are proved by tests over the sample editor.
- Not tried: Safari; a hand's own drop of a file on the pane.

### Deferred

- Seven entries in the [follow-up log](followups.md#phase-3), each ruled by Jamie on
  2026-12-07.
  - Four built in the same PR ([#246](https://github.com/stillpointlab/surfaces/pull/246)):
    a dialog that is open owns Save's key, and the explorer sends a `base` for an open
    picture; the original is made clean only once its copy is open; the descriptor suite reads
    an editor entry's own `needs`; the status answer passes over the host's temporary files.
  - One closed: a name taken at the last moment sends the file again.
  - One carried: the bytes pane's first run in a browser, to phase 4, where the image editor
    makes it possible.
  - One moved to [Jamie's validation card](../../tasks/stage7/phase5/tests/stage-7-validation.test.md),
    opened now to hold it: a hand's drop on the pane, and Escape during a drag. The card's
    sign-off is tracked as one item ("moving followups to the test task doc and tracking its
    completion as a single item is also valid").

### At the phase's close

- The tag is on the stack's merge (`8a1e635`).
- The board's pointer moves to phase 4, whose spec is ruled and whose build has begun.
- The follow-ups' build ([#246](https://github.com/stillpointlab/surfaces/pull/246)) found two more
  entries, older than it, which open the log's [Phase 4](followups.md#phase-4).
