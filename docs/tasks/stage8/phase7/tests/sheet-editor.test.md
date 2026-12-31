---
column: done
pr: 328
created: 2026-12-20T02:52:00-07:00
tags: [formats]
---

# Sheet Editor Test Plan, walked (local)

> A walk of the [plan](../../../../../packages/formats/sheet/docs/tasks/unassigned/tests/sheet-editor.test.md), its first, on
> 2026-12-20: surfaces at `5125d12`, built, served by the local host over fresh copies of a
> scratch folder, and the harness beside it. Driven by a sub-agent's Playwright scripts in
> Chromium 159 and Firefox 159, headless and muted. Safari was not tried. The scripts stay in
> scratch.
>
> A ticked box was driven and seen. A note in italics under a step says what was not, or what
> failed, or a figure worth keeping. A step with several clauses is ticked only when every one
> passed in both browsers.
>
> **The plan was corrected after the walk**, where its words were off for what the editor is
> documented to do: the raw text view and its Raw Text switch (the toolbar's last control, 1G's
> fifth step, 1H's second, sixth and seventh, 1J's seventh, and section 2's first, fourth and
> fifth), the editor's virtual column and an empty file's single cell (1A's fifth, 1B's first),
> the quotes Save drops (1E's second and fifth, section 3), a column command padding a short
> row (1H's fourth, 1J's fourth), a value that does not fit its format (1J's second), and the
> words of section 2's last step. Those steps are ticked on what the walk saw and wrote down,
> against the corrected words. They were not driven a second time.
>
> **Three faults, each fixed in its own pull request**: a drag let go past the grid's edge
> (1B's fourth step, [#326](https://github.com/stillpointlab/surfaces/pull/326)); the copy and
> paste keys in Firefox (1I's second step and the four that lean on it,
> [#327](https://github.com/stillpointlab/surfaces/pull/327)); and, beside 1J's third step, a
> decimal button that drops the focus to the page
> ([#325](https://github.com/stillpointlab/surfaces/pull/325)). None was walked again here with
> its fix; each pull request says what was driven for it.
>
> **Four seeds**:
> [a mended sheet keeps its error notice](../../../../../packages/formats/sheet/docs/tasks/unassigned/bugs/a-mended-sheet-keeps-its-error-notice.md),
> [the grid's scroll area is a tab stop in Firefox](../../../../../packages/formats/sheet/docs/tasks/unassigned/bugs/the-sheet-grids-scroll-area-is-a-tab-stop-in-firefox.md),
> [a cell's second line is not shown](../../../../../packages/formats/sheet/docs/tasks/unassigned/seeds/a-sheet-cells-second-line-is-not-shown.md)
> and
> [the rows a preview does not show](../../../../../packages/formats/sheet/docs/tasks/unassigned/seeds/the-rows-a-sheet-preview-does-not-show.md).
>
> **Two steps were measured and not judged** (1A's third, 1F's fourth), and the legibility
> clauses of 1H's sixth and 1J's sixth. **Not driven**: the developer tools, a spreadsheet
> application and the step by hand (1I's first), Safari, the Mac's Cmd and Option keys, a screen
> reader, and a Firefox window: only a headless Firefox ran.
>
> **Seen, and left:** a row deleted through a merge of two cells removes the merge and nothing
> says so. The first change to a `.sheet` wrote its envelope anew and dropped the final newline,
> which [#307](https://github.com/stillpointlab/surfaces/pull/307) fixes. The harness's Raw box
> stays ticked after a fixture that cannot be read.

A hand and script pass over CSV and `.sheet` files: the preview, selection, editing, the clipboard
and clear commands, the structure, text-formatting and value-formatting controls, and what the
host does with the result. It covers the ordinary cases. Codec boundaries, IME events and every
merge and format partition are the package's own tests'.

Background: [`packages/formats/sheet/README.md`](../../../../../packages/formats/sheet/README.md) and
[`packages/hosts/local/README.md`](../../../../../packages/hosts/local/README.md).

## Setup (once)

- [x] `npm ci && npm run build`, then `node packages/hosts/local/bin/surfaces.js <folder>`: the
      built page with its content security policy. Open the address it prints.

      _The build was not part of the walk: the checkout had been built from `5125d12`
      beforehand. The page's content security policy was read from its response._

- [x] `<folder>` is a scratch git repository with one commit, holding in `sheets/`:
      `inventory.csv`, `edge-cases.csv`, `edge-cases.sheet` and `merged-regions.sheet` (from
      `fixtures/sheets/` in `stillpointlab/scratch`); `styled.sheet` and `values.sheet` (the
      harness fixtures ".sheet overlapping/mixed formatting" and ".sheet value formatting", each
      as the harness's source pane shows it); `ragged.csv` (the harness's "Ragged rows");
      `malformed.csv` (`"Unclosed quoted field`); `large.csv` (over 256 KiB); `long.csv` (1,001
      rows); `broken.sheet` (the harness fixture ".sheet malformed formatting").
- [x] `manual-sheet.csv` made empty at the folder's root, by the explorer's "New file…".

      _Driven once in each browser through the root's menu. The other sections' folders had
      the same empty file written straight to disk._

- [x] The harness: `npm run dev`, open the address it prints, and choose the sheet format. Its
      fixture picker, Read-only, Narrow panes and Dark are used below. Its Raw box stays ticked
      after a fixture that cannot be read: untick it before the next.
- [ ] The browser's developer tools at hand, for the focus, the console and the network.

      _Not driven: a headless script has no developer tools. Playwright read the focus, the
      console and the requests in their place._

- [ ] A spreadsheet application at hand for the clipboard step marked **by hand**. Chromium,
      Firefox and Safari, each where there is one.

      _Not driven: no spreadsheet application, and no Safari on this machine._

---

## 1. Happy paths

### 1A. A CSV's preview and its editor

- [x] `sheets/inventory.csv` chosen in the tree → the preview is an addressed sheet with column
      letters and row numbers, not comma-delimited text.
- [x] The preview keeps `Widget, Deluxe` as one cell, shows `Café Mug`, and shows `=SUM(D2:D5)`
      as text.
- [ ] Row gutters are narrow (about four small digits wide), a row is about 20 px high, and the
      cells are spreadsheet-dense at the browser's normal zoom.

      _Measured, not judged. The gutter is 36 px wide ("0000" in its 10 px font is 22.9 px), a
      row is 21 px high, the cells have a 10 px font on a 14 px line with 3 px of padding, and
      the columns are 160 px. The editor measures the same. Whether it is dense enough is for
      a person._

- [x] Edit → the same file in `<sheet-editor>`, A1 active, nothing unsaved. Preview and Edit
      again → the same file, and no second file in the folder.

      _The grid does not take the focus until it is clicked: the focus stays on the Edit
      button._

- [x] `sheets/edge-cases.csv` → the columns run to `AB` in the preview, and to `AC` in the
      editor, whose last column is the virtual one; the quoted commas, the doubled quotes, the
      line break inside a cell, the short rows and the `<script>` text are each text in their
      cells, and no script runs.

      _The cell with the line break holds both lines as text and draws them on one line: a
      [seed](../../../../../packages/formats/sheet/docs/tasks/unassigned/seeds/a-sheet-cells-second-line-is-not-shown.md)._

### 1B. Selection and movement

- [x] `manual-sheet.csv` in Edit: A1 can be selected though the file is empty. It is the only
      cell (the virtual row and column come with the first filled cell), and the arrow keys
      leave nothing unsaved.
- [x] A 3×3 table typed in, then each arrow key → the active outline moves one cell, does not
      wrap, and stops at the top and left edges.

      _The typed table is saved with CRLF line endings and no final newline._

- [x] Shift held while moving right and down → one rectangle is highlighted; back the other way
      → it shrinks, its anchor where it was.
- [ ] A click on a cell, then a drag across several, released just outside the last → the same
      rectangle stays selected, and the keys carry on from its active end.

      _Did not pass, in both browsers. Dragged from A1 to D4 and 6 px past the table's corner
      with the button still down, the selection dropped to A1 and stayed there after the
      release. It passes only when the release is over a cell. Fixed in
      [#326](https://github.com/stillpointlab/surfaces/pull/326); not walked again with the
      fix._

- [x] Tab from the sheet → focus leaves the element; it is not held in every cell.

      _In Firefox, when the grid is wider than its pane, the scroll area between the toolbar
      and the grid is a tab stop of its own: a
      [seed](../../../../../packages/formats/sheet/docs/tasks/unassigned/bugs/the-sheet-grids-scroll-area-is-a-tab-stop-in-firefox.md)._

### 1C. Quick edit

- [x] Enter on a filled cell → an input opens with the cell's exact value; changed, then Escape
      → the value and the source are as before, and focus is back on the cell.
- [x] A printable character typed while navigating → it replaces the value and starts a quick
      edit; Enter commits and selects the cell below; Shift+Enter commits and selects the one
      above.
- [x] In a quick edit, a value changed and each plain arrow pressed → the value commits once and
      the selection moves that way.
- [x] A value changed, then a click on another cell → the edit commits before the other becomes
      active. Another changed, then a click outside the editor → it commits before focus leaves.
- [x] `0012`, a value with spaces around it and `=A1+1`, in three cells → each stays the text
      typed: nothing trimmed, nothing coerced, nothing evaluated.
- [x] In navigation, Ctrl/Cmd+Z undoes the last committed cell and redo restores it; a move of
      the selection alone is no undo step.

      _Ctrl+Y and Ctrl+Shift+Z both redo. Cmd is a Mac key and was not pressed._

### 1D. Caret edit and cells of several lines

- [x] F2 on a filled cell → a caret edit opens at the end of the exact value. A double click on
      another cell selects it and opens the same.
- [x] In a caret edit, Left, Right, Up, Down, Home, End, Shift-selection, the clipboard keys and
      the textarea's own undo act on the text and never move the grid's selection.
- [x] The caret in the middle of a value, then Alt/Option+Enter → one line break, the caret
      after it, the editor still open.

      _Alt+Enter. Option+Enter is a Mac key and was not pressed._

- [x] Enter → the value commits with both lines and the selection moves down. Opened again, both
      lines are there. Saved → the preview and the file on disk keep them as one quoted field.
- [x] Another change of several lines, then Escape → the whole value from before the edit is
      back, the new line breaks gone.

### 1E. Save, the file on disk, and leaving

- [x] A change typed with the cell's draft still open → the page marks the file unsaved. Save
      with the draft open → the file on disk holds what was typed.
- [x] Save, Ctrl+S and Cmd+S each write the file once; the file on disk is the editor's CSV,
      with no formula escaping and no BOM that was not there. A row that was quoted without need
      is written without those quotes, edited or not.

      _One `PUT /api/files` each for Save, Ctrl+S and Meta+S. `"Unicode label: café"` was
      written `Unicode label: café`: the review of a save without an edit has it as SH-L1._

- [x] The page reloaded → the same file in the same view, with what was saved.
- [x] With unsaved edits, another file chosen in the tree → the page asks first; staying keeps
      the edits.

      _The page's own dialog: "Discard your unsaved edits to inventory.csv?", with Cancel and
      Discard._

- [x] In a repository, a saved change → the tree marks the file changed, and Changes shows the
      edit as a text diff, the file at `HEAD` on the left. A row whose quotes Save dropped is
      marked too.
- [x] The file changed on disk by another program, with no unsaved edits → the editor shows the
      new content. With unsaved edits → a banner offers Reload, and the edits are kept.
- [x] Commit → the review lists the file; committed → the tree's mark is gone, Changes is no
      longer offered, and the edited cell is as saved.

### 1F. Merged movement, in the harness

- [x] The fixtures **Horizontal merge**, **Vertical merge** and **Rectangle merge**, one after
      another → the preview and the editor each show one spanned anchor, and no filled covered
      value is hidden.

      _In all three fixtures the covered cells are empty, so "no filled covered value is
      hidden" holds without being tested._

- [x] From each merged anchor, the arrows move past the merge's whole edge; a move from a
      neighbour into the merge lands on its top-left anchor. Shift+Arrow and a drag never leave
      part of a merge selected.
- [x] Enter and F2 edit the merge's anchor alone; Enter or an arrow commits and moves past the
      merged unit that way.
- [ ] Narrow panes and Dark → the focus, the selected range, the text, the gutters and the edit
      control stay legible and in line while scrolling.

      _Measured, not judged. Narrow and dark, in a pane of 260 by 360 px: no page scrollbar;
      the gutter and the column header stay in place; gutter text `#8b949e` on `#161b22`
      (5.62:1), cell text `#e6edf3` on `#0d1117` (16.02:1) at 10 px. Narrow and light: gutter
      `#57606a` on `#f6f8fa` (6:1), text `#1f2933` on `#ffffff` (14.76:1). Whether it is
      legible is for a person._

### 1G. The structure toolbar and what is saved

- [x] `manual-sheet.csv` emptied: add a row above and below, add a column before and after,
      delete a row, delete a column. Undo and redo some of them, Save, reload → the structure
      is as left.
- [x] `sheets/ragged.csv`, columns inserted and deleted around its short rows → the values move
      to the cells meant, blank fields stay in the saved file, and a reload shows the same
      grid.
- [x] `sheets/merged-regions.sheet`: rows and columns inserted and deleted across and around the
      merges, then Save → in the file on disk and in Changes the envelope and the data are
      whole, and each merge touched has the A1 range it should.

      _The merges `A1:D1 A2:A3 B4:C5` came out `B1:E1 B3:B4 C5:D6`. The saved envelope gained
      `format: csv` and the file lost its final newline: the walk ran on `5125d12`, and
      [#307](https://github.com/stillpointlab/surfaces/pull/307) is the fix for both. A row
      deleted through the two-cell merge `A2:A3` removes that merge and nothing says so._

- [x] For a `.csv` and a `.sheet`: a structural change, Save, reload, then Back and Forward →
      the file on disk is what the editor shows, a `.csv` with no YAML and a `.sheet` with its
      envelope.
- [x] Tab into the toolbar and across it by keyboard → the focus is visible and each control
      has a name. In the harness with Read-only on, every structure control is disabled and the
      Raw Text switch is not. `readonly` set by script during an open edit cancels the edit. (The
      harness's own box takes the focus first, and that commits it.)

      _Seen as corrected: the harness's box ticked during an open edit committed it, and
      `readonly` set by script cancelled it. The focus has a 2 px outline._

- [x] Light and dark (the harness), and the local host's pane made narrow → the toolbar stays
      inside the editor while the grid scrolls under it both ways; the page gets no horizontal
      scrollbar and the toolbar does not scroll away.
- [x] The local host's Preview of a `.csv` and of a `.sheet` → `<sheet-preview>` alone: no
      toolbar, nothing that changes the file, and the network shows the editor's file is not
      fetched until Edit.

      _The editor's file is first asked for on Edit._

### 1H. `.sheet` text formatting and alignment

- [x] `sheets/styled.sheet` and the harness's **.sheet merged alignment** → the editor and the
      preview show the same bold, italic, strikethrough, horizontal and vertical alignment, with
      the cells' text unchanged; the preview has no toolbar.

      _The harness logs a console error on ".sheet merged alignment". It comes from the
      harness's own extra `<sheet-grid>`, which the fixture gives a header row; the editor and
      the preview are not at fault._

- [x] In the `.sheet` editor the toolbar's order is Bold, Italic, Strikethrough, horizontal
      alignment, vertical alignment, the five value-format controls, the six structure
      controls, then the Raw Text switch. Rectangles of one state and of mixed states selected → the emphasis buttons and
      the two alignment icons follow the whole selection, and nothing becomes unsaved.
- [x] Both alignment menus opened by pointer and by keyboard: Up, Down, Home, End, Enter, Space,
      Escape, Tab and a click outside → one menu open at most, the checked entry right, focus
      back where it should be, and the grid's selection unchanged.
- [x] Emphasis and both alignments applied to ordinary, ragged and merged selections, then a row
      and a column inserted and deleted through the styled ranges → the values are intact, a
      merged selection is formatted as one unit, and the saved A1 rules move, grow and shrink
      with the structure. A row command leaves a short row as it was; a column command pads it.

      _After a column inserted and deleted through `edge-cases.sheet`, its last row
      `ragged,row` was `ragged,row,`. The README says a column command pads._

- [x] Save, reload, Back and Forward, Changes, then a commit → each shows the same whole `.sheet`
      text, with `presentation.formats` and `alignments` in their canonical form.
- [x] The harness's Read-only on a valid `.sheet` → all sixteen controls are there and disabled;
      the Raw Text switch stays enabled. In light and dark and in narrow panes, the pressed, mixed and focus states are legible,
      the toolbar scrolls sideways inside the editor where it must, the grid scrolls under it,
      and the page does not overflow.

      _The controls' states were driven. How legible they are was measured, not judged:
      pressed `#1f2933` on `#ccdef4` (10.77:1) in light and `#e6edf3` on `#22344a` (10.71:1)
      in dark; the focus outline is 2 px; the narrow toolbar is 602 px in 256 px and scrolls
      inside the editor, with no page scrollbar._

- [x] A `.csv` in the editor → the six structure controls and the Raw Text switch alone.
      Selecting, every control, undo and Save never add YAML, or any format, alignment or value
      format, to the file.

### 1I. The cell clipboard and clear

- [ ] **By hand.** In a `.csv` and a `.sheet`: rectangles selected forwards and backwards, copied
      into a spreadsheet application and pasted back at another selection → tabs, cells of
      several lines, quoted cells, leading zeroes, spaces, HTML and formula-like text all stay
      text; the paste starts at the selection's top left and does not tile.

      _Not driven: by hand, and no spreadsheet application._

- [ ] The same within the browser, from one cell range to another, by Ctrl/Cmd+C and
      Ctrl/Cmd+V → the same.

      _Chromium: passes, by real key presses and the browser's clipboard. Firefox: did not
      pass. With a cell focused, Ctrl+C and Ctrl+V did nothing: the events went to `<body>`,
      not to the cell. Fixed in [#327](https://github.com/stillpointlab/surfaces/pull/327),
      where the same keys were driven again in both browsers; this step was not walked again.
      Cmd is a Mac key and was not pressed._

- [ ] Copy from a `.csv` to a `.sheet` and back, ragged and virtual edges included → filled
      cells past the edge are made with only the padding needed, blank clipboard cells clear
      values without making empty trailing structure, and a `.sheet`'s formats, alignments and
      value formats neither travel with the values nor change where they land.

      _Chromium: every clause passes by the keys. Firefox: the copy and paste keys fail as in
      the second step of this section; with a caret put inside the active cell by script
      first, the same key presses pass every clause. Fixed in
      [#327](https://github.com/stillpointlab/surfaces/pull/327); not walked again with the
      fix._

- [ ] A whole merged selection copied and pasted; then a filled value pasted over a covered cell
      of a merge → the first succeeds; the second is refused whole, and the merge, emphasis,
      alignment, value format, selection, focus and scroll are as they were.

      _Chromium: every clause passes by the keys; the refusal says "The pasted values would
      make sheet presentation invalid." Firefox: the copy and paste keys fail as in the second
      step of this section; with a caret put inside the active cell by script first, the same
      key presses pass every clause. Fixed in
      [#327](https://github.com/stillpointlab/surfaces/pull/327); not walked again with the
      fix._

- [x] Delete and Backspace on single, rectangular, ragged, virtual, formatted and merged
      selections → the values alone clear; trailing fields and row lengths stay; the toolbar's
      Delete row and Delete column still act on structure.
- [ ] Paste and clear each undone and redone, then Save, reload and Changes, for each kind →
      the file is one whole CSV or `.sheet`, and undo back to the start gives the bytes first
      loaded.

      _Chromium: every clause passes. Firefox: the clear half passes by the keys; the paste
      half only with a caret put inside the active cell by script first. Fixed in
      [#327](https://github.com/stillpointlab/surfaces/pull/327); not walked again with the
      fix._

- [ ] In the harness with Read-only on, a copy from the grid still works; paste, Delete and
      Backspace change nothing. Inside a quick or caret edit the clipboard and the deletion
      keys are the textarea's own.

      _Chromium: every clause passes. Firefox: paste, Delete and Backspace change nothing and
      the textarea's own keys work; the copy from the grid works only with a caret put inside
      the active cell by script first. Fixed in
      [#327](https://github.com/stillpointlab/surfaces/pull/327); not walked again with the
      fix._

### 1J. `.sheet` value formatting

- [x] `sheets/values.sheet` → the editor and the preview show the same fixed `en-US` values for
      Number, Currency, Percent, Date, Time and Date time; the Automatic cell and the text that
      does not fit show their exact raw text, with no guessed type and no error markup.

      _The same text in a browser set to de-DE and Asia/Tokyo._

- [x] Currency, Percent, Decrease decimal places, Increase decimal places and each entry of the
      Value format menu, on one cell and on a rectangle → navigation shows the formatted text
      for a value that fits the format, and the raw text for one that does not (leading zeroes,
      spaces around it, formula-like text); Enter and F2, and a copy from the grid, give the
      exact raw strings; committing an edit formats it again.
- [x] Ranges of one kind and precision and of mixed ones selected, then the Value format menu
      worked by pointer and by keyboard (Up, Down, Home, End, Enter, Space, Escape, Tab, a click
      outside) → the current and mixed labels, the checked entry, where focus returns, one menu
      open at most, the selection and the disabled decimal bounds are right, and a selection
      alone changes nothing in the source.

      _Beside this step, in both browsers: a decimal button that disables itself at its bound
      dropped the focus to the page, and the next Ctrl+Z undid the page's last file operation,
      deleting a file made earlier. Fixed in
      [#325](https://github.com/stillpointlab/surfaces/pull/325)._

- [x] Formats applied across horizontal and rectangular merges and across missing fields in
      short rows, then rows and columns inserted and deleted through them → a merge-expanded
      selection is formatted without making the missing values, and the A1 rules move with the
      structure while the other presentation is intact. A column command pads a short row.
- [x] Raw edits and value-format commands undone and redone, each on its own; then Save, reload,
      Back and Forward, Changes and a commit → each holds the same whole `.sheet`, with
      `presentation.valueFormats` and the raw CSV body unchanged, and undo back to the start
      gives the bytes first loaded.

      _The first change wrote the `valueFormats` rules anew, without overlaps; each cell kept
      its format._

- [x] The harness's Read-only, light and dark, and narrow panes → the five value-format controls
      are there and disabled when read-only; the shown text, the menu's labels, the mixed,
      checked and focus states, the toolbar's and the grid's own scrolling and the preview are
      legible, and the page does not overflow.

      _The controls' states were driven. How legible they are was measured, not judged: menu
      entries at 14 px, `#1f2933` on `#ffffff` (14.76:1) in light and `#e6edf3` on `#0d1117`
      (16.02:1) in dark; the menu stays inside the editor at 260 px, with no page scrollbar._

- [x] The same selecting, structure edits, undo, Save and reload on a `.csv` → the six structure
      controls and the Raw Text switch alone: no value-format control, menu or action, and the
      file stays CSV with no YAML.

## 2. Ordinary error paths

- [x] The harness's **Malformed CSV** and **Over 256 KiB** → the editor opens as raw text: the
      whole source in a field, a notice in a live region saying what is wrong, and a toolbar of
      the Raw Text switch alone, which refuses to leave ("The sheet still cannot be read."). No
      grid edit can start. **1,001 rows** → raw text with its notice; the switch turned off gives
      a grid of the first 1,000 rows that cannot be edited and says so. Nothing ever serializes
      the first rows alone.

      _The notices have the role `status`. No screen reader was run. In the raw text a typed
      letter changes the whole source._

- [x] The harness's **Rejected merge fallback** → the whole table unmerged, with its diagnostic;
      the selection works and no covered value is gone.
- [x] The harness's Read-only → the selection and the content can be read; Enter, F2 and typing
      open no edit.
- [x] `sheets/malformed.csv`, `sheets/large.csv` and `sheets/long.csv` in the local host, in
      Preview and in Edit → each says what is wrong in words; in Edit the file's whole text can
      be reached as raw text, and Save writes nothing that loses part of the file. The preview of
      `long.csv` is its first 1,000 rows, with a notice.

      _`long.csv`'s row 1,001 cannot be reached in Preview, which has no raw view: a
      [seed](../../../../../packages/formats/sheet/docs/tasks/unassigned/seeds/the-rows-a-sheet-preview-does-not-show.md).
      `malformed.csv` mended in the raw text kept its error notice until the Raw Text switch
      was turned off: a
      [seed](../../../../../packages/formats/sheet/docs/tasks/unassigned/bugs/a-mended-sheet-keeps-its-error-notice.md)._

- [x] `sheets/broken.sheet` → the whole source can still be reached, a diagnostic is shown, and
      the Raw Text switch is the only control: no structure or formatting control can write part
      of the table or drop the envelope.
- [x] The editor's file blocked in the developer tools, then Edit on a `.csv` → the page says the
      format for the file could not be loaded, and the tree and the other files still work.

      _Blocked by Playwright's routing, not by developer tools. While the message shows, the
      pane has no Preview or Edit buttons; with the block lifted, Edit works._

## 3. End-to-end sweep

- [x] `sheets/inventory.csv` in Edit → move to the Deluxe Widget row → quick-edit `on_hand` and
      commit to the right → F2 on `notes`, a line break by Alt/Option+Enter, commit down → Save
      → Changes shows the two rows, and any row whose quotes Save dropped → Commit. The name with the comma, the accented word, the
      formula-like text, the note of two lines and the rows not touched are all as text in the
      committed file, and the focus is on the cell expected after each edit.

      _Three rows were marked: the two edited, and `MUG-001`, whose quotes Save dropped._

---

## Sign-off

- [ ] All sections pass, or every failure is a seed or a line in a stage's follow-up log before
      the walk is called done.

      _Jamie's._
