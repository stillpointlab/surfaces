---
column: done
pr: 307
created: 2026-12-20T00:13:00-07:00
tags: [formats, sheet, polish]
---

# Spec: a sheet save keeps the file

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19. A slice of the seed
[a save keeps the rest of the file](../../../../../packages/formats/md/docs/tasks/unassigned/seeds/a-save-keeps-the-file.md), and the
first task out of the review card
[a save without an edit](../reviews/a-save-without-an-edit.md): its findings SH-H1, SH-M2, SH-M3,
SH-M4, SH-M5 and SH-L2._

## High-level goal

A cell typed over in a `.sheet` document changes that cell in the file and nothing else. Until
now the first changed cell wrote the whole document anew: a comment in the envelope went,
`format: csv` was added, the envelope's keys were put in the editor's order, and the body lost its
final newline and took the envelope's line ending.

## Related context

- Main files: `packages/formats/sheet/src/editor/source-session.ts` (what the editor gives back),
  `packages/formats/sheet/src/document/document.ts` (the envelope's split and the serializer).
- The tests: `packages/formats/sheet/src/editor/save-keeps-the-file.test.ts`, where each finding
  was a case marked `known`.

## Technical requirement

- **The envelope is written back as its own text** while it still says what the editor holds: the
  file's presentation, read against the rows being written, is the presentation in the editor.
  That is asked of the rows each time. A file may spell its presentation in more rules than the
  editor holds, and a rule that fitted the rows as they were may not fit them after a row is
  deleted.
- **A change to the presentation writes the envelope anew**, as before: bold, an alignment, a
  value format, or a row or column moved under a range. A comment in the envelope goes then.
- **The body is written in its own style**, whichever way the envelope is written: its own line
  ending where it has a row's end to read one from, and its final newline or none. A body of one
  unended row takes the envelope's line ending when a row is added.
- `splitSheetDocument(source)` is new in `@stillpointlab/sheet-format/document`: the text in two,
  the envelope through its closing line and the body. `serializeSheetDocument` takes two new
  options, `bodyLineEnding` and `terminateFinalRecord`. Neither changes what it wrote before.
- No change to plain CSV, to the preview, or to the contract.

## Non-goals

What the review card still holds for the sheet:

- **SH-H1, the rest of it:** a change to the presentation still drops a comment in the envelope.
  Keeping it means editing the envelope's YAML in place.
- **SH-L1, SH-M1:** rows the edit did not touch are still written anew, so quotes a cell did not
  need go, and a CSV file of mixed line endings takes one. That is the card's "rows written back
  as text", a task of its own.

## Acceptance / completion checklist

- [x] The six findings' cases in `save-keeps-the-file.test.ts` are kept cases, with no `known`
      mark. SH-L1 keeps its mark, and SH-H1 has one new case for a change to the presentation.
- [x] A formatting edit keeps the body's line ending and final newline.
- [x] A file whose presentation is spelled in more rules than it needs still takes an edit.
- [x] A rule that no longer fits the rows is not written back.
- [x] Three older tests said the edit wrote "one canonical document". They now say what is kept.
- [x] The README's `.sheet` section says what a save keeps.
- [x] Chromium and Firefox through the built local host: every sheet case of the test saved to
      disk and compared, 34 files and 26 edits in each.

## Checked, and not

- `packages/formats/sheet`: 560 tests pass; typecheck and lint are clean.
- Safari not tried.
- Context Manager not tried: it reads the sheet editor at its own pin, which this does not move.
