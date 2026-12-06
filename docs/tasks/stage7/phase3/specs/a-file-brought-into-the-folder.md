---
column: todo
created: 2026-12-06T12:55:00-07:00
tags: [local-host, code]
---

# Spec: a file brought into the folder

_From the [media editors brief](../../phase1/briefs/basic_media_editors.md), phase 3, answer 1:
"that is the host not the editor, but let's plan to support in this stage". One PR here, in the
local host, on phase 2's [bytes write](../../phase2/specs/the-bytes-write.md) and its
[journal](../../phase2/specs/the-journal-keeps-bytes-by-link.md). Drafted by the claude agent on
2026-12-06; Jamie ruled on two of its three questions the same day ("Decided", at the end), and
the third is open._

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
  is its own (open question 1).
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
  [a picture beside a note, in the editor](../../../unassigned/seeds/a-picture-beside-a-note-in-the-editor.md).
- How much of one file has been sent. The line says which file, not how far.
- Context Manager.

## Acceptance / completion checklist

- [ ] Tests, the target: a drop on a folder's row, on a file's row and on empty space; the
      paste's folder with and without a selection; a paste outside the tree left alone.
- [ ] Tests, the names: a free name where one is taken, and the next when a
      `HOST_PATH_EXISTS` comes back; a refused name not sent; a folder passed over.
- [ ] Tests, the run: several files in order; one refused and the rest sent; Cancel stops
      the one on its way and sends none after; a second drop waits.
- [ ] Tests, after: one file opens, and its row has the focus when the page declines; several
      are shown; the notice's lines; `unkept` said.
- [ ] Tests, a drag of files over the pane is cancelled, and a drag of text is not.
- [ ] By hand, on the built host in Chromium and Firefox: a PNG dropped on a folder lands,
      shows and opens, and `sha256sum` matches the original; Undo takes it away and Redo
      brings it back; a screenshot pasted twice gives `image.png` and `image 2.png`; "Add
      files…" with the keyboard alone; a file of 1 GiB dropped, cancelled part-way, leaves
      nothing in the folder; a file dropped on the pane does not leave the page.
- [ ] `npm run check` passes.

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

Jamie, 2026-12-06, on two of the draft's three questions:

1. **Any file, not pictures alone.** "any file". The host does not read what it is.
2. **A name that is taken gets a free one beside it.** "free name beside". `image 2.png`, said
   in the notice. Asking whether to replace, and refusing, were the other ways weighed; a
   replace would be a bytes `write`, which is not a step and could not be undone.

## Open questions

For Jamie:

1. **Is a paste taken at all, and if so only while the focus is in the tree?** Asked back on
   2026-12-06: "what is the use case here? what is being pasted in what circumstance?" The
   case is a picture that is not a file yet: a screenshot taken to the clipboard, or "Copy
   image" in a browser or another program. The person selects a folder's row and presses
   Ctrl+V or Cmd+V, and it lands as `image.png`. Without a paste, such a picture is saved as a
   file somewhere first and then dropped or picked. Taken only with the focus in the tree, an
   editor's paste is never taken from it. Lean: keep it, the tree alone. It is the one of the
   three ways in that could be left out.
