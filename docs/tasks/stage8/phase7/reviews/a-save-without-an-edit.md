---
column: done
pr: 303
created: 2026-12-19T23:00:00-07:00
tags: [formats, code, polish]
---

# A Save Without An Edit — 2026-12-19

> An investigation, from the last item of the seed
> [a save keeps the rest of the file](../../../../../packages/formats/md/docs/tasks/unassigned/seeds/a-save-keeps-the-file.md): "open,
> save without an edit, compare the bytes; then one edit, and compare what else changed." One of
> stage 8's backlog tasks, picked by Jamie on 2026-12-19. It adds tests and changes no product
> code. The findings feed two later tasks: the sheet's fix and the md fixes.

Scope: the four editors of text, `<md-editor>`, `<code-editor>`, `<sheet-editor>` (a CSV file and
a `.sheet` document) and `<xmdl-editor>`, at `main` `49ecd71`. A host saves what `getContent()`
returns, so that is what was read. The one edit is one letter typed: an `X` after a word, or over
a cell. About 260 sample files were probed to find what changes; the tests keep a case for each
finding.

Overall: **with no edit, every editor gives back the file byte for byte.** Line endings, a final
newline or none, a byte order mark, spaces at line ends: all 106 files of the tests, in jsdom and
through the built local host in Chromium and Firefox. **After one typed letter, the code and xmdl
editors change that letter's place and nothing else**, but for a file of mixed line endings.
**The md and sheet editors change more.** The worst is in md: one letter typed in a table, a list
or a paragraph can drop a picture, a link or a column's alignment that the edit did not touch
(MD-H1 to MD-H10). None of it shows until the file is read again.

The image editor is left out, and should stay out. In ordinary use it has no save without an
edit: the host's Save is off until the editor says the picture differs from the file, by the
`dirty-change` that `describeBytesEditorContract` holds it to. What its save keeps of a file it
did edit (the metadata, the colour profile, the quality) is the question of the spike
[Export As and its settings](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/export-as-with-its-settings.md).

## What was run

- **One test for each editor**, `save-keeps-the-file.test.ts` beside it, on a suite new in
  `common`'s testing entry, `describeSaveKeepsFile`: each file comes back as set with no edit, and
  after the edit the editor writes the file with that edit and nothing else.
- **A finding is an expected failure.** Its case is marked `known` with this card's id, and holds
  both texts: the file with the edit alone, and what the editor writes today. It passes while the
  editor writes that, and fails when the editor writes anything else, so a fix takes the mark off
  and a change for the worse is seen. CI stays green.
- **The same 106 files through the built local host**, by a script outside the repository: each
  opened at its address, the letter typed with real keys, Ctrl+S, and the file on disk compared
  with the test's text. Chromium and Firefox: all 106 came back as set with no edit, and all 91
  edits were saved as the tests say. In the local host the xmdl editor's raw text is a
  `<code-editor>`; in the test it is a textarea. Both write the same.

Not checked: Safari. Context Manager, whose pin is moving and whose save is its own. Any edit but
a typed letter: a paste, Enter, a block deleted, a toolbar's command, undo. An edit in the raw
text of the md and sheet editors, which is the surface the xmdl case covers.

The local host never writes a file that has no edit: Save is off until the editor says the text
differs. The one way round is a file that changed on disk while it was open, where Save writes
the text as it was opened, with a question first.

---

## md

A save writes back, as it was, every top-level block the edit did not touch
([#111](https://github.com/stillpointlab/surfaces/pull/111)). That holds: frontmatter, every
kind of block however it was spelled, line endings, the file's ends. The block that holds the
edit goes through the serializer whole, and every finding below is what the serializer does to
that one block. A block is a paragraph, a heading, a whole list, a whole table, a whole quote.

### High: the saved file says something else

Each of these loses something the edit did not touch. The letter is typed elsewhere in the block.

- **MD-H1. A picture in a table cell goes.** `| ![i](p.png) | c |` is written `|  | c |`.
- **MD-H2. A table loses its column alignment.** `|:-----|------:|:---:|` is written
  `| --- | --- | --- |`. The editor's table has no place for it.
- **MD-H3. Two neighbouring lists are written as one, and the whole file is rewritten.** A `-`
  list, a blank line, then a `*` list with the edit: the second is written with `-`, the two
  read as one loose list, the check that guards the kept text fails, and the document is written
  the old way: every block respelled, as before #111. The same for `1.` beside `1)`.
- **MD-H4. A picture's description stops at its first emphasis.** `![a *b* c](pic.png)` is
  written `![a ](pic.png)`.
- **MD-H5. A link with no text goes.** `[](empty.md)` is written as nothing.
- **MD-H6. A heading in a list item leaves the list.** `- # Title` is written as an empty item, a
  heading below it, and reads back as a list, a heading and a second list.
- **MD-H7. A list numbered from 0 starts at 1.**
- **MD-H8. A code span loses the spaces it kept.** ` ``  two  `` ` is shown with a space
  each side of its word; it is written `` ` two ` ``, which is shown with none.
- **MD-H9. A table row's cells past the header's are deleted.** They were not shown, and they
  were in the file.
- **MD-H10. A code fence keeps its language and drops the words after it.**
  ` ```js title="x" {1,2} ` is written ` ```js `.

Since built (2026-12-20,
[an md save keeps what its block holds](../specs/an-md-save-keeps-what-its-block-holds.md)):
MD-H1, H2, H4, H7, H8, H9 and H10 are closed. Two of them leave a spelling behind, MD-L16 and
MD-L17 below. MD-H5 is open: an empty link has no place in the editor's document.

### Medium: text outside the block, or text another tool reads differently

- **MD-M1. The blank lines after the block become one**, and spaces on them go.
- **MD-M2. A blank line appears between blocks that touched**: a heading with its paragraph on
  the next line, a paragraph with a list right under it.
- **MD-M3. Mixed line endings: the block and the gap after it take the file's first.**
- **MD-M4. A loose list goes tight** (in the seed). It is shown with less space.
- **MD-M5. TeX between dollar signs is escaped as text.** `$$\sum_i$$` is written `$$\\sum_i$$`.
  The same here, where a dollar sign means nothing; wrong in a tool that sets the maths.
- **MD-M6. A footnote's definition has its brackets escaped.** `[^1]: note` is written
  `\[^1\]: note`. The same here; no longer a footnote on GitHub.
- **MD-M7. An escaped tag is written bare.** `&lt;tag&gt;` and `\<b>` are written `<tag>` and
  `<b>`. The same here, where HTML is off; a tag in a tool that reads HTML.
- **MD-M8. A named space becomes the invisible character.** `&nbsp;` and `&shy;` are written as
  the no-break space and the soft hyphen themselves, which no one can see in the text.
- **MD-M9. A letter typed in the frontmatter of a CRLF file writes the frontmatter with LF.**
  The body keeps CRLF, so the file has both from then on. It is the serializer's stated rule for
  frontmatter once edited. With LF the frontmatter is kept to the byte around the letter, its
  spacing and comments too.

### Low: the block is spelled another way and reads the same

- **MD-L1.** A paragraph wrapped by hand is written on one line (in the seed), in a list item and
  a quote too.
- **MD-L2.** `*` and `+` bullets become `-` (in the seed).
- **MD-L3.** A list's indentation becomes two spaces: a wide marker, four spaces, a tab.
- **MD-L4.** A numbered list is numbered again: `1.` on every line, `1)`, `08.`, and a list
  that ran 1, 2, 10.
- **MD-L5.** A hard break of two spaces becomes a backslash.
- **MD-L6.** `_em_` and `__strong__` become `*em*` and `**strong**`.
- **MD-L7.** Escapes are added (a lone `*`, `_`, `~`, `` ` ``) and dropped (`1\.`, `\#`, `\!`).
- **MD-L8.** A named character becomes the character: `&copy;`, `&amp;`, `&mdash;`.
- **MD-L9.** A link is spelled another way (in part in the seed): `[a][x]` becomes an inline
  link, `<a b.md>` becomes `a%20b.md`, a title in `'…'` or `(…)` takes `"…"`, a bare address
  takes angle brackets, `e.com` becomes `[e.com](http://e.com)`, an email becomes a `mailto:` link.
- **MD-L10.** A heading underlined with `===` or `---` becomes a `#` heading.
- **MD-L11.** A heading closed with `##` loses the closing marks.
- **MD-L12.** A `~~~` fence becomes backticks; so does an indented code block, when it is the
  one edited.
- **MD-L13.** A table is ruled again: outer pipes added, padding dropped, `| --- |` under the
  header.
- **MD-L14.** A quote's lines are joined, and `>` gains its space.
- **MD-L15.** The spaces at a block's start and end go.
- **MD-L16.** A picture's description is written without its emphasis marks: `![a *b* c](p.png)`
  becomes `![a b c](p.png)`. What is left of MD-H4.
- **MD-L17.** A code span that keeps its spaces is written with one backtick: ` ``  two  `` `
  becomes `` `  two  ` ``. What is left of MD-H8.

## sheet

While the rows are what they were, the editor gives back the text as set. Once one cell differs
it writes every row anew, and for a `.sheet` document the envelope too.

A CSV file keeps its line ending, its final newline or none, its byte order mark, blank lines,
rows of different lengths, the quotes a cell needs, and text a spreadsheet would read as a number
or a formula.

- **SH-H1. A comment in a `.sheet` envelope goes** (High). The envelope is written from what
  the editor read of it, and a comment is not read.
- **SH-M1. Mixed line endings: every row takes the file's first** (Medium). CSV.
- **SH-M2. A `.sheet` document loses its final newline** (Medium, in the seed).
- **SH-M3. `format: csv` is added to a `.sheet` envelope without it** (Medium, in the seed).
- **SH-M4. A `.sheet` body takes the envelope's line ending** (Medium): a CRLF body under an LF
  envelope is written with LF.
- **SH-M5. A blank last line of a `.sheet` body becomes a row that reads `""`** (Medium).
- **SH-L1. Quotes a cell did not need go, in every row** (Low). CSV and `.sheet`. `"a","b",""`
  is written `a,b,`.
- **SH-L2. A `.sheet` envelope is spelled the editor's way** (Low): `sheet` before `format`, no
  quotes, block style for a rule written in braces, two spaces of indentation, `range` first, an
  empty `presentation: {}` dropped.

Since built (2026-12-20, [a sheet save keeps the file](../specs/a-sheet-save-keeps-the-file.md)):
SH-M2, M3, M4, M5 and L2 are closed, and SH-H1 for an edit to a cell. A change to the
presentation still writes the envelope anew, and a comment in it goes.

## code

- **CODE-L1. Mixed line endings: every line takes the file's first** (Low). This is the rule
  written in `common`'s `line-endings.ts`, so it is a decision more than a defect: once such a
  file is edited, it is of one kind. A letter typed and taken back leaves it so.

Everything else is kept: CR alone, a byte order mark, tabs and spaces at line ends and in mixed
indentation, the line breaks Unicode has and the editor does not split at, a line of 5,000
letters.

## xmdl

The apply view writes nothing to the template. An edit is typed in the raw text, which is
`common`'s raw surface.

- **XMDL-L1. Mixed line endings: every line takes the file's first** (Low). The same rule.

## Seen on the way, not looked into

Not about a save; each is how strict a reader is, and may be meant.

- The sheet's grid cannot read, and shows as raw text: a CSV with CR line endings, a cell with a
  space before its opening quote, a `.sheet` file that starts with a byte order mark, and a
  `.sheet` envelope with a key it does not know.
- The xmdl apply view cannot read a template with CR line endings or a byte order mark.
- A CSV of one line and no line break: a second row is written after a CRLF. Seen in the probe,
  not in a test.

---

## Task list

For Jamie to rule on and order. None is built here.

**Ruled 2026-12-21 (Jamie).** The order for md: MD-H3 and MD-H6, then P1, then P2. MD-H5: keep
the empty link and show a small marker for it. The open items are seeds in the pool, where he
looks for tasks:
[two neighbouring lists stay two](../../../../../packages/formats/md/docs/tasks/unassigned/bugs/two-neighbouring-lists-stay-two.md),
[a heading in a list item stays in the list](../../../../../packages/formats/md/docs/tasks/unassigned/bugs/a-heading-in-a-list-item-stays-in-the-list.md),
[an empty link is kept and shown](../../../../../packages/formats/md/docs/tasks/unassigned/bugs/an-empty-link-is-kept-and-shown.md),
[the gap after an edited block](../../../../../packages/formats/md/docs/tasks/unassigned/bugs/the-gap-after-an-edited-block.md), and
the rest on [a save keeps the rest of the file](../../../../../packages/formats/md/docs/tasks/unassigned/seeds/a-save-keeps-the-file.md).
The boxes below stay as they were on 2026-12-20; the seeds are where the work is tracked.

### P0 — content lost on a save

- [x] **MD-H1, H2, H4, H5, H7, H8, H9, H10:** the serializer and the editor's document each lose
      something. Eight small fixes of the same kind, each with its test here to turn over.
      Seven built: [an md save keeps what its block holds](../specs/an-md-save-keeps-what-its-block-holds.md).
      MD-H5 is left, and wants a ruling on how an empty link shows.
- [ ] **MD-H3:** two neighbouring lists written so they stay two, and the cost of the fallback:
      when the kept text cannot be trusted, the whole file is respelled.
- [ ] **MD-H6:** a heading in a list item.
- [x] **SH-H1** with **SH-M2, M3, L2:** the `.sheet` envelope kept as text while the presentation
      is what it was. Built, with SH-M4 and SH-M5:
      [a sheet save keeps the file](../specs/a-sheet-save-keeps-the-file.md). What is left of
      SH-H1 is a comment lost when the presentation changes.

### P1 — text outside the edit

- [ ] **MD-M1, M2, M3:** the gap after an edited block, and its line ending.
- [ ] **MD-M9:** the frontmatter's line ending.
- [ ] **SH-M1, L1:** rows the edit did not touch written back as text, the way md keeps its
      blocks. (SH-M4 and SH-M5 went with the task above.)

### P2 — the block's own spelling

- [ ] **MD-L1 to L15, MD-M4 to M8:** a unit smaller than the block. The seed names three (a list
      item or a table row, a paragraph's lines, a link's spelling); this card's list is what a
      smaller unit would have to keep.
- [ ] **CODE-L1, XMDL-L1:** keep as the rule, or keep each line's own ending.
