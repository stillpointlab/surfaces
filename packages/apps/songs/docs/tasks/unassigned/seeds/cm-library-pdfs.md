---
created: 2026-12-30T15:14:00-07:00
tags: [repertoire, cm-integration, data-model]
---

# Seed: Shared PDF lead-sheet libraries across Context Manager projects

## Idea

In Stage 1, multi-page Real Book and standard lead-sheet PDFs live alongside the songs app inside
the mounted app folder (`pdfs/*.pdf`), referenced per song by `{ file, page }`.

In a future stage, allow a song's PDF reference to point at a shared PDF good stored in a Context
Manager **Library** (or sibling project good) so large Real Book PDFs do not need to be duplicated
or stored directly inside every git repository that mounts `@stillpointlab/songs-app`.

## Notes

- Keep Stage 1's `pdf: { file, page }` schema extensible (e.g., future `library:` / `good:` locator
  fields alongside local relative `file:` paths).
- Pairs naturally with `@stillpointlab/pdf-format`'s `<pdf-preview>` page navigation.
