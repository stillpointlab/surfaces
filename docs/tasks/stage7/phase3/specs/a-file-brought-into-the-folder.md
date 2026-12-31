---
column: done
pr: 241
completed: 2026-12-07
created: 2026-12-06T12:55:00-07:00
tags: [local-host, code]
---

# Spec: a file brought into the folder

_From the [media editors brief](../../phase1/briefs/basic_media_editors.md), phase 3, answer 1:
"that is the host not the editor, but let's plan to support in this stage". One PR here, in the
local host, on phase 2's [bytes write](../../phase2/specs/the-bytes-write.md) and its
[journal](../../phase2/specs/the-journal-keeps-bytes-by-link.md). Drafted by the claude agent on
2026-12-06; Jamie ruled on its three questions the same day ("Decided", at the end)._

## High-level goal

A person brings a picture into the served folder without leaving the page: by dropping it on
the tree, by pasting it, or by picking it. It lands as a new file, the tree shows it, it opens,
and Undo takes it back.

## Related context

- Decided on the brief: bringing a picture in is the host's work, a `create` through the bytes
  write, with a spec of its own (answer 1). On the bytes write: a bytes `create` is a step of
  the journal; where it cannot be kept it is written with no step and the answer says `unkept`.
- Main files: `packages/hosts/local/src/client/tree/host-file-tree.ts` (the rows, its events),
  `file-ops/file-ops.ts` (the menu's entries, `newFile`), `file-ops/paths.ts` (`pathProblem`,
  the listing's index), `host-client.ts` (`putBytes`), `page.ts` (the notice, `navigate`,
  `refresh`), `words.ts`, and the README's sections on the explorer and on undo.
- What is there: the explorer makes an empty text file (New file…), renames and deletes. The
  tree takes no drop, and a file dropped anywhere on the page is the browser's: it leaves the
  page to show the file.

## Technical requirement

### 1. The three ways in

- **Dropped on the tree.** On a folder's row it goes into that folder; on a file's row, into
  the folder that file is in; on the tree's empty space, into the served folder itself. While
  files are dragged over the tree, the folder they would land in is marked.
- **Pasted.** With the focus in the tree, a paste that carries files (a screenshot, a picture
  copied in another program) goes into the selected row's folder, or the served folder when
  nothing is selected. A paste anywhere else is left to what has the focus: an editor's paste
  is its own, and so is an app's (decided, 3).
- **Picked.** The row menu of a folder, and of the tree's empty space, gains "Add files…",
  which opens the browser's own file dialog, several files allowed. It is the way in for a
  keyboard.
- **A file dropped elsewhere on the page does nothing.** The page cancels the browser's
  default for a drag of files outside the tree, so a missed drop does not leave the page.

### 2. What lands

- Each file is one `putBytes(path, file, { create: true })`, one after another, in the order
  the browser gives them. The path is the folder and the file's own name.
- **Any file,** not pictures alone (decided, 1). The host does not read what it is.
- **A name that is taken** gets a free one beside it: `image.png`, then `image 2.png`
  (decided, 2). Nothing is ever replaced by bringing a file in. The free name is chosen from
  the listing, and a `HOST_PATH_EXISTS` from a file made since tries the next.
- **A name the explorer would refuse** for a new file (`pathProblem`: git's folder, a name of
  dots, a backslash) is not sent, and is said.
- **A folder** among what was dropped is not brought in, and is said. The files beside it are.
- **Refusals,** each said for its file, and the rest still sent: over 2 GiB (the client says
  it with no request); no room on the disk; an app's locked folder, with the app's name.

### 3. While it runs, and after

- A line in the page's notice says what is being brought in and how many are left, with
  Cancel. Cancel stops the file on its way, which then leaves nothing behind (the bytes
  write's rule for a closed connection), and sends none after it. What already landed stays.
  `putBytes` takes an `AbortSignal` for this.
- A second drop, paste or pick while one runs waits its turn.
- When the last has landed the tree lists again and shows the new rows. One file brought in
  is opened, as New file opens what it made, the page asking first if edits elsewhere would
  be lost; declined, its row has the focus. Several are shown and not opened, the first with
  the focus.
- The notice then says what landed, by count, with a line for each file that did not and why,
  and for each name that was changed.

### 4. Undo

- Each file is one step, labelled with its name, as the journal's spec makes a bytes `create`.
  Five files dropped are five steps.
- Where a file could not be kept (`unkept`), the notice says that bringing it in cannot be
  undone.

### 5. Words

`words.ts` gains the menu entry, the notice's lines and each refusal's. The README's explorer
section says the three ways in, what happens to a taken name, a folder and a file too large,
and that each file is a step.

## Clarifications

1. **Why one request a file.** The spike's ruling: one file per request. So a drop of several
   is not all or none, and the notice says what landed and what did not.
2. **A text file brought in** is written as bytes and then read as text by `get`, as any text
   file is. Its line endings and encoding are the file's own.
3. **A picture's bytes are not looked at.** An SVG or an HTML file brought in is shown as any
   such file in the folder is: by the preview and the raw route, under the page's policy.
4. **The tree's own rows are not dragged.** Moving a file by dragging its row is not here.

## Non-goals

- A folder dropped with what is in it.
- Replacing a file by dropping one of its name.
- Dragging a row to move it, or dragging a file out of the page.
- A picture pasted into a note being written:
  [a picture pasted into a note being written](../../../../../packages/formats/md/docs/tasks/unassigned/seeds/a-picture-pasted-into-a-note.md).
- How much of one file has been sent. The line says which file, not how far.
- Context Manager.

## Acceptance / completion checklist

- [x] Tests, the target: a drop on a folder's row, on a file's row and on empty space; the
      paste's folder with and without a selection; a paste outside the tree left alone.
- [x] Tests, the names: a free name where one is taken, and the next when a
      `HOST_PATH_EXISTS` comes back; a refused name not sent; a folder passed over.
- [x] Tests, the run: several files in order; one refused and the rest sent; Cancel stops
      the one on its way and sends none after; a second drop waits.
- [x] Tests, after: one file opens, and its row has the focus when the page declines; several
      are shown; the notice's lines; `unkept` said.
- [x] Tests, a drag of files over the pane is cancelled, and a drag of text is not.
- [x] By hand, on the built host in Chromium and Firefox: a PNG dropped on a folder lands,
      shows and opens, and `sha256sum` matches the original; Undo takes it away and Redo
      brings it back; a screenshot pasted twice gives `image.png` and `image 2.png`; "Add
      files…" with the keyboard alone; a file of 1 GiB dropped, cancelled part-way, leaves
      nothing in the folder; a file dropped on the pane does not leave the page.
- [x] `npm run check` passes.

## Implementation plan

1. The run: names, order, refusals, Cancel, the notice. Tested with files made in the test.
2. The three ways in, each handing files and a folder to the run.
3. The page-wide cancel of a missed drop.
4. The words, the README, and the checks by hand.

### Work package

- **Owns:** in `packages/hosts/local/src/client/`, a new `file-ops/bring-in.ts` and its test,
  the tree's drop and paste, the menu's new entry, `putBytes`'s signal in `host-client.ts`,
  its part of `words.ts` and of `page.ts`, and the README's explorer section.
- **Must not change:** `packages/common`, the server, the pane, any format package.
- **Runs beside:** [the bytes editor contract](the-bytes-editor-contract.md). **Not beside**
  [the pane edits bytes](the-pane-edits-bytes.md): both change `words.ts` and `page.ts`.

## Decided

Jamie, 2026-12-06, on the draft's three questions:

1. **Any file, not pictures alone.** "any file". The host does not read what it is.
2. **A name that is taken gets a free one beside it.** "free name beside". `image 2.png`, said
   in the notice. Asking whether to replace, and refusing, were the other ways weighed; a
   replace would be a bytes `write`, which is not a step and could not be undone.

3. **A paste is taken only while the focus is in the tree.** Asked what it is for ("what is
   being pasted in what circumstance?"): a picture that is not a file yet, a screenshot on the
   clipboard or "Copy image" in another program. Then: "tree focus only makes sense. I would
   assume that paste while the editor is focused would hand the paste over to the editor/app
   that is running and it would decide what to do. But if a person focuses a folder, for
   example, and pastes then it landing in that folder as a new file makes sense". So a paste
   with the focus in an editor or an app is that editor's or app's, and the page takes none of
   it.

## As built

Built by an Opus 5.5 sub-agent, beside the build of [the pane edits bytes](the-pane-edits-bytes.md);
read and checked by the orchestrating agent.

What the spec left to the build:

- **A drop, a paste or a pick made while a run is on its way joins that run.** The line's count
  grows, the notice afterwards covers all of it, and Cancel drops everything waiting, the later
  drop's files too.
- **One file is opened only when exactly one landed and the run was not cancelled.**
- **After Cancel** the notice has one line for the file that was stopped and one that counts
  the files not sent.
- **A locked app's folder is asked of the page before a file is sent,** so a large file is not
  sent to be refused. The server's own refusal is said the same way.
- **A name is tried again at most twenty times** when the host says a file is there now.
- **"Add files…" is not on an app's row,** and is disabled in a separate repository, as New
  file is.
- **The notice's Cancel takes the place of its close button,** so the line cannot be closed
  while a run is on its way.

Where it departs:

- **`pathProblem` does not refuse git's folder, a name of dots or a backslash,** as the spec
  said it does: its own comment leaves those to the server. So the run checks the three itself
  before it sends. Git's folder is told by a copy of the server's `isGitName`, which loads
  Node and cannot be loaded in the page; a test holds the two to the same answers.
- **Firefox sends a paste to the page's body while a row has the focus,** where Chromium sends
  it to the row. Found by the check by hand. The tree also listens on its document, and takes
  a paste only when it has the focus itself.
- **The tests' fake host now makes a bytes `create` a step,** as the server does. It sent one
  with no step before.

The words chosen: "Add files…"; "Adding photo.png…" and "Adding photo.png… 4 more after it.";
"Added 1 file." and "Added 5 files."; "Stopped. No file was added."; "image.png was added as
image 2.png: the name was taken."; "docs is a folder. Only files can be added."; "big.bin was
not added: it is over 2 GiB."; "… the disk is full."; "… the files of Tasks are locked.";
"big.bin was stopped on its way, and nothing of it kept."; "Adding film.mov cannot be undone."

Checked:

- `npm run check` from a clean tree, on top of the pane's build: 4,615 tests.
- By hand on the built command, in Chromium 159 and Firefox 159, each on a repository of its
  own:
  - a PNG dropped on a folder lands, shows and opens, with the original's SHA-256; Undo
    ("Create photo.png") takes it away and Redo brings it back;
  - a screenshot pasted twice with Ctrl+V gives `image.png` and `image 2.png`;
  - "Add files…" reached and used with the keyboard alone, two files;
  - a file of 1 GiB dropped and cancelled about 100 ms later, with some 40 MB sent: "Stopped.
    No file was added.", and no file and no temporary file in the folder;
  - a file dragged over the pane: the page cancels every event of the drag.
- **How each was driven,** since a script's drop is not a hand's: in Chromium, real drags of
  files on disk through the browser's own drag events; in Firefox, a drag event made in the
  page, which Playwright cannot do otherwise; the pastes in both, the real Ctrl+V from the
  system's clipboard.

Not shown here: that a browser stays on the page when a hand drops a file on the pane. The
page cancels the drag, which is what stops it, but Playwright's browsers do not open a dropped
file even on a page that cancels nothing, so there was no "before" to set it against. One for
Jamie's validation.

**Changed after Jamie's validation, 2026-12-19 ([#280](https://github.com/stillpointlab/surfaces/pull/280)):**
one file brought in opens in its Preview with the focus on its row, where it opened in its Edit
view with the focus in its editor, as New file's does. There Ctrl+Z (Cmd+Z) was the editor's,
which had nothing of its own to undo, so the key did nothing after a drop. On the row it is the
page's, and takes the file back.
