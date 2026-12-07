---
column: done
pr: 238
completed: 2026-12-07
created: 2026-12-05T14:30:00-07:00
tags: [local-host, code]
---

# Spec: the journal keeps bytes by link

_From the [media editors brief](../../phase1/briefs/basic_media_editors.md), phase 2, and the
[spike on writing bytes](../../../stage6/phase6/spikes/writing-bytes-through-the-storage-port.md),
finding 5 and ruling 8 ("yes"). One PR here, after [the bytes write](the-bytes-write.md). Drafted
by the claude agent on 2026-12-05; Jamie ruled on its two questions on 2026-12-06 ("Decided", at
the end)._

## High-level goal

Deleting a picture in the explorer can be undone, and a file of bytes created through the host
is a step. The journal keeps such a file by a hard link in a folder of its own, not by reading
it, so keeping one costs no time and no memory.

## Related context

- Main files: `packages/hosts/local/src/server/journal/journal.ts` (`JournalFiles`, the plan of
  a step, `unkept`), `port.ts` (the node port's capabilities for the journal), `host.ts`
  (`writeFiles`, the raw route's `PUT`), `limits.ts`, and the README's "Undo and redo".
- What is there (the spike, finding 5): the journal keeps the text of what a step replaces or
  deletes, in memory, 256 MiB at most. A delete of a file the port cannot read as text (a
  picture, or any file over 2 MiB) is refused with `HOST_CANNOT_UNDO`, reason `not-text`; the
  page asks, and sends it again with no step. A rename keeps the bytes already.
- Measured in the spike on btrfs: a hard link to a file of 1 GiB takes 0 ms. A link to another
  file system fails with `EXDEV`.
- The journal is a wrapper around a `StoragePort` and two capabilities, so its tests run over
  the memory port. That stays.

## Technical requirement

### 1. What is kept by link

- **A `delete` of a file the port cannot read as text.** Before the delete the journal has the
  folder keep the file, and sends the delete at the kept file's bytes version, so a file
  replaced between the two refuses the step rather than leaving a wrong inverse. The step's
  inverse is a bytes `create` of what was kept. Undo makes the
  file again with the same bytes, permission bits and place in git's index, as it does for a
  text file. Redo deletes it again and keeps it again.
- **A bytes `create`.** After the write the journal has the folder keep the new file, for redo;
  the inverse is a `delete`. Undo deletes the file, at the version the step left; redo makes it
  again from what was kept.
- **A bytes `write` is not a step,** as a text `write` through the route is not (the spike's
  ruling 7: "Undo feels editor specific here").
- **A symbolic link's delete** stays `HOST_CANNOT_UNDO`, reason `link`.
- A file kept by link counts nothing against the 256 MiB of text.

### 2. Where, and how much

- **The folder** is one of the journal's own for the run, in the person's cache folder
  (decided, 1) and so outside the served folder:
  - on Linux, `$XDG_CACHE_HOME/surfaces/`, or `~/.cache/surfaces/` when that is not set;
  - on a Mac, `~/Library/Caches/surfaces/`;
  - on Windows, `%LOCALAPPDATA%\surfaces\Cache\`, or `AppData\Local\surfaces\Cache\` under the
    person's profile when that is not set.

  It is made when the first file is kept, and emptied and removed when the host stops. On Linux
  and a Mac it is made for the person alone (`0700`); on Windows it is under the person's
  profile, and no mode is set.

- **Where a link can be made.** Within one file system: a project under the home folder on
  Linux and a Mac, but not one on another disk or, on btrfs, in another subvolume. On Windows,
  within one NTFS volume: a project on the drive the profile is on, and not one on another
  drive, or on a FAT or exFAT disk, which has no hard links.
- **A run's folder is told from another's.** Several hosts run at once: two served folders, the
  walk's rig, test files side by side. A run's folder is named with the host's process id and a
  random part. At the start a host removes the folders whose process is no longer running, and
  no other. A folder left by a crash whose process id another program now holds waits for a
  later start. The host's options take the folder's parent, so a test gives a temporary one.
- **Another file system: a `delete`.** Where the link fails with `EXDEV`, or the file system has
  no hard links, the step cannot be kept and is refused as today, `HOST_CANNOT_UNDO` with reason
  `not-text`, and the page asks. No copy is made in its place.
- **Another file system: a bytes `create`.** It is never refused for want of a link. The route
  has no way to be asked again with no step, and by then the body has arrived. The file is
  written with no step, and the answer says so: `unkept`, with the reason, beside `versions`.
  As with any write with no step, the journal is emptied. The same holds for a `create` whose
  one file is over the bound (`too-large`).
- **The bound** is `JOURNAL_MAX_KEPT_BYTES`, 2 GiB (decided, 2), counted as the sizes of the
  files kept. Past it the oldest steps are dropped, as for text, and one step over it is not
  kept at all (`too-large`).
- **A dropped step's files are unlinked** when it is dropped: by the bound, by the count of
  steps, by a new step emptying the redo side, or by a write with no step emptying the journal.
- **What a kept file costs** is its disk until its step is dropped or the host stops. The
  README says so: deleting a film through the explorer does not free its space at once.

### 3. The route and the port

- `PUT /api/raw/<path>` with `If-None-Match: *` goes through the journal: one step, labelled
  from the path as the explorer's creates are. Unlike theirs, its port is made with
  `unkept: 'write'`, so a step that cannot be kept is written and not refused (requirement 2).
  With `If-Match` it goes to the port as it does after [the bytes write](the-bytes-write.md).
- The client's `putBytes` answers `unkept` when the route does, so phase 3's page can say that
  what it just brought in cannot be undone.
- The folder's side is a capability the node port gives the journal, beside `JournalFiles`:
  keep a file (a link, answered with the bytes version of what was kept), make a file from one
  kept, and drop one. Over the memory port the
  journal's tests give it one that keeps bytes in memory.
- A bytes `create` from a kept file is a link back, or a rename out of the journal's folder,
  under the port's write lock. The bytes are not read.

### 4. The page

- The explorer's delete of a picture no longer asks first on a file system that can link; Undo
  brings it back. Where the step cannot be kept it asks as today, with today's words.
- Nothing else in the page changes. Undo's and redo's labels come from the step as they do now.

## Clarifications

1. **A kept file is the same inode as the file.** A program that changes a created file in place
   changes what the journal kept for redo. Redo runs only after an undo has deleted the file,
   and that undo is refused as a conflict when the file's version is not the one the step left.
   So the kept bytes are used only when they are the bytes the step wrote.
2. **A text file over 2 MiB** is such a file too: its delete is kept by link.
3. **Folders.** The explorer deletes a folder as its files' deletes in one call. A folder with
   pictures in it is then one step, each picture kept by link, where today the whole call is
   refused.
4. **Windows and a Mac are written for and not run.** Which folder it is comes from the
   platform and the environment by one function, tested for all three. The host itself has not
   been run on a Mac or on Windows, and this spec adds no such run: the checks by hand are on
   Linux.

## Non-goals

- Undo of an editor's save of bytes.
- A copy where a link cannot be made.
- The journal surviving the host's stop.
- Anything in `common`: the capability is the local host's.

## Acceptance / completion checklist

- [x] Tests, the journal over the memory port: a delete of a file that is not text is a step;
      undo and redo of it; a bytes `create` is a step; undo and redo of it; an undo refused as a
      conflict when the created file changed; the bound drops the oldest step and its kept
      files; one step over the bound is `too-large`; with a capability that cannot keep, a
      delete answers `not-text` as today, and a bytes `create` is written with no step, says
      `unkept` and empties the journal.
- [x] Tests, the folder's place: for Linux with and without `XDG_CACHE_HOME`, for a Mac, and for
      Windows with and without `LOCALAPPDATA`, the platform and the environment given.
- [x] Tests, the node port's capability over a temporary folder: a kept file is a second link
      to the same inode; making a file from it reads nothing; dropping it unlinks it; the
      folder is gone after the host stops; a folder whose process is gone is removed at the
      start; a second host started beside a running one leaves the first's kept files.
- [x] Tests, the route: a `PUT` with `If-None-Match: *` is a step that `POST /api/undo` takes
      back; one with `If-Match` adds no step; a `create` that cannot be kept lands, and its
      answer and `putBytes` carry `unkept`.
- [x] By hand, on the built host in Chromium: delete a PNG in the explorer, with no question
      asked; Undo brings it back with the same bytes (`sha256sum` before and after) and git
      shows nothing changed; Redo deletes it. Delete a folder holding a PNG and a note; Undo
      brings both back.
- [x] By hand: with the journal's folder on another file system (a served folder under `/tmp`
      here), the delete asks as today, and a PNG sent with `curl` and `If-None-Match: *` lands
      with `unkept` in its answer.
- [x] `npm run check` passes.

## Implementation plan

1. The capability in the node port and its tests.
2. The journal's plan for a delete that is not text and for a bytes `create`; the bound; the
   unlinking of dropped steps.
3. The route's `create` through the journal.
4. The README, and the checks by hand.

### Work package

- **Owns:** `packages/hosts/local/src/server/journal/`, and in the same package `port.ts`'s
  capabilities, `host.ts`'s `writeFiles` and raw `PUT`, `limits.ts`, `putBytes`'s answer in
  the client's `host-client.ts`, the README.
- **Must not change:** `packages/common`, the pane, the apps, the bytes write's route beyond
  where a `create` is sent and what its answer carries.
- **After:** [the bytes write](the-bytes-write.md).

## Decided

Jamie, 2026-12-06, on the draft's two questions:

1. **The journal's folder is in the person's cache folder.** "user cache folder is fine, also
   consider Windows". Requirement 2 names it on each system. The two other places the draft
   weighed are not built: inside git's folder (always the same file system, but it writes into
   the person's repository and a crash leaves deleted files there), and a hidden folder in the
   served folder (git shows it as untracked).
2. **The bound on what is kept is 2 GiB.** "2GB makes sense". The same number as a bytes body. A
   film larger than that asks before it is deleted, as today, and its space is freed at once.

## As built

Built by the Opus 5.5 sub-agent that built the bytes write, on top of it; read and checked by
the orchestrating agent.

What the spec left to the build:

- **Undo links the kept file back; it is not moved out.** So the kept file stays the step's
  for as long as the step lives, and a redo has nothing to keep again, where the spec said it
  "keeps it again". A file brought back by an undo has a link count of 2 until its step is
  dropped.
- **A bytes `create` is kept after it is written,** and the step's forward change is then a
  `create` from the kept file: the body the route received is the file by then, and cannot be
  sent again for a redo.
- **The reason for a `create` that cannot be kept by link is `not-text`,** the one a delete has
  today, so the page's words hold. `too-large` is checked before the write.
- **A bytes `write` sent through the journal's port is `not-text`:** written with no step by a
  port that writes, refused by one that refuses. Before this spec it passed the journal by
  with no step and without emptying it. The route still sends an editor's save to the port.
- **The types:** the journal wraps a `JournalStorage`, a `StoragePort` whose `put` also takes
  bytes the port holds itself (`PortBytes`, of which the journal reads only the size). `common`
  is untouched.
- **What is made from a kept file** is the port's own `put`: a `create` whose bytes are a kept
  file is a link, under the write lock, all or none with the rest of an inverse. A kept file is
  taken only in a `create`, and only one the port's `keep` made.

Where it departs:

- **A host given no folder keeps nothing by link.** The host's option `journalFolder` is the
  folder's parent. The `surfaces` command passes the person's cache folder; a host made
  without it (every test's, and a host inside another program) behaves as before this spec.
  So no test writes into the real cache folder. Development mode (`npm run serve`) uses the
  real one, as the command does.
- **A base the writer gave on a delete is kept,** as the journal does for text, and only
  without one is the delete sent at the kept file's version.
- **The parent folder, `surfaces/`, is left** when the host stops; the run's own folder is
  removed. On a file system that cannot link, the run's folder is made by the first attempt
  and stays empty until the stop.
- **A relative or empty `XDG_CACHE_HOME` is passed over,** as the XDG rules say.
- **The page needed no change.** The explorer asks only when the server answers
  `HOST_CANNOT_UNDO`.

Checked:

- `npm run check` from a clean tree: 4,495 tests.
- By hand on the built command, in Chromium 159, in a repository under the home folder: a PNG
  deleted in the explorer with no question asked; the run's folder made `0700` and holding it;
  Undo brought it back with the same SHA-256 and `git status` empty; Redo deleted it; a folder
  holding a PNG and a note deleted and brought back as one step. The run's folder was gone
  after the stop.
- By hand with a served folder under `/tmp`, another file system here: the delete asked with
  today's words, and a `curl` `PUT` with `If-None-Match: *` landed with `"unkept":"not-text"`
  and an empty journal.
- What git makes of an undone delete: the file is the same inode with the same time, and
  `git status` is clean. The index entry the undo puts back has no stat data (as for a text
  file's undo, before this spec), so git reads and hashes the file once, at its next status.

Not tried: a Mac or Windows; a file system with no hard links other than by crossing to
another; a crash of the host (its folder waits for the next start, by the tests of the sweep).
