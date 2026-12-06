---
column: todo
created: 2026-12-06T12:50:00-07:00
tags: [local-host, code]
---

# Spec: the pane edits bytes

_From the [media editors brief](../../phase1/briefs/basic_media_editors.md), phase 3. One PR
here, in the local host, after [the bytes editor contract](the-bytes-editor-contract.md) and on
phase 2's [bytes write](../../phase2/specs/the-bytes-write.md). Drafted by the claude agent on
2026-12-06; the two questions at the end are open._

## High-level goal

In the local host, the Edit view works for a format that is given a URL. Its editor's unsaved
edits are marked and guarded as a text file's are, Save writes the editor's bytes over the
file, "Save a copy" writes them beside it, and a change on disk under unsaved edits raises the
banner where today it would drop them. An SVG has a source view: its picture in the preview,
its text in the code editor.

## Related context

- Decided on the brief: Save, and "Save a copy" (answer 2); for a format that is shown and
  cannot be saved, the Edit view offers a copy in one that can (answer 3); an SVG has a source
  view and no more (answer 5). On the spike's card: a saved picture is not a step to undo.
- Main files: `packages/hosts/local/src/client/pane.ts` (the session, `load`, `begin`, `save`,
  `check`, `learnDisk`, `reload`, `renderChrome`), `registry.ts`, `words.ts`, `host-client.ts`
  (`putBytes`, `probe`), `file-ops/dialog.ts` (`askPath`) and `file-ops/paths.ts`
  (`pathProblem`), `page.ts` (what the page gives the pane), and the README's section on the
  pane.
- What is there: the pane decides "unsaved" by comparing the editor's text with the text it
  read. Save sends `getContent()` as one `write`. For a format that takes a URL, a change on
  disk makes a new element at the new address (`check`), which for an editor would drop its
  edits without asking. No such format names an editor.
- The contract it drives: `BytesEditorElement`, its `dirty-change` and `saves-change`, and a
  descriptor entry's `needs`.

## Technical requirement

### 1. What a view is given

- The pane reads what the view's element needs: the editor entry's `needs` where it has one,
  the descriptor's otherwise. Every place that asks `format.needs === 'url'` today asks it of
  the view that is open.
- **An editor that needs a URL** is opened as a preview is: the validator from `probe`, then
  the address that names it. The session keeps the validator. No text is read.
- **An editor that needs text, in a format whose preview needs a URL,** is opened as a text
  editor is: `get`, with its version. A file that is not text, or is over the text bound, says
  so in the pane as any text file does.

### 2. Unsaved

- For an editor of bytes the session's `dirty` is what the editor's last `dirty-change` said.
  The unsaved mark, the page's title, the question asked before leaving and the question asked
  before a delete all read `dirty` as they do now, and need no change.
- A rename of the open file keeps the element and its edits, and hands it what the path alone
  implies (`applyPath`), as for text. The validator the session holds is still the file's.

### 3. Save

Save, Ctrl+S and Cmd+S, when the editor is one of bytes:

- It is offered when `getSaves().over` is true, and enabled as for text: dirty, or under a
  banner. Where `over` is false the button is not shown.
- `getBytes('over')`, then `putBytes(path, bytes, { base })`, the base being the session's
  validator. When it lands: the session's validator is the answered version, the banner and
  the error are cleared, and the editor is told `markSaved(edit)`. The element is not given a
  new source, so its own history stays.
- **Under the "changed on disk" banner** it asks first, as for text, and writes at the
  validator the banner learned. **Under the "deleted" banner** it asks first and sends a
  `create`.
- **Refusals,** each in words in the pane's error line: `HOST_FILE_CHANGED` and
  `HOST_PATH_EXISTS` raise the "changed" banner at the validator `probe` now answers;
  `HOST_FILE_NOT_FOUND` raises "deleted"; `HOST_BODY_TOO_LARGE` says the file would be over
  2 GiB; `HOST_NO_SPACE` says the disk is full; a locked app's file says which app holds it. A
  `getBytes` that rejects says the save failed, with the editor's message.
- One save at a time, as for text. An edit made while one is on its way stays unsaved: the
  editor's count sees to it.

### 4. Save a copy

- A second button, "Save a copy", beside Save in the Edit view of an editor of bytes. Shown
  when `getSaves().copy` is not `null`, whether or not there are unsaved edits: for a GIF it is
  the way to make a PNG of it.
- It asks for the copy's path in the explorer's path dialog (question 2), filled in with a free
  name beside the file: `photo copy.jpg`, then `photo copy 2.jpg`; for a copy whose ending
  differs from the file's, `photo.png` first. The name without its ending is selected. The
  dialog refuses what New file refuses, and a path whose ending is not the copy's.
- `getBytes('copy')`, then `putBytes(path, bytes, { create: true })`. A path taken since is
  said in the dialog, which stays open.
- When it lands the tree lists again and shows the new file, and **the pane opens the copy in
  its Edit view** (question 1). Nothing is asked: the edits are in the copy. The original is
  as it was on disk.
- The copy is a step of the journal, so Undo takes it back. Where it could not be kept
  (`unkept` in `putBytes`'s answer) the page's notice says the copy cannot be undone.

### 5. A change on disk

For an editor of bytes, in `check`:

- **The same validator:** nothing, as for a preview.
- **Another, with no unsaved edits:** the editor is given the file again, at its new address,
  as a preview is.
- **Another, with unsaved edits:** the "changed on disk" banner, and the element is left
  alone. Reload asks first, then gives the editor the file as it is on disk.
- **Gone, with unsaved edits:** the "deleted" banner. Gone with none: the pane's message, as
  for a preview.
- The pane's own save raises nothing: its change is compared with the validator the save
  answered, as a text save's is with its version.

### 6. The SVG

- In `registry.ts` the host composes a descriptor for `.svg` and registers it before the image
  format's: the image format's preview, given a URL; the code format's editor, given text
  (`needs: 'text'` on the entry), with XML's highlighting.
- So an SVG's Preview is the picture, its Edit view is its source, and Save is a text save.
  After one, the Preview shows the picture as saved.
- The Changes view stays as it is, offered for a format that takes text. An SVG is not offered
  one by this spec.

### 7. Words

`words.ts` gains "Save a copy", the dialog's title and confirm, the refusals' lines and the
notice. The README's section on the pane says what Save and "Save a copy" do for an editor of
bytes, that a saved file of bytes is not a step and a copy is, and that an SVG is edited as
its source.

## Clarifications

1. **Nothing reaches this in the built page yet but the SVG.** No format names an editor of
   bytes until phase 4's image editor. The pane's Save, "Save a copy" and banner for bytes are
   proved here by tests over `common`'s sample editor, and tried by hand in a browser with the
   image editor, in phase 4. The SVG's source view is tried by hand here.
2. **Why the element is kept after a save.** A new source drops the editor's own undo, which
   is the only undo a saved picture has.
3. **The copy opens, and the original's edits are gone from the pane.** They are in the copy.
   A person who wanted them over the original too uses Save first.
4. **A text editor's session is unchanged.** Text in, text out, dirty by comparing.

## Non-goals

- The image editor, and any editor of bytes.
- A Changes view for a picture, or for an SVG.
- Undo of a save over a file.
- A picture brought into the folder:
  [a file brought into the folder](a-file-brought-into-the-folder.md).
- Showing how much of a large save has been sent.
- Context Manager.

## Acceptance / completion checklist

- [ ] Tests, over the sample editor of bytes registered for a made-up ending: opening in Edit
      reads no text; an edit marks unsaved, and its undo clears the mark; Save sends the bytes
      at the validator and the editor is told; an edit made during the save stays unsaved; each
      refusal's banner or line; Save under each banner asks and sends what it should.
- [ ] Tests, "Save a copy": the name offered, and the next when it is taken; an ending that
      is not the copy's refused; the write is a `create`; the copy opens; `unkept` is said.
- [ ] Tests, a change on disk: the four cases of requirement 5, and the pane's own save raising
      nothing.
- [ ] Tests, Save not shown where `over` is false, and "Save a copy" not shown where `copy` is
      `null`, both following `saves-change`.
- [ ] Tests, the SVG: Preview mounts the image preview with a URL; Edit mounts the code editor
      with the text; Save is a text `write`; a file that is not text says so.
- [ ] Every text case in the pane's tests passes unchanged.
- [ ] By hand, on the built host in Chromium and Firefox: an SVG edited as source and saved;
      the Preview shows the change; a change on disk under unsaved edits raises the banner.
- [ ] `npm run check` passes.

## Implementation plan

1. What a view needs, and the SVG's descriptor: the first thing a person can see.
2. Dirty from the event; Save; the refusals.
3. "Save a copy".
4. A change on disk.
5. The words, the README, and the check by hand.

### Work package

- **Owns:** in `packages/hosts/local/src/client/`, `pane.ts`, `registry.ts`, the pane's part
  of `words.ts` and of `page.ts`, their tests, and the README's section on the pane.
- **Must not change:** `packages/common`, any format package, the server, the tree, the
  explorer's file operations beyond calling its dialog.
- **After:** [the bytes editor contract](the-bytes-editor-contract.md). **Not beside**
  [a file brought into the folder](a-file-brought-into-the-folder.md): both change `words.ts`
  and `page.ts`, so one follows the other.

## Open questions

For Jamie:

1. **After "Save a copy", what is open?**
   - **The copy** (lean). What is shown is then what is on disk, nothing is unsaved, and a
     GIF's copy, a PNG, can be saved over from then on. The editor's own undo starts again.
   - **The original, with its edits still unsaved.** Closer to what "a copy" says, but a GIF's
     edits can never be saved over it, so leaving would always ask about edits already kept in
     the copy.
2. **Does "Save a copy" ask for the name?**
   - **It asks,** in the dialog New file and Rename use, filled in with a free name (lean).
   - **It writes `photo copy.jpg` at once,** and the person renames it after if they care.
