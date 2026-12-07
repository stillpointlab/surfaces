---
column: done
pr: 239
completed: 2026-12-07
created: 2026-12-06T12:45:00-07:00
tags: [common, host-contract, code]
---

# Spec: the bytes editor contract

_From the [media editors brief](../../phase1/briefs/basic_media_editors.md), phase 3, and the
[spike on writing bytes](../../../stage6/phase6/spikes/writing-bytes-through-the-storage-port.md),
finding 3 and ruling 4 ("as proposed, its names chosen in the spec"). One PR here, in `common`
alone. Drafted by the claude agent on 2026-12-06; Jamie ruled on its question the same day
("Decided", at the end)._

## High-level goal

`common` says what an editor of a file's bytes is, and proves it with a suite, so the image
editor and every editor of bytes after it is an element and a descriptor entry. A descriptor
whose format is given a URL may name an editor, and an editor may be given text where its
preview is given a URL, which is how an SVG gets a source view.

## Related context

- Decided on the spike's card: the editor reads by the URL a preview is given; the version it is
  saved against is the host's to keep, and the element never sees it; the contract is
  `getBytes`, `markSaved`, `dirty-change` and `setSource`. A saved picture is not a step to undo:
  the editor keeps its own history while the file is open.
- Decided on the [image spike's](../../phase1/spikes/the-image-editor-in-the-page.md) card: some
  files are shown and cannot be saved over (a GIF, an AVIF, a BMP, a 16-bit PNG), and get "Save
  a copy" as a PNG; which files those are is partly found in the file's content, so no table by
  ending can say it. On the brief: an SVG has a source view and no more (answer 5).
- Main files: `packages/common/src/contracts.ts` (`UrlPreviewElement`, `EditorElement`),
  `format.ts` (`FormatDescriptor`, `FormatElementEntry`), `testing/url-preview.ts` and
  `testing/editor.ts` (the suites this one sits beside), `testing/index.ts`, and the README's
  sections on the contracts and on a format's descriptor.
- What is there: `EditorElement` is text in, text out, and the host decides "unsaved" by
  comparing strings. No format that `needs: 'url'` names an editor, and a descriptor has one
  `needs` for both of its elements.
- After it: [the pane edits bytes](the-pane-edits-bytes.md), which drives this contract.

## Technical requirement

### 1. The contract

In `contracts.ts`, beside `EditorElement`:

```ts
/** What an editor of bytes can save of the source it holds now. */
export interface BytesSaves {
  /** Its bytes may replace the file it was given. */
  over: boolean;
  /**
   * The ending, with its dot, of the file a copy would be (`.png`), or `null`
   * when it can make none. Where `over` is true it is the file's own ending.
   */
  copy: string | null;
}

/** An editor of a file's bytes: the editor of a format that is given a URL. */
export interface BytesEditorElement extends UrlPreviewElement {
  /** What can be saved now. `{ over: false, copy: null }` until the source has loaded. */
  getSaves(): BytesSaves;
  /**
   * The file as it would be saved now, to replace the file (`over`) or to be a
   * new file beside it (`copy`), and how many edits that includes.
   */
  getBytes(as: 'over' | 'copy'): Promise<{ bytes: Blob; edit: number }>;
  /** The host saved over the file what `getBytes` answered with `edit`. */
  markSaved(edit: number): void;
  focus(): void;
}
```

- **`setSource(url, name)`** is `UrlPreviewElement`'s. A new source drops the edits and the
  editor's own history, and is never an edit: no `dirty-change` says `true` for it. An empty
  source lets the file go, as for a preview.
- **`dirty-change`** is a `CustomEvent<{ dirty: boolean }>`, not bubbling, sent when what the
  editor holds stops or starts being what it was last given or last told was saved: on an edit,
  on its own undo back to that state, and on `markSaved`. Never twice running with the same
  value.
- **`edit`** is a count that only grows while one source is held. `markSaved(edit)` makes the
  editor clean only if no edit has been made since the `getBytes` that answered that count, so
  an edit made while a save is on its way stays unsaved.
- **`markSaved` is for a save over the file alone.** A copy is another file; what the host does
  after one is its own (in the local host, [the pane's spec](the-pane-edits-bytes.md)).
- **`saves-change`** is a `CustomEvent<BytesSaves>`, not bubbling, sent when `getSaves()` would
  answer otherwise than it last did: once the source has loaded and the editor knows what the
  file is, and on an edit that changes it.
- **`getBytes` refuses by rejecting,** with an `Error` whose message a host may show: an
  encoder that answered nothing, a picture too large to work on. It rejects for `over` where
  `getSaves().over` is false, and for `copy` where `copy` is `null`. It changes nothing: after
  a rejection the editor is as dirty as it was.
- **`readonly="true"`** disables editing, as for text. `getBytes` still answers.
- **Ready** is `ReadyElement`'s: settled when the source has loaded or failed and is shown.

### 2. The descriptor

In `format.ts`:

- `FormatElementEntry` gains an optional `needs: 'text' | 'url'`: what this element is given,
  where it is not what the descriptor's `needs` says. Read on an `editor` entry; a `preview`
  entry's is the descriptor's.
- **A host mounts an editor by what its entry needs.** Given a URL, the editor answers to
  `BytesEditorElement`; given text, to `EditorElement`. `apply(element, file)` is called with a
  file that carries `url` or `text` accordingly, and tells the two by which is there.
- So **a descriptor that `needs: 'url'` may name an editor** of its bytes, and may instead name
  one of its text (`needs: 'text'` on the entry). The reverse, a text format with an editor of
  bytes, is allowed by the type and asked by nothing.
- A descriptor still names one editor. Two files of one format that want different editors are
  two descriptors, the narrower registered first (the registry's first match wins): an SVG's is
  the host's to compose from the image format's preview and the code format's editor, and the
  pane's spec does so.

### 3. The suite

`describeBytesEditorContract(tag, options)` in `testing/bytes-editor.ts`, exported from the
`./testing` entry. It runs `describeUrlPreviewContract` first, as the editor's suite runs the
preview's. Its options are that suite's, and:

- `edit(el)`: one edit a person would make.
- `undo(el)`, optional: the editor's own undo of it. Without it the undo cases are skipped, and
  the run says so.
- `saves`: what `getSaves()` must answer once `src` has loaded.
- `readBytes(blob)`, optional: assert on what `getBytes` answered.
- `readonly`, default true: whether `readonly="true"` blocks `edit`.

Its cases:

- not dirty after `setSource`, and no `dirty-change` for it;
- `getSaves()` before the load, and `saves-change` with `saves` after it;
- an edit sends one `dirty-change` with `true`; a second edit sends none;
- an undo back to what was given sends `false`;
- `getBytes` answers a `Blob` and a count; the count grows with an edit and not without one;
- `markSaved` with the count `getBytes` answered sends `false`; with an edit made between the
  two it sends nothing, and the editor stays dirty; a stale count is ignored;
- `getBytes` rejects for a save `getSaves()` does not offer, and the editor is unchanged;
- a new source after an edit: not dirty, one `dirty-change` with `false`, the count's growth
  not required to carry over;
- `readonly="true"`: `edit` changes nothing, and `getBytes` answers;
- `focus()` lands inside the element.

### 4. A sample editor

`testing/sample-bytes-editor.ts`, exported from `./testing` as `defineSampleBytesEditor(tag)`:
the least element that keeps the contract. It fetches its source, shows the file's size, and
has one button that appends a byte and one that takes the last edit back. It saves over any
file, and its copy keeps the file's ending. It is for tests: `common`'s own run of the suite,
and the pane's tests in the local host. No page ships it.

### 5. Words

The README's contracts section gains the bytes editor: the interface, the two events, the rule
for `edit` and `markSaved`, and what a host does with them in order (listen, `getBytes`, write,
`markSaved`). Its descriptor section gains the entry's `needs` and the two-descriptor rule, with
the SVG as its example.

## Clarifications

1. **Why the element says what it can save.** The spike's contract had `getBytes()` alone.
   The image spike then found files that can be shown and edited and not saved over, some only
   by reading them (a 16-bit PNG by a byte of its header). The host draws Save and "Save a
   copy" from `getSaves()`, and the list of such cases stays in the format (decided, 1).
2. **Why a count and not a flag.** A save takes time, and an edit may land while it does. The
   text pane compares what it sent with what the editor holds now; comparing two pictures is a
   read of both.
3. **The version is not here.** The element is handed an address and never a validator. A host
   that hashes later changes nothing in this contract.
4. **A new element or a new source.** Either is the host's way to show a changed file. The
   contract asks only that a new source drops the edits.

## Non-goals

- Any editor of bytes: the image editor is phase 4.
- Any host's use of it: [the pane edits bytes](the-pane-edits-bytes.md).
- A way for an editor to ask for a save (a button of its own). Save is the host's.
- Reading a part of the file through the contract: the URL owes ranges.
- The template for a new format: it stays a text format's.
- Context Manager.

## Acceptance / completion checklist

- [x] The types are exported from the package's root and the README names them.
- [x] `describeBytesEditorContract` passes on the sample editor, and each of its cases fails
      when the sample is broken in the one way that case guards (checked once by hand, and said
      in the PR).
- [x] A test of the descriptor rule: a registry holding a narrower descriptor first finds it;
      an entry's `needs` is read as the descriptor's where it is absent.
- [x] The `./testing` entry's own test lists the two new exports, and the root entry imports
      nothing from `testing/`.
- [x] `npm run check` passes.

## Implementation plan

1. The types and the README.
2. The sample editor, then the suite against it.
3. The descriptor's `needs`, its test and its README.

### Work package

- **Owns:** `packages/common/src/contracts.ts`, `format.ts`, `testing/bytes-editor.ts`,
  `testing/sample-bytes-editor.ts`, `testing/index.ts`, and the README.
- **Must not change:** `EditorElement`, `UrlPreviewElement` and their suites; any format
  package; the local host.
- **Before:** [the pane edits bytes](the-pane-edits-bytes.md). **Runs beside:**
  [a file brought into the folder](a-file-brought-into-the-folder.md).

## Decided

Jamie, 2026-12-06, on the draft's one question:

1. **The element says what it can save.** "as written seems reasonable". So the contract is the
   spike's with `getSaves()`, the `saves-change` event and the `'over' | 'copy'` argument added.
   The other way weighed, a table by ending in the descriptor, cannot see a 16-bit PNG or a
   moving picture.

## As built

Built by an Opus 5.5 sub-agent; read and checked by the orchestrating agent.

What the spec left unsaid, and the build chose:

- **A new source after edits sends `dirty-change` with `false`.** The spec's list of when the
  event is sent (an edit, an undo, `markSaved`) left it out, and the suite's case asks it.
- **A new source sends `saves-change` back to `{ over: false, copy: null }`** until it has
  loaded, by the rule that the event is sent when `getSaves()` would answer otherwise.
- **`edit` counts the editor's own undo too,** since an undo changes the bytes, and it keeps
  growing across sources, so a `markSaved` from an earlier source never matches.

Added:

- **`needsOf(format, role)`** in the `./format` entry: what a format's preview or editor is
  given. The pane uses it, and the checklist's test of the rule needed a function to test.
- **`DirtyChangeDetail`,** a name for the event's detail, as `ViewChangeDetail` is.
- **The sample takes options:** its `fetch`, so a test answers each load itself (jsdom has no
  server, and the local host's client may not call the global `fetch`); and `saves`, so the
  pane's tests can see Save or "Save a copy" go away.
- **The suite runs over two samples,** one that saves over and can undo, one that only copies
  and cannot. Cases a sample cannot run are skipped by name: the undo cases without `undo`,
  and the three `markSaved` cases where `saves.over` is false.
- **Two cases beyond the list:** an undo back to what was last saved sends `false` and one
  past it sends `true`; and a new source's bytes are those a fresh editor of it answers.
- **A test of the `./testing` entry,** which did not exist: its exports listed, and the root's
  imports walked to show none reaches `testing/`.

Checked:

- `npm run check` from a clean tree, on top of the journal: 4,539 tests.
- Each of the suite's cases fails when the sample is broken in the way it guards: 22 breaks,
  one at a time, by a script. One break (a new source that kept its edits) failed nothing at
  first, which is what added the second of the two cases above.

Left for later: `describeFormatDescriptor` still decides an editor's content check by the
descriptor's `needs`, not the entry's. Nothing runs a descriptor with an entry's own `needs`
through that suite yet; the SVG's is the host's.
