---
column: todo
created: 2026-12-20T01:37:00-07:00
tags: [formats, feature, code]
---

# Spec: errors at their line and column

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19: a spec first. From
the seed
[errors at their line and column](../seeds/errors-at-line-and-column.md). Not
built. It asks Jamie five things, each with the answer it recommends._

_Back in the pool on 2026-12-20 (Jamie): not built in stage 8. Its questions are still open._

## High-level goal

A file with an error shows it where it is. Today the place is words in a message ("YAML parse
error … at line 3, column 1"), read on the app's page, and the editor that opens from there
starts at the top and marks nothing. After this, the code editor and the code preview mark the
line, say the message there, and the link from an app's parse error opens the file at that
place.

## Related context

- The seed, and Jamie's two notes of 2026-11-18 in it.
- `packages/formats/code`: `<code-editor>` and `<code-preview>` are both CodeMirror views (the
  preview a read-only one with line numbers). Neither takes a problem. `@codemirror/lint` is
  installed, as a dependency of the `codemirror` package the format already uses, and is not
  loaded.
- The `yaml` library keeps a position as data: `parseDocument(text).errors[n].linePos` is
  `[{ line, col }, { line, col }]`, 1-based. The inventory's parsers throw that away
  (`parseZoneFile` in `packages/apps/inventory/src/zone.ts`, `manifest.ts`) and keep the
  message.
- `@codemirror/lang-json` exports `jsonParseLinter`.
- The link from a zone's parse error to its editor is built
  ([a zone's parse error links to its editor](../../stage8/phase7/specs/a-zones-parse-error-links-to-its-editor.md)). It
  carries no position.
- The local host's address for a file is `#/edit/<path>`, with no query
  (`packages/hosts/local/src/client/address.ts`).

## What is built, in three steps

Each step is one pull request and stands without the next.

### Step 1: a problem, and the two elements that show one

- **`Problem` in `common`** (`contracts.ts`):

  ```ts
  interface Position {
    /** 1-based. */
    line: number;
    /** 1-based, in UTF-16 code units, as the `yaml` library and CodeMirror count. */
    column: number;
  }
  interface Problem {
    message: string;
    severity: 'error' | 'warning';
    from: Position;
    /** Where it ends; without one, the rest of `from`'s line. */
    to?: Position;
  }
  ```

- **An optional member of the format contract**, `ProblemsElement`:
  `setProblems(problems: readonly Problem[]): void` and
  `revealPosition(position: Position): void`. `<code-editor>` and `<code-preview>` keep it. A
  format with no lines (the sheet's grid, an image) leaves it out, and a host asks with a type
  guard from `common` (`takesProblems(element)`). Raw views are the code editor, so md's and
  xmdl's raw views have it with no work of their own.
- **The editor** shows a problem as CodeMirror's lint does: a mark under the text, a marker in
  the gutter, the message on hover and at the caret (`setDiagnostics`; the engine's lint module
  is loaded the first time problems are given, never before). A position past the end of the
  text is clamped to the last line. `revealPosition` scrolls the line to the middle of the view
  and puts the caret there, without taking focus.
- **The preview** marks the line and shows the message under it as text, since a preview has no
  caret and a hover is not there for a keyboard. `revealPosition` scrolls the line into view.
- **For a screen reader**, the element keeps a visually hidden list of its problems ("Line 3,
  column 1: …"), `role="status"`, so a problem that arrives is said once.
- **Colours** are the tokens there are: `--spl-alert-*` for an error, and the warning's from the
  same family. No new token.
- **Problems given by a host go stale as the text changes.** The editor drops them at the first
  edit; the host gives them again when it knows more (after a save).

### Step 2: the code format finds a JSON or YAML file that does not parse

- **JSON**: `jsonParseLinter`, loaded with the JSON language.
- **YAML**: the `yaml` library's `parseDocument`, its errors and warnings turned into
  `Problem`s by their `linePos`. Loaded when a YAML file is first shown, in a chunk of its own
  (the library is 448 kB on disk before minifying; the apps already ship it, and a host's
  bundler shares the one copy).
- The editor checks when it is given text and 500 ms after the last edit. The preview checks
  when it is given text.
- The format's own problems and a host's are kept apart and shown together: an edit drops the
  host's and keeps checking the format's.
- A file over 256 KiB is not checked.

### Step 3: the link from an app's parse error carries the place

- **The inventory keeps the position**: `ZoneParseResult`'s failure and the manifest's gain
  `at?: Position`, from the first error's `linePos`. The message's words stay as they are.
- **`link-editor`** gains an optional `at`, and `InventoryLinks.editor(path, at?)` a second
  argument. Optional, so Context Manager's pin moves with no change there.
- **The local host's file address** gains `?at=<line>:<column>` (`#/edit/inventory/rooms/a.yaml?at=3:1`).
  A `?` in a path is already percent-encoded, so the split is safe. The pane calls
  `revealPosition` once the view is ready. A locked file still opens in its preview, which
  reveals the line too, and step 2 marks the error there.
- **The tasks app is not touched** (stage 8's). Its manifest's parse error can follow the same
  way afterwards.

## Out of scope

- **What an app thinks of a file that parses**: a zone that is YAML and is not a zone, a
  manifest's validation errors with their YAML paths. Those reach a file's view through the
  host, with the seed
  [an app's errors in the explorer](../seeds/app-errors-in-the-explorer.md),
  and use `setProblems` when they do.
- **Any language but JSON and YAML.** A syntax tree with an error node says where and not what;
  type checking is a host's.
- **The md editor's rich view and the sheet's grid.**
- **Context Manager.** Its pin, and whether its pages give `at`, come later.

## Questions for Jamie, each with a recommended answer

1. **Does the code format load the `yaml` library to check a YAML file itself?** Recommended:
   yes, in step 2, loaded only for a YAML file. The other way is JSON alone now, and a YAML
   error marked only when an app gives its position (step 3), which leaves a plain YAML file
   with no app unmarked.
2. **When do an editor's problems go away?** Recommended: the format's own are checked again
   500 ms after the last edit; a host's are dropped at the first edit. The other way is to keep
   a host's until it gives new ones, which leaves a mark on a line that may have been fixed or
   moved.
3. **Does the place go in the address?** Recommended: yes, `?at=3:1`, so Back, a reload and a
   pasted link land on the line. The other way is to pass it in memory, with the address
   unchanged; then a reload opens at the top.
4. **How does the preview say the message?** Recommended: under the marked line, as text. The
   other way is one list above the file, each entry a link to its line, which keeps the file's
   lines unbroken and costs a jump.
5. **Three pull requests, or the first two as one?** Recommended: three. Step 1 alone shows
   nothing to a person until a host or step 2 gives a problem, so it is tested by its own tests
   and the harness (a "Problems" control), and reviewed as a contract.

## How it is checked

- Step 1: unit tests of the positions (a column past the line's end, a line past the file's, a
  CRLF file, an astral character before the column); the two elements' tests for the mark, the
  message, the hidden list and the drop at an edit; a harness control that gives problems; a
  look in Chromium and Firefox, light and dark.
- Step 2: a file of each kind that parses and one that does not, in both elements; the check
  after an edit; the size of what a page loads for a `.txt`, a `.json` and a `.yaml` (the entry
  test that keeps the format's entries light, extended).
- Step 3: the inventory's tests for `at`; the local host's address tests; a walk in the built
  host: a zone file with a broken line 3, the app's page, the link, the editor open at line 3
  with the mark, and the same with the app's files locked.
- Safari is Jamie's, as ever.
