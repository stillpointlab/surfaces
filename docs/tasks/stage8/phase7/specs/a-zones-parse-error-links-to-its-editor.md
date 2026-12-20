---
column: in-progress
pr: 291
created: 2026-12-19T16:10:00-07:00
tags: [apps, polish, quick-win]
---

# Spec: a zone's parse error links to its editor

_One of stage 8's small backlog tasks, picked by Jamie on 2026-12-19. The first slice of the seed
[errors at their line and column](../../../unassigned/seeds/errors-at-line-and-column.md)._

## High-level goal

On a zone's page, the notice for a zone file that could not be parsed carries a way to the file's
editor, so the way from the error to the place it is fixed is one click (Jamie, 2026-11-18).

## Related context

- Main files: `packages/apps/inventory/src/element/inventory-zone.ts` (the notice),
  `packages/apps/inventory/src/element/render.ts` (`editorRecoveryHtml`).
- The inventory element already has the link for a read-only zone ("Open in editor") and for
  the manifest's errors ("Open inventory.yaml in editor").

## Technical requirement

- The notice "`<path>` could not be parsed" ends with `editorRecoveryHtml` for the zone's path,
  labelled "Open in editor": a link when the host gives the editor's address, and otherwise the
  button that asks `link-editor`, as the other two cases do.
- No change to the contract, the ops or the styles.

## Non-goals

What the seed still holds: the position carried to the editor (line 3, column 1), a problem as
data, problems shown in the code preview and editor, and whether the local host offers to show
the app's files when the link is followed from an error.

## Acceptance / completion checklist

- [x] A zone with a parse error shows "Open in editor" under the parser's words.
- [x] With no address from the host, the button asks `link-editor` with the zone's path and
      follows the answer.
- [x] Tests in `inventory-zone.test.ts`.
