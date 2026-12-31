---
created: 2026-12-21T14:40:00-07:00
tags: [formats, code, polish]
---

# The gap after an edited block

Findings MD-M1, MD-M2, MD-M3 and MD-M9 of the review [a save without an edit](../../../../../../../docs/tasks/stage8/phase7/reviews/a-save-without-an-edit.md), the card's "P1": text outside the edit
changes. Second in the order Jamie agreed on 2026-12-21, after
[two neighbouring lists](two-neighbouring-lists-stay-two.md) and
[a heading in a list item](a-heading-in-a-list-item-stays-in-the-list.md).

A save writes back every block the edit did not touch. The block that holds the edit goes through
the serializer, and so does the gap after it:

- **MD-M1.** The blank lines after the block become one, and spaces on them go.
- **MD-M2.** A blank line appears between blocks that touched: a heading with its paragraph on
  the next line, a paragraph with a list right under it.
- **MD-M3.** In a file of mixed line endings, the block and the gap after it take the file's
  first.
- **MD-M9.** A letter typed in the frontmatter of a CRLF file writes the frontmatter with LF, so
  the file has both from then on. It is the serializer's stated rule for frontmatter once edited.

None loses content. Each shows as a changed line in git that the person did not make.

## Its tests

The cases marked `known` with those four ids in `packages/formats/md/src/editor/save-keeps-the-file.test.ts`.
