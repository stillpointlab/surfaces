---
column: todo
created: 2026-08-01T22:30:57-07:00
tags: [formats]
---

# Sheet Editor Test Plan (local)

> **Rewritten for this repository on 2026-12-20.** The plan came from Context Manager on
> 2026-11-14, written for the sheet format as mounted there, and was never walked. Its steps now
> run in the local host (`packages/hosts/local`) and in the harness (`npm run dev`). What was
> Context Manager's host behaviour has gone with it: creating and linking a digital good,
> autosave, drafts and publishing, the project, public and library previews, Copy Contents and
> download, and the check-in pull request. The local host's own equivalents stand in their
> place: a file in a folder, Save, the Changes view and the commit.
>
> This card is the plan. A walk of it is a copy under a stage's `tests/`, ticked, with a note
> under any step that was not driven or did not pass. It was first walked on 2026-12-20
> (`stage8/phase7/tests`), and its words were corrected from what that walk saw.

A hand and script pass over CSV and `.sheet` files: the preview, selection, editing, the clipboard
and clear commands, the structure, text-formatting and value-formatting controls, and what the
host does with the result. It covers the ordinary cases. Codec boundaries, IME events and every
merge and format partition are the package's own tests'.

Background: [`packages/formats/sheet/README.md`](../../../../packages/formats/sheet/README.md) and
[`packages/hosts/local/README.md`](../../../../packages/hosts/local/README.md).

## Setup (once)

- [ ] `npm ci && npm run build`, then `node packages/hosts/local/bin/surfaces.js <folder>`: the
      built page with its content security policy. Open the address it prints.
- [ ] `<folder>` is a scratch git repository with one commit, holding in `sheets/`:
      `inventory.csv`, `edge-cases.csv`, `edge-cases.sheet` and `merged-regions.sheet` (from
      `fixtures/sheets/` in `stillpointlab/scratch`); `styled.sheet` and `values.sheet` (the
      harness fixtures ".sheet overlapping/mixed formatting" and ".sheet value formatting", each
      as the harness's source pane shows it); `ragged.csv` (the harness's "Ragged rows");
      `malformed.csv` (`"Unclosed quoted field`); `large.csv` (over 256 KiB); `long.csv` (1,001
      rows); `broken.sheet` (the harness fixture ".sheet malformed formatting").
- [ ] `manual-sheet.csv` made empty at the folder's root, by the explorer's "New file…".
- [ ] The harness: `npm run dev`, open the address it prints, and choose the sheet format. Its
      fixture picker, Read-only, Narrow panes and Dark are used below. Its Raw box stays ticked
      after a fixture that cannot be read: untick it before the next.
- [ ] The browser's developer tools at hand, for the focus, the console and the network.
- [ ] A spreadsheet application at hand for the clipboard step marked **by hand**. Chromium,
      Firefox and Safari, each where there is one.

---

## 1. Happy paths

### 1A. A CSV's preview and its editor

- [ ] `sheets/inventory.csv` chosen in the tree → the preview is an addressed sheet with column
      letters and row numbers, not comma-delimited text.
- [ ] The preview keeps `Widget, Deluxe` as one cell, shows `Café Mug`, and shows `=SUM(D2:D5)`
      as text.
- [ ] Row gutters are narrow (about four small digits wide), a row is about 20 px high, and the
      cells are spreadsheet-dense at the browser's normal zoom.
- [ ] Edit → the same file in `<sheet-editor>`, A1 active, nothing unsaved. Preview and Edit
      again → the same file, and no second file in the folder.
- [ ] `sheets/edge-cases.csv` → the columns run to `AB` in the preview, and to `AC` in the
      editor, whose last column is the virtual one; the quoted commas, the doubled quotes, the
      line break inside a cell, the short rows and the `<script>` text are each text in their
      cells, and no script runs.

### 1B. Selection and movement

- [ ] `manual-sheet.csv` in Edit: A1 can be selected though the file is empty. It is the only
      cell (the virtual row and column come with the first filled cell), and the arrow keys
      leave nothing unsaved.
- [ ] A 3×3 table typed in, then each arrow key → the active outline moves one cell, does not
      wrap, and stops at the top and left edges.
- [ ] Shift held while moving right and down → one rectangle is highlighted; back the other way
      → it shrinks, its anchor where it was.
- [ ] A click on a cell, then a drag across several, released just outside the last → the same
      rectangle stays selected, and the keys carry on from its active end.
- [ ] Tab from the sheet → focus leaves the element; it is not held in every cell.

### 1C. Quick edit

- [ ] Enter on a filled cell → an input opens with the cell's exact value; changed, then Escape
      → the value and the source are as before, and focus is back on the cell.
- [ ] A printable character typed while navigating → it replaces the value and starts a quick
      edit; Enter commits and selects the cell below; Shift+Enter commits and selects the one
      above.
- [ ] In a quick edit, a value changed and each plain arrow pressed → the value commits once and
      the selection moves that way.
- [ ] A value changed, then a click on another cell → the edit commits before the other becomes
      active. Another changed, then a click outside the editor → it commits before focus leaves.
- [ ] `0012`, a value with spaces around it and `=A1+1`, in three cells → each stays the text
      typed: nothing trimmed, nothing coerced, nothing evaluated.
- [ ] In navigation, Ctrl/Cmd+Z undoes the last committed cell and redo restores it; a move of
      the selection alone is no undo step.

### 1D. Caret edit and cells of several lines

- [ ] F2 on a filled cell → a caret edit opens at the end of the exact value. A double click on
      another cell selects it and opens the same.
- [ ] In a caret edit, Left, Right, Up, Down, Home, End, Shift-selection, the clipboard keys and
      the textarea's own undo act on the text and never move the grid's selection.
- [ ] The caret in the middle of a value, then Alt/Option+Enter → one line break, the caret
      after it, the editor still open.
- [ ] Enter → the value commits with both lines and the selection moves down. Opened again, both
      lines are there. Saved → the preview and the file on disk keep them as one quoted field.
- [ ] Another change of several lines, then Escape → the whole value from before the edit is
      back, the new line breaks gone.

### 1E. Save, the file on disk, and leaving

- [ ] A change typed with the cell's draft still open → the page marks the file unsaved. Save
      with the draft open → the file on disk holds what was typed.
- [ ] Save, Ctrl+S and Cmd+S each write the file once; the file on disk is the editor's CSV,
      with no formula escaping and no BOM that was not there. A row that was quoted without need
      is written without those quotes, edited or not.
- [ ] The page reloaded → the same file in the same view, with what was saved.
- [ ] With unsaved edits, another file chosen in the tree → the page asks first; staying keeps
      the edits.
- [ ] In a repository, a saved change → the tree marks the file changed, and Changes shows the
      edit as a text diff, the file at `HEAD` on the left. A row whose quotes Save dropped is
      marked too.
- [ ] The file changed on disk by another program, with no unsaved edits → the editor shows the
      new content. With unsaved edits → a banner offers Reload, and the edits are kept.
- [ ] Commit → the review lists the file; committed → the tree's mark is gone, Changes is no
      longer offered, and the edited cell is as saved.

### 1F. Merged movement, in the harness

- [ ] The fixtures **Horizontal merge**, **Vertical merge** and **Rectangle merge**, one after
      another → the preview and the editor each show one spanned anchor, and no filled covered
      value is hidden.
- [ ] From each merged anchor, the arrows move past the merge's whole edge; a move from a
      neighbour into the merge lands on its top-left anchor. Shift+Arrow and a drag never leave
      part of a merge selected.
- [ ] Enter and F2 edit the merge's anchor alone; Enter or an arrow commits and moves past the
      merged unit that way.
- [ ] Narrow panes and Dark → the focus, the selected range, the text, the gutters and the edit
      control stay legible and in line while scrolling.

### 1G. The structure toolbar and what is saved

- [ ] `manual-sheet.csv` emptied: add a row above and below, add a column before and after,
      delete a row, delete a column. Undo and redo some of them, Save, reload → the structure
      is as left.
- [ ] `sheets/ragged.csv`, columns inserted and deleted around its short rows → the values move
      to the cells meant, blank fields stay in the saved file, and a reload shows the same
      grid.
- [ ] `sheets/merged-regions.sheet`: rows and columns inserted and deleted across and around the
      merges, then Save → in the file on disk and in Changes the envelope and the data are
      whole, and each merge touched has the A1 range it should.
- [ ] For a `.csv` and a `.sheet`: a structural change, Save, reload, then Back and Forward →
      the file on disk is what the editor shows, a `.csv` with no YAML and a `.sheet` with its
      envelope.
- [ ] Tab into the toolbar and across it by keyboard → the focus is visible and each control
      has a name. In the harness with Read-only on, every structure control is disabled and the
      Raw Text switch is not. `readonly` set by script during an open edit cancels the edit. (The
      harness's own box takes the focus first, and that commits it.)
- [ ] Light and dark (the harness), and the local host's pane made narrow → the toolbar stays
      inside the editor while the grid scrolls under it both ways; the page gets no horizontal
      scrollbar and the toolbar does not scroll away.
- [ ] The local host's Preview of a `.csv` and of a `.sheet` → `<sheet-preview>` alone: no
      toolbar, nothing that changes the file, and the network shows the editor's file is not
      fetched until Edit.

### 1H. `.sheet` text formatting and alignment

- [ ] `sheets/styled.sheet` and the harness's **.sheet merged alignment** → the editor and the
      preview show the same bold, italic, strikethrough, horizontal and vertical alignment, with
      the cells' text unchanged; the preview has no toolbar.
- [ ] In the `.sheet` editor the toolbar's order is Bold, Italic, Strikethrough, horizontal
      alignment, vertical alignment, the five value-format controls, the six structure
      controls, then the Raw Text switch. Rectangles of one state and of mixed states selected → the emphasis buttons and
      the two alignment icons follow the whole selection, and nothing becomes unsaved.
- [ ] Both alignment menus opened by pointer and by keyboard: Up, Down, Home, End, Enter, Space,
      Escape, Tab and a click outside → one menu open at most, the checked entry right, focus
      back where it should be, and the grid's selection unchanged.
- [ ] Emphasis and both alignments applied to ordinary, ragged and merged selections, then a row
      and a column inserted and deleted through the styled ranges → the values are intact, a
      merged selection is formatted as one unit, and the saved A1 rules move, grow and shrink
      with the structure. A row command leaves a short row as it was; a column command pads it.
- [ ] Save, reload, Back and Forward, Changes, then a commit → each shows the same whole `.sheet`
      text, with `presentation.formats` and `alignments` in their canonical form.
- [ ] The harness's Read-only on a valid `.sheet` → all sixteen controls are there and disabled;
      the Raw Text switch stays enabled. In light and dark and in narrow panes, the pressed, mixed and focus states are legible,
      the toolbar scrolls sideways inside the editor where it must, the grid scrolls under it,
      and the page does not overflow.
- [ ] A `.csv` in the editor → the six structure controls and the Raw Text switch alone.
      Selecting, every control, undo and Save never add YAML, or any format, alignment or value
      format, to the file.

### 1I. The cell clipboard and clear

- [ ] **By hand.** In a `.csv` and a `.sheet`: rectangles selected forwards and backwards, copied
      into a spreadsheet application and pasted back at another selection → tabs, cells of
      several lines, quoted cells, leading zeroes, spaces, HTML and formula-like text all stay
      text; the paste starts at the selection's top left and does not tile.
- [ ] The same within the browser, from one cell range to another, by Ctrl/Cmd+C and
      Ctrl/Cmd+V → the same.
- [ ] Copy from a `.csv` to a `.sheet` and back, ragged and virtual edges included → filled
      cells past the edge are made with only the padding needed, blank clipboard cells clear
      values without making empty trailing structure, and a `.sheet`'s formats, alignments and
      value formats neither travel with the values nor change where they land.
- [ ] A whole merged selection copied and pasted; then a filled value pasted over a covered cell
      of a merge → the first succeeds; the second is refused whole, and the merge, emphasis,
      alignment, value format, selection, focus and scroll are as they were.
- [ ] Delete and Backspace on single, rectangular, ragged, virtual, formatted and merged
      selections → the values alone clear; trailing fields and row lengths stay; the toolbar's
      Delete row and Delete column still act on structure.
- [ ] Paste and clear each undone and redone, then Save, reload and Changes, for each kind →
      the file is one whole CSV or `.sheet`, and undo back to the start gives the bytes first
      loaded.
- [ ] In the harness with Read-only on, a copy from the grid still works; paste, Delete and
      Backspace change nothing. Inside a quick or caret edit the clipboard and the deletion
      keys are the textarea's own.

### 1J. `.sheet` value formatting

- [ ] `sheets/values.sheet` → the editor and the preview show the same fixed `en-US` values for
      Number, Currency, Percent, Date, Time and Date time; the Automatic cell and the text that
      does not fit show their exact raw text, with no guessed type and no error markup.
- [ ] Currency, Percent, Decrease decimal places, Increase decimal places and each entry of the
      Value format menu, on one cell and on a rectangle → navigation shows the formatted text
      for a value that fits the format, and the raw text for one that does not (leading zeroes,
      spaces around it, formula-like text); Enter and F2, and a copy from the grid, give the
      exact raw strings; committing an edit formats it again.
- [ ] Ranges of one kind and precision and of mixed ones selected, then the Value format menu
      worked by pointer and by keyboard (Up, Down, Home, End, Enter, Space, Escape, Tab, a click
      outside) → the current and mixed labels, the checked entry, where focus returns, one menu
      open at most, the selection and the disabled decimal bounds are right, and a selection
      alone changes nothing in the source.
- [ ] Formats applied across horizontal and rectangular merges and across missing fields in
      short rows, then rows and columns inserted and deleted through them → a merge-expanded
      selection is formatted without making the missing values, and the A1 rules move with the
      structure while the other presentation is intact. A column command pads a short row.
- [ ] Raw edits and value-format commands undone and redone, each on its own; then Save, reload,
      Back and Forward, Changes and a commit → each holds the same whole `.sheet`, with
      `presentation.valueFormats` and the raw CSV body unchanged, and undo back to the start
      gives the bytes first loaded.
- [ ] The harness's Read-only, light and dark, and narrow panes → the five value-format controls
      are there and disabled when read-only; the shown text, the menu's labels, the mixed,
      checked and focus states, the toolbar's and the grid's own scrolling and the preview are
      legible, and the page does not overflow.
- [ ] The same selecting, structure edits, undo, Save and reload on a `.csv` → the six structure
      controls and the Raw Text switch alone: no value-format control, menu or action, and the
      file stays CSV with no YAML.

## 2. Ordinary error paths

- [ ] The harness's **Malformed CSV** and **Over 256 KiB** → the editor opens as raw text: the
      whole source in a field, a notice in a live region saying what is wrong, and a toolbar of
      the Raw Text switch alone, which refuses to leave ("The sheet still cannot be read."). No
      grid edit can start. **1,001 rows** → raw text with its notice; the switch turned off gives
      a grid of the first 1,000 rows that cannot be edited and says so. Nothing ever serializes
      the first rows alone.
- [ ] The harness's **Rejected merge fallback** → the whole table unmerged, with its diagnostic;
      the selection works and no covered value is gone.
- [ ] The harness's Read-only → the selection and the content can be read; Enter, F2 and typing
      open no edit.
- [ ] `sheets/malformed.csv`, `sheets/large.csv` and `sheets/long.csv` in the local host, in
      Preview and in Edit → each says what is wrong in words; in Edit the file's whole text can
      be reached as raw text, and Save writes nothing that loses part of the file. The preview of
      `long.csv` is its first 1,000 rows, with a notice.
- [ ] `sheets/broken.sheet` → the whole source can still be reached, a diagnostic is shown, and
      the Raw Text switch is the only control: no structure or formatting control can write part
      of the table or drop the envelope.
- [ ] The editor's file blocked in the developer tools, then Edit on a `.csv` → the page says the
      format for the file could not be loaded, and the tree and the other files still work.

## 3. End-to-end sweep

- [ ] `sheets/inventory.csv` in Edit → move to the Deluxe Widget row → quick-edit `on_hand` and
      commit to the right → F2 on `notes`, a line break by Alt/Option+Enter, commit down → Save
      → Changes shows the two rows, and any row whose quotes Save dropped → Commit. The name with the comma, the accented word, the
      formula-like text, the note of two lines and the rows not touched are all as text in the
      committed file, and the focus is on the cell expected after each edit.

---

## Sign-off

- [ ] All sections pass, or every failure is a seed or a line in a stage's follow-up log before
      the walk is called done.
