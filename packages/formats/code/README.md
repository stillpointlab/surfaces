# @stillpointlab/code-format

A CodeMirror-based code editor web component — `<code-editor>` — with syntax
highlighting for popular languages and line numbers. It is the code-file sibling of
[`@stillpointlab/md-format`](../md) and honors the same host contract, so the
two are interchangeable behind a shared `EditorElement` interface.

## Usage

```ts
import '@stillpointlab/code-format/editor'; // registers the <code-editor> element

const editor = document.querySelector('code-editor');
editor.setContent('print("hello")');
editor.setAttribute('language', 'python');

editor.addEventListener('content-change', (e) => {
  console.log(e.detail.content); // current text on every edit
});
```

```html
<code-editor language="python"></code-editor>
<!-- read-only, highlighted view -->
<code-editor language="python" readonly="true"></code-editor>
<!-- keyboard mode selector defaults to normal -->
<code-editor language="python" keymap-mode="normal"></code-editor>
```

## Entry points

- `.`: `CodeEditor`, the editor's type, and the logging setters. It registers no element.
- `./editor`: `<code-editor>`, with `findLanguage` and `loadLanguage`.
- `./preview`: `<code-preview>`, the read-only view.
- `./diff`: `<code-diff>`, the read-only side-by-side diff.
- `./diff-options`: what a host needs around the diff before the element is there; see "Around
  the diff". It registers no element and loads no CodeMirror.
- `./format`: `codeFormat` and `languageFromPath`; see "The format descriptor".

## Contract

The element matches `<md-editor>` so it drops into the same host machinery
(autosave, publish, share):

- `setContent(content: string): void` — replace the document.
- `getContent(): string` — current text (works before the lazy view loads, too). Text is
  returned as set until an edit; an edit keeps the line break of the text as set (CRLF stays
  CRLF), though CodeMirror itself joins lines with LF.
- `focus(): void`.
- `content-change` — `CustomEvent<{ content: string }>` fired on every edit.
- `readonly` attribute — `"true"` makes the view non-editable.
- `language` attribute — a CodeMirror language name (e.g. `python`, `javascript`,
  `json`); unknown/absent values render as plain text (line numbers only).
- `.luau` files and `language="Luau"` use a lazy stream highlighter shared with the preview
  and diff. It recognizes type declarations, Luau literals and operators, comments and backtick
  strings. Interpolated strings get one style throughout. Type checking and execution belong
  to the host.
- `keymap-mode` attribute — keyboard mode selector. `normal` and `vim` are supported.
- `indent` and `indent-default` attributes, and `getIndent()` — how the editor indents; see
  "Indentation".

A file dropped on the editor does nothing: its text is not read in, and the browser does not open
the file. While files are dragged over it, the drag is told no drop can be made there (`dropEffect`
is `none`), though CodeMirror still draws its drop caret. The drag's events still bubble to the
host, cancelled. A drag of text, from inside the editor or from elsewhere, still moves or puts in
its text.

Importing an entry (`.`, `./editor`, `./preview` or `./diff`) defines its element and
loads no CodeMirror: the engine loads when an element first connects, and a language's
grammar when it is first used. A host can therefore define `<code-editor>` on any page
that might need it (such as a raw view) and pay only for the element module, a few KB.
`src/entries.test.ts` keeps it so. `findLanguage(name)` resolves asynchronously for the
same reason.

## The format descriptor

`@stillpointlab/code-format/format` exports `codeFormat`, which a host registers (see
`@stillpointlab/common-format/format`), and `languageFromPath(path)`, the language a path implies by
its extension (`app.py` → `Python`) or `null`. It opens every extension with a language (the table
started as Context Manager's), needs the file's text, and `apply` sets `language` from the path, or
removes it when the path has none, then calls `setContent`. `applyPath` sets the language alone,
for a file renamed with edits in it. That removal is how a host's fallback
shows any other text file as plain text, so register `code` last and as the registry's `fallback`:
it opens `.md` and `.markdown` too, which `md` should win. Importing it defines no element and loads
no engine; `load()` resolves to the package's own `./preview` or `./editor` module, so an element is
never defined twice. The build splits so that it can: `format.js` imports `preview.js` and
`editor.js` themselves, and shared code goes to `dist/chunks/`, which `sideEffects` lists.
`src/entries.test.ts` keeps the entry light, and `src/format.test.ts` runs
`describeFormatDescriptor` over it.

## Around the diff

`<code-diff>` takes four attributes a host chooses for a person: `wrap` and `collapse-unchanged`
(both on unless `"false"`), `ignore-whitespace` and `show-whitespace` (both off unless `"true"`).
`@stillpointlab/code-format/diff-options` holds what every host would otherwise write around
them. It has no DOM, so a host can use it before the element is loaded, and on a server.

```ts
import {
  DIFF_WHITESPACE, // ['compare', 'ignore', 'show'], in a control's order
  diffAttributes,
  whitespaceDifference,
  whitespaceNote,
} from '@stillpointlab/code-format/diff-options';

for (const [name, value] of Object.entries(
  diffAttributes({ whitespace: 'ignore', wrap: true, collapseUnchanged: false })
)) {
  diff.setAttribute(name, value);
}

const note = whitespaceNote(whitespaceDifference(left, right), {
  whitespaceOnly: 'This file differs from the last commit in whitespace alone.',
});
```

- **The three modes.** `compare` marks whitespace as any other change, `ignore` passes over
  whitespace within a line, and `show` draws it. `diffAttributes` always gives the two whitespace
  attributes, and gives `wrap` and `collapse-unchanged` only where the option is given, so a host
  that leaves them out leaves the element's defaults alone.
- **The note.** The element compares lines and not their endings: a side that is CRLF where the
  other is LF shows no line as changed for that alone, though git may count every one. And with
  `ignore` chosen, two sides that differ in whitespace alone show nothing at all. So a host says
  it in words above the view. `whitespaceDifference(left, right)` answers what differs, as data:
  `null`, or `{ only: 'endings' | 'whitespace' | null, endings: { left, right } | null }`, each
  side's endings being `'LF'`, `'CRLF'` or `'mixed'` (`lineEndings` reads one text's).
- **The words.** `whitespaceNote(difference, words?)` turns that into a sentence, or `null`. Its
  default words (`DIFF_NOTE_WORDS`) name the sides as the element lays them out, "on the left" and
  "on the right". A host that knows what its sides are gives its own for any of the three
  (`whitespaceOnly`, `endingsOnly`, `endingsToo`) and keeps the defaults for the rest. The control,
  its labels and where the choice is kept are the host's.

## Keyboard modes

`<code-editor>` exposes a formal, optional keymap API for hosts that want to persist or coordinate
keyboard preferences across editor packages:

```ts
type EditorKeymapMode = 'normal' | 'vim';
type EditorKeymapModeStatus = 'applied' | 'unsupported';

interface EditorKeymapModeResult {
  requestedMode: EditorKeymapMode;
  activeMode: EditorKeymapMode;
  status: EditorKeymapModeStatus;
  reason?: string;
}

editor.getSupportedKeymapModes(); // readonly EditorKeymapMode[]
editor.getKeymapMode(); // EditorKeymapMode
await editor.setKeymapMode('vim'); // EditorKeymapModeResult
```

Vim bindings are loaded dynamically the first time Vim mode is requested. Unsupported requests are
non-fatal and leave the active mode unchanged. In read-only mode the toolbar is hidden and only
`normal` is available; mode-specific command filtering is left to future package work.

In Normal mode, `Tab` indents and `Shift-Tab` outdents by the editor's unit (see "Indentation"),
using CodeMirror's language-aware indentation rules. To move keyboard focus out of the editor, press `Escape` and then `Tab` (or `Shift-Tab`) within
two seconds. CodeMirror's persistent tab-focus toggle is `Ctrl-m` on Windows/Linux and `Shift-Alt-m`
on macOS. When text is selected, `ArrowUp` and `ArrowDown` move one visual line from the active end
of the selection on the first key press instead of only collapsing the selection.

## Indentation

The editor indents a file the way the file is already indented. It has no control for it: the
file decides, and a host may say otherwise.

One step of indentation, the unit, is a tab or 2, 4 or 8 spaces. It is settled in this order:

1. **The host's word**, the `indent` attribute: `tab`, `2`, `4` or `8`. `auto`, the default,
   leaves it to the next three.
2. **The text**, read when `setContent` is called and not at an edit. Where more indented lines
   start with a tab than with spaces, the unit is a tab. Otherwise it is the widest of 8, 4 and 2
   that divides the leading spaces of nine in ten of the lines indented with spaces. Blank lines,
   a line that starts with one space and a block comment's continuation (` * …`) are passed over,
   and the first 2,000 lines are read.
3. **The host's default for the file**, the `indent-default` attribute (`tab`, `2`, `4` or `8`),
   for a new file or one with no indented line. The format descriptor sets it from the path
   (`indentDefaultFromPath` in `./format`): a tab for `.go`, `Makefile`, `GNUmakefile`, `.mk` and
   `.tsv`, and four spaces for `.py` and `.rs`.
4. **Two spaces.**

`getIndent()` answers the unit in force: `'tab'`, `2`, `4` or `8`. It works before the view
loads.

`Tab`, `Shift-Tab` and `Enter` follow the unit. Where it is spaces, `Tab` indents the line
wherever the caret is. Where it is a tab, `Tab` types a tab at the caret, so a Makefile's recipe
line and a tab-separated line can be written, and indents the lines of a selection. A tab is drawn
four columns wide, in the editor, the preview and the diff.

Not here: converting a file from one style to the other, the tab's drawn width as a setting, and
an `.editorconfig` (a host could read one and set `indent`). In Vim mode `>>` follows the unit;
Vim's own `shiftwidth` and `expandtab` settings were not tried.

## Theming

The editor, preview, and diff surfaces inherit Stillpoint design-token custom properties when a
host provides them and include standalone fallbacks. Set `--spl-code-selection-bg` on the component
or an ancestor to customize the primary text-selection background. The active-line background uses
`--spl-code-active-line-bg`; keep its value translucent so the selection layer remains visible
through it.

The code's own colours are CodeMirror's default highlight style, each colour under a property a
host may set: `--spl-code-keyword`, `--spl-code-string`, `--spl-code-comment`, `--spl-code-literal`
(a number), `--spl-code-atom`, `--spl-code-regexp`, `--spl-code-definition`, `--spl-code-local`,
`--spl-code-property`, `--spl-code-type`, `--spl-code-class`, `--spl-code-macro`, `--spl-code-meta`
and `--spl-code-invalid` (`src/editor/highlight.ts`). The fallbacks are the default's colours, which
are drawn for a light ground, so a host with a dark scheme sets all fourteen there: the local host
and the harness do. The editor, the preview and both sides of the diff share them.

## Scripts

Use Node.js 24.15+ on the 24.x line for development. Node.js 22.22.2+ on the
22.x line and 26+ also satisfy the build and test requirements.

- `npm run build` — generate styles, then bundle with tsup (ESM + CJS + d.ts).
- `npm run dev` — standalone playground at <http://localhost:5181>.
- `npm test` — unit tests (Vitest + jsdom).
- `npm run lint` / `npm run format:fix`.

## Logging

Editor logs default to `console`. A host can route them via `setErrorHandler` /
`setReporter`, which the root and `./editor` export.
