---
column: todo
created: 2026-12-05T14:30:00-07:00
tags: [local-host, code]
---

# Spec: the journal keeps bytes by link

_From the [media editors brief](../../phase1/briefs/basic_media_editors.md), phase 2, and the
[spike on writing bytes](../../../stage6/phase6/spikes/writing-bytes-through-the-storage-port.md),
finding 5 and ruling 8 ("yes"). One PR here, after [the bytes write](the-bytes-write.md). Drafted
by the claude agent on 2026-12-05; the two questions at the end are open._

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

- **The folder** is one of the journal's own for the run, outside the served folder
  (question 1). It is made when the first file is kept, emptied and removed when the host stops,
  and what an earlier run left behind is removed at the start.
- **Another file system.** Where the link fails with `EXDEV`, or the file system has no hard
  links, the step cannot be kept and is refused as today, `HOST_CANNOT_UNDO` with reason
  `not-text`, and the page asks. No copy is made in its place.
- **The bound** is `JOURNAL_MAX_KEPT_BYTES` (question 2), counted as the sizes of the files
  kept. Past it the oldest steps are dropped, as for text, and one step over it is not kept at
  all (`too-large`).
- **A dropped step's files are unlinked** when it is dropped: by the bound, by the count of
  steps, by a new step emptying the redo side, or by a write with no step emptying the journal.
- **What a kept file costs** is its disk until its step is dropped or the host stops. The
  README says so: deleting a film through the explorer does not free its space at once.

### 3. The route and the port

- `PUT /api/raw/<path>` with `If-None-Match: *` goes through the journal as the explorer's
  creates do: one step, labelled from the path. With `If-Match` it goes to the port as it does
  after [the bytes write](the-bytes-write.md).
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

## Non-goals

- Undo of an editor's save of bytes.
- A copy where a link cannot be made.
- The journal surviving the host's stop.
- Anything in `common`: the capability is the local host's.

## Acceptance / completion checklist

- [ ] Tests, the journal over the memory port: a delete of a file that is not text is a step;
      undo and redo of it; a bytes `create` is a step; undo and redo of it; an undo refused as a
      conflict when the created file changed; the bound drops the oldest step and its kept
      files; one step over the bound is `too-large`; a capability that cannot keep answers
      `not-text` as today.
- [ ] Tests, the node port's capability over a temporary folder: a kept file is a second link
      to the same inode; making a file from it reads nothing; dropping it unlinks it; the
      folder is gone after the host stops; what an earlier run left is removed at the start.
- [ ] Tests, the route: a `PUT` with `If-None-Match: *` is a step that `POST /api/undo` takes
      back; one with `If-Match` adds no step.
- [ ] By hand, on the built host in Chromium: delete a PNG in the explorer, with no question
      asked; Undo brings it back with the same bytes (`sha256sum` before and after) and git
      shows nothing changed; Redo deletes it. Delete a folder holding a PNG and a note; Undo
      brings both back.
- [ ] By hand: with the journal's folder on another file system (a served folder under `/tmp`
      here), the delete asks as today.
- [ ] `npm run check` passes.

## Implementation plan

1. The capability in the node port and its tests.
2. The journal's plan for a delete that is not text and for a bytes `create`; the bound; the
   unlinking of dropped steps.
3. The route's `create` through the journal.
4. The README, and the checks by hand.

### Work package

- **Owns:** `packages/hosts/local/src/server/journal/`, and in the same package `port.ts`'s
  capabilities, `host.ts`'s `writeFiles` and raw `PUT`, `limits.ts`, the README.
- **Must not change:** `packages/common`, the pane, the apps, the bytes write's route beyond
  where a `create` is sent.
- **After:** [the bytes write](the-bytes-write.md).

## Open questions

For Jamie:

1. **Where the journal's folder is.** A link needs the same file system as the served folder.
   - **The person's cache folder** (`$XDG_CACHE_HOME/surfaces/` or `~/.cache/surfaces/`; on a
     Mac `~/Library/Caches/surfaces/`), a folder per run. Nothing is written into the served
     folder. It is the same file system for a project under the home folder, and not for one
     on another disk or, on btrfs, in another subvolume; there the delete asks as today.
   - **Inside git's folder** (`.git/surfaces-journal/`). Always the same file system, never
     listed and never in `git status`. It writes into the person's repository, a crash leaves
     deleted files there, and a folder that is not a repository has none.
   - **A hidden folder in the served folder.** Always the same file system, but git shows it as
     untracked unless the person ignores it, and a crash leaves it behind.

   Lean: the cache folder.

2. **The bound on what is kept.** Lean: 2 GiB, the same number as a bytes body. A film larger
   than that asks before it is deleted, as today, and its space is freed at once.
