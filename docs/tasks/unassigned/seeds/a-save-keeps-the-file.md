---
created: 2026-11-14T19:40:00-07:00
tags: [formats, code, polish]
---

# A save keeps the rest of the file

An editor's save should change the file by the edit and nothing else. In Context Manager a save
made a draft, and a difference showed in a check-in at most. The local host writes the file on
disk, and git shows every changed line.

The md editor was the worst case (stage 4 follow-ups, git-in-the-host): one edit reflowed the
whole file. [#111](https://github.com/stillpointlab/surfaces/pull/111) fixed that on 2026-11-14:
a save rewrites the top-level blocks that changed and writes every other block back as the text
it was set with.

What is left:

- **The sheet editor** adds `format: csv` to a `.sheet` document and drops its final newline
  (stage 4 follow-ups, host-page). Built on 2026-12-20: see
  [a sheet save keeps the file](../../stage8/phase7/specs/a-sheet-save-keeps-the-file.md).
- **Inside a list or a table.** The md editor's unit is the top-level block, so an edit to one
  list item rewrites the whole list: `*` bullets become `-`, a loose list goes tight. Keeping
  each item, or each table row, is the next step down.
- **A changed paragraph is written on one line.** A paragraph wrapped by hand loses its wrapping
  when it is edited. Keeping the lines an edit did not touch, or wrapping to the width the
  paragraph had, would close it.
- **How a link was spelled.** An edit to a block writes a bare URL in angle brackets, and an
  email autolink (`<me@example.com>`) as `[me@example.com](mailto:me@example.com)`. Both read
  back the same (stage 5 follow-ups, the release review's fixes).
- **One test for every editor:** open, save without an edit, compare the bytes; then one edit,
  and compare what else changed. Built on 2026-12-19, see below.

## The test, and what it found (2026-12-19)

Each editor of text has a `save-keeps-the-file.test.ts` on `common`'s `describeSaveKeepsFile`
([#303](https://github.com/stillpointlab/surfaces/pull/303)). With no edit every
editor gives back the file byte for byte. After one typed letter the md and sheet editors change
more than the four items above say, and some of it is content lost: a picture in a table cell,
a table's alignment, a comment in a `.sheet` envelope. The review card
[a save without an edit](../../stage8/phase7/reviews/a-save-without-an-edit.md) lists every
finding by id, and each has a case in its editor's test marked `known` with that id, which a
fix turns over. What is left of this seed is that card's task list.

Seven of md's findings of lost content were built on 2026-12-20: see
[an md save keeps what its block holds](../../stage8/phase7/specs/an-md-save-keeps-what-its-block-holds.md).
