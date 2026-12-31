---
column: done
pr: 324
created: 2026-12-20T02:38:00-07:00
tags: [formats, md, polish]
---

# Spec: an md save keeps what its block holds

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19 (item 22, "the rest
of a save keeps the file in md"). A slice of the seed
[a save keeps the rest of the file](../../../../../packages/formats/md/docs/tasks/unassigned/seeds/a-save-keeps-the-file.md), and the
first md task out of the review card [a save without an edit](../reviews/a-save-without-an-edit.md):
its findings MD-H1, H2, H4, H7, H8, H9 and H10._

## High-level goal

A letter typed in a table, a list or a paragraph does not delete something else in that block.
Until now the block was written anew from the editor's document, and whatever that document had
no place for was gone from the file: a picture in a table cell, a table's alignment, the cells
past a table's last column, most of a picture's description, a fence's title, a list's start at
0, a code span's spaces.

## Related context

- Main files: `packages/formats/md/src/editor/prosemirror-markdown.ts` (the parser and the
  serializer), `prosemirror-schema.ts` (the document's nodes).
- The tests: `packages/formats/md/src/editor/save-keeps-the-file.test.ts`, where each finding was
  a case marked `known`.
- Stacked on [#303](https://github.com/stillpointlab/surfaces/pull/303), which holds that test
  and the review card.

## Technical requirement

Each is something the editor's document now holds, and the serializer writes:

- **MD-H1, a picture in a table cell.** The table's own reader of a cell's content takes every
  inline node a paragraph takes (a picture, a host plugin's node), not text and marks alone.
- **MD-H2, a table's alignment.** `align` on a cell, read from the row under the header and
  written back there. The editor shows it. A row or a column added in the editor takes its
  column's alignment (`table-align.ts`).
- **MD-H9, a row's cells past the header's.** `rest` on a row: those cells as they were
  written, found in the row's own line since markdown-it makes no token of them. For a table at
  the top level of the document.
- **MD-H4, a picture's description.** The whole of it as text, not its first token.
- **MD-H10, a fence's first line.** `meta` on a code block: the words after the language. A
  first line that holds a backtick is written with a `~~~` fence, the one kind that can hold it.
- **MD-H7, a list from 0.** The serializer took 0 for "no start".
- **MD-H8, a code span's spaces.** A span that starts and ends with a space is written with one
  more each side, since a reader takes one from each end.

No change to the preview, to the contract, or to what a save writes for a block no edit touched.

## Non-goals

- **MD-H5, a link with no text.** The editor's document holds a link as a mark on text, and an
  empty link has no text. Keeping it needs a node of its own, and a call on how something that
  shows nowhere is shown in the editor. Left for a ruling.
- **MD-H3, MD-H6**, and the card's P1 and P2: each a task of its own.
- **The spelling.** A kept alignment is written `:---`, a kept description without its
  emphasis marks, a kept code span with one backtick: findings MD-L13, and the new MD-L16 and
  MD-L17 on the card.
- **Cells past the header's in a table inside a quote or a list.** Its lines carry the
  container's marks and are not read. Still lost there, as before.

## Acceptance / completion checklist

- [x] The seven findings' cases in `save-keeps-the-file.test.ts` are kept cases or, for MD-H4
      and MD-H8, low cases under new ids. MD-H5 keeps its mark.
- [x] `prosemirror-markdown-kept.test.ts`: each fix by its own test, 24 in all. 18 fail with the
      fix taken out.
- [x] `table-align.test.ts`: a row and a column added to an aligned table.
- [x] The package's tests pass (35 files, 417 tests), with `tsc` and ESLint.
- [x] In the harness, Chromium 159 and Firefox 159: the alignment shows, a row added lines up, a
      letter typed in a cell keeps the picture and the extra cell beside it.
- [ ] Safari: not tried.

## Follow-ups

- A row added to an aligned table is aligned by a plugin that reads every table after each
  change. On a very long document with many tables that is work on each keystroke: not
  measured.
