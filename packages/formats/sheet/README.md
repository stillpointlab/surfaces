# @stillpointlab/sheet-format

Spreadsheet-style CSV grid web components and side-effect-free sheet codecs for Stillpoint Lab
editor surfaces.

## Entrypoints

- `@stillpointlab/sheet-format/csv` — isomorphic bounded CSV parser and serializer
- `@stillpointlab/sheet-format/grid` — registers `<sheet-grid>`, a gutterless data table
- `@stillpointlab/sheet-format/preview` — registers `<sheet-preview>`, an A1-style cells pane
- `@stillpointlab/sheet-format/presentation` — side-effect-free merge, cell-style, and value-format
  validation
- `@stillpointlab/sheet-format/document` — side-effect-free strict `.sheet` parsing and serialization
- `@stillpointlab/sheet-format/interaction` — side-effect-free selection and merged-cell geometry
- `@stillpointlab/sheet-format/editor` — registers `<sheet-editor>`, an interactive CSV and `.sheet`
  grid
- `@stillpointlab/sheet-format` — the `.sheet` codec, the selection model, the presentation rules,
  the elements' types (`SheetEditor`, `SheetGrid`, `SheetPreview`) and `setErrorHandler`; registers
  nothing
- `@stillpointlab/sheet-format/format` — the format descriptor, `sheetFormat`; registers nothing

## The format descriptor

`@stillpointlab/sheet-format/format` exports `sheetFormat`, which a host registers (see
`@stillpointlab/common-format/format`): it opens `.csv` and `.sheet`, needs the file's text, and
`apply` hands a `.sheet` file to `setDocumentSource` and anything else to `setContent`. Presentation
overrides are a caller's own, beyond the descriptor. Importing it defines no element and loads no
engine; `load()` resolves to the package's own `./preview` or `./editor` module, so an element is
never defined twice. The build splits so that it can: `format.js` imports `preview.js` and
`editor.js` themselves, and shared code goes to `dist/chunks/`, which `sideEffects` lists.
`src/entries.test.ts` keeps the entry light, and `src/format.test.ts` runs
`describeFormatDescriptor` over it.

## Usage

```ts
import '@stillpointlab/sheet-format/preview';

const preview = document.createElement('sheet-preview');
preview.setContent('Name,Value\r\nCoffee,12');
document.body.append(preview);
```

Structured consumers can bypass CSV:

```ts
import '@stillpointlab/sheet-format/grid';

const grid = document.createElement('sheet-grid');
grid.setData(
  [
    ['Name', 'Value'],
    ['Coffee', '12'],
  ],
  { headerRow: true }
);
document.body.append(grid);
```

Presentation formatting and CSV safety are also available as side-effect-free public helpers:

```ts
import { escapeCsvFormulaValue, serializeCsv } from '@stillpointlab/sheet-format/csv';
import {
  formatSheetCellValue,
  type EffectiveSheetValueFormat,
} from '@stillpointlab/sheet-format/presentation';

const format: EffectiveSheetValueFormat = {
  kind: 'currency',
  currency: 'CAD',
  decimalPlaces: 2,
};

formatSheetCellValue('12.345', format); // "$12.35"
serializeCsv([[escapeCsvFormulaValue(' =SUM(A1:A2)'), '12.345']], {
  escapeFormulas: false,
});
```

`formatSheetCellValue` uses the sheet display contract (fixed `en-US`, grouping, and half-expansion)
without changing the supplied raw string. Keep that raw value for editing, persistence, search, and
export. `escapeCsvFormulaValue` prefixes formula-triggering text—including triggers after leading
whitespace—with an apostrophe. Call it only for cells your schema knows are textual, then serialize
the already-classified rows with formula escaping disabled so negative numeric cells stay numeric.

Both elements accept zero-based, half-open merge and cell-style ranges as atomic presentation
input:

```ts
grid.setData(
  [
    ['Grouped heading', ''],
    ['One', 'Two'],
  ],
  {
    headerRow: true,
    presentation: {
      merges: [{ startRow: 0, endRow: 1, startColumn: 0, endColumn: 2 }],
      formats: [
        {
          range: { startRow: 0, endRow: 1, startColumn: 0, endColumn: 2 },
          bold: true,
        },
      ],
      alignments: [
        {
          range: { startRow: 0, endRow: 1, startColumn: 0, endColumn: 2 },
          horizontal: 'center',
          vertical: 'bottom',
        },
      ],
      valueFormats: [
        {
          range: { startRow: 1, endRow: 2, startColumn: 1, endColumn: 2 },
          kind: 'currency',
          currency: 'USD',
          decimalPlaces: 2,
        },
      ],
    },
  }
);
```

## Interactive selection

`<sheet-editor>` adds one accessible source-coordinate selection without changing CSV values. Arrow
keys move the active cell, Shift+Arrow extends the range, and pointer dragging selects a rectangle.
A drag carried past the grid's edge keeps the rectangle it had, and a release out there leaves it
selected. Merged ranges are always entered, crossed, and selected as complete units.

```ts
import '@stillpointlab/sheet-format/editor';

const editor = document.createElement('sheet-editor');
editor.setContent('Name,Value\nCoffee,12', {
  presentation: {
    merges: [{ startRow: 0, endRow: 1, startColumn: 0, endColumn: 2 }],
  },
});
document.body.append(editor);
editor.focus();
```

Empty and ragged CSV expose one bounded virtual authoring row/column, but selection alone never
materializes those cells.

The editor provides a fast-entry keyboard profile:

| Key in navigation   | Result                                     |
| ------------------- | ------------------------------------------ |
| Enter               | Edit the active value                      |
| Printable character | Replace the active value and edit          |
| Arrow / Shift+Arrow | Move / extend selection                    |
| Ctrl/Cmd+C          | Copy the logical selection as literal TSV  |
| Ctrl/Cmd+V          | Paste a TSV rectangle at the top-left cell |
| Delete / Backspace  | Clear the selected cell values             |
| Ctrl/Cmd+Z / Ctrl+Y | Undo / redo a committed transaction        |

Quick edit assigns Escape to cancel, Enter/Shift+Enter to commit and move down/up, and an unmodified
arrow to commit and move in that direction. F2 or double-click switches to caret edit, where arrows,
Home/End, text selection, clipboard commands, and native undo remain ordinary textarea behavior.
Alt/Option+Enter inserts one LF line break without leaving the cell. Plain Enter still commits and
moves down. Ctrl/Command+Enter remains unassigned for a future range-fill command.

Tab commits through ordinary focus traversal rather than trapping focus inside the grid.

Grid copy and paste use synchronous browser clipboard events, so keyboard shortcuts, browser menu
commands, and spreadsheet applications share the same plain-text path. Copy emits the complete
merge-expanded rectangle with covered and virtual coordinates blank. Paste accepts bounded,
quoted tab/newline-delimited values at the selection's top-left; it does not tile a scalar across a
larger selection or carry formats, value formats, alignments, or merges. Literal tabs, multiline
values, quotes, leading zeroes, HTML-looking text, and formula-looking text round-trip without
evaluation or coercion.

Chromium aims a copy or a paste at the focused cell. Firefox aims it at the document's selection,
and at `<body>` when there is none, so the event never passes the editor. The editor therefore
also listens on its document while it is connected, and takes such an event when the focus is in
its grid and the page has no selection of its own. A selection of the page's own is the page's to
copy.

Delete and Backspace clear only materialized values and retain ragged row lengths, explicit trailing
fields, and document presentation. Paste and clear are each one undoable transaction and one
complete-source event when they change content. A valid read-only grid still permits cell copy, but
paste and clear are unavailable. While either edit textarea is open, native text clipboard,
Delete/Backspace, selection, and undo behavior remain untouched.

`getContent()` and `content-change` include the open draft so hosts can autosave safely. No-op,
cancel, and undo-to-baseline restore the original CSV byte-for-byte. A real edit preserves BOM,
dominant record ending, and final-record termination while safely canonicalizing CSV quoting.

## Editor toolbar

Every editor toolbar inserts one row above or below the current selection, inserts one column before
or after it, and deletes the active row or column. Insertions use the outside edge of a rectangular
selection; deletion uses its active endpoint. A command collapses selection onto the inserted line
or nearest surviving cell and returns focus to the grid.

Explicit `.sheet` document sessions additionally show Bold, Italic, Strikethrough, two compact
alignment flyouts, and five value-format controls. Currency and Percent apply the standard
two-decimal preset, the decimal buttons adjust precision, and the Value format menu offers
Automatic, Number, Currency, Percent, Date, Time, and Date time. The controls report homogeneous or
mixed selection state, target the complete merge-expanded stored selection, and do not pad ragged
rows. Plain `setContent()` CSV sessions never show or persist them.

Value formatting changes presentation only. Navigation displays a fixed `en-US` rendering, while
editing, copy/paste, serialization, undo, and download keep the exact raw cell string. Incompatible
numeric or temporal text remains visibly raw. Automatic clears formatting and restores that raw
display. A decimal adjustment on Automatic starts from the raw value's fractional precision (or
zero for empty/incompatible text) and installs an explicit Number format.

A toolbar command leaves the focus on its button. When a command disables its own button (the
tenth decimal place added, or the last one taken away), the focus goes to the active cell: it is
never left on the page, where the next Ctrl+Z would be the host's and not the editor's.

The trailing virtual row and column are not stored dimensions. Inserting from either side of a
virtual edge appends one materialized line, while deleting a virtual line is disabled. Column
commands are global spreadsheet operations, so they pad ragged rows to the widest stored row before
inserting or deleting a field. Deleting the only stored row or column produces the empty matrix.

Tab reaches the toolbar through one roving tab stop. Left/Right and Home/End move among enabled
buttons, and Escape returns to the active grid cell. Read-only editors retain the visible toolbar
with disabled controls; malformed and truncated sources omit it.

Each successful command emits one complete `content-change` and is one Ctrl/Cmd+Z transaction.
Clicking a command during cell editing first commits that cell, leaving the commit and structural
or presentation action as two undo steps. Structural changes preserve CSV source style and update
all embedded `.sheet` presentation coordinates atomically.

## `.sheet` documents

The versioned `.sheet` envelope keeps a CSV body and range-based presentation in one text document:

```text
---
sheet: stillpoint/v1
format: csv
presentation:
  merges:
    - range: A1:C1
  formats:
    - range: A1:C1
      bold: true
    - range: B2
      italic: true
      strikethrough: true
  alignments:
    - range: A1:C1
      horizontal: center
      vertical: bottom
  valueFormats:
    - range: B2:C2
      kind: currency
      currency: USD
      decimalPlaces: 2
---
Quarter,Revenue,Cost
Q1,1200,800
```

Select document handling explicitly. The editor and the preview accept the original source through
`setDocumentSource`: the editor preserves an unchanged document byte-for-byte, and both show the
source as given in their raw view, or with the error when the envelope does not parse. Prefer it
whenever the host has the text. A host that already holds a parsed document can pass it to the
preview or the grid with `setDocument`; the preview's raw view is then the document serialised.
Plain CSV remains plain CSV and is never sniffed for an envelope.

```ts
import { parseSheetDocument } from '@stillpointlab/sheet-format/document';
import '@stillpointlab/sheet-format/editor';
import '@stillpointlab/sheet-format/preview';

preview.setDocumentSource(source);
editor.setDocumentSource(source);

const parsed = parseSheetDocument(source);
if (parsed.ok) grid.setDocument(parsed.document);
```

An optional call-site presentation resolves `merges`, `formats`, `alignments`, and `valueFormats`
independently. Omitted or `undefined` sections inherit embedded presentation, `null` suppresses all
presentation, an empty section clears only that section, and a supplied section replaces it.
Call-site overrides remain view-only; an editor disables authoring for a presentation section
masked by an override.

Format rules support `bold`, `italic`, and `strikethrough`; alignment rules support physical
`left`/`center`/`right` and `top`/`middle`/`bottom`. A later overlapping rule wins only for the
properties it supplies. Canonical serialization removes false/default-only state and writes stable,
non-overlapping rectangles. Persisted style ranges use `A1` for a singleton or `A1:C3` for a
rectangle, while merge ranges continue requiring at least two cells.

Value-format rules use a complete `kind` descriptor. Number and Percent require `decimalPlaces`
from 0 through 10; Currency also requires a three-letter uppercase designator. Date, Time, Date
time, and Automatic carry no numeric options. Later rules replace the complete descriptor, and
Automatic cancels earlier value formatting in its range. Temporal formats accept strict ISO-like
civil values or spreadsheet serial days from December 30, 1899; rendering never applies a browser
timezone.

`getContent()` returns the exact original `.sheet` source until a value changes, including after
cancel or undo-to-baseline. After a real edit:

- **The envelope is written back as its own text** while the presentation is what the file holds:
  a comment, the order of its keys, their spelling, and `format` given or left out all stay.
- **A change to the presentation writes the envelope anew**, in one spelling: `sheet`, `format`,
  then the rules in block style. That is a formatting or alignment edit, or a row or column moved
  under a range. A comment in the envelope goes then.
- **The body keeps its own line ending and its final newline or none**, whichever way the envelope
  is written. Rows are written anew, so quotes a cell did not need go.

Call-site presentation remains view-only and is never serialized.

Editing the `.sheet` envelope itself, formulas, workbook formats, and direct Merge/Unmerge remain
outside this package surface.

## Theming

All three elements follow host theme changes through the Stillpoint tokens
`--spl-text-primary`, `--spl-text-muted`, `--spl-background-primary`, `--spl-header-bg`,
`--spl-border-light`, `--spl-primary-blue`, and `--spl-error-color`. Standalone consumers receive
contrasting light/dark fallbacks through `prefers-color-scheme`.

Owners can override individual sheet surfaces with `--spl-sheet-text`, `--spl-sheet-muted`,
`--spl-sheet-background`, `--spl-sheet-header-background`, `--spl-sheet-border`,
`--spl-sheet-focus`, `--spl-sheet-selection`, and `--spl-sheet-danger`.

## Scripts

Use Node.js 24.15+ on the 24.x line for development. Node.js 22.22.2+ on the
22.x line and 26+ also satisfy the build and test requirements.

- `npm run build` — generate styles and bundle ESM/CJS plus declarations
- `npm run dev` — run the standalone fixture harness
- `npm test` — run Vitest/jsdom coverage
- `npm run typecheck`, `npm run lint`, `npm run format`
