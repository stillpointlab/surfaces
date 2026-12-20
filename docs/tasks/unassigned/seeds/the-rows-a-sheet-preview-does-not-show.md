---
created: 2026-12-20T02:52:00-07:00
tags: [formats, sheet, preview]
---

# The rows a sheet preview does not show

The preview of a CSV with more than 1,000 rows shows the first 1,000 and says "Showing first
1,000 of 1,001 rows." It offers no way to the rest: there is no raw view in the preview, and the
last row is reached only through Edit, as raw text. A sheet that cannot be read at all does get
its whole text in the preview.

Found by the walk of the [sheet editor's test plan](../tests/sheet-editor.test.md) on 2026-12-20,
in its section 2, with `long.csv` in the local host, in Chromium and Firefox.

What a spec would settle (the claude agent's list, not Jamie's):

- Whether the notice is enough, or the preview gets a way to the whole text, as the editor's Raw
  Text switch is.
- Whether a host that cannot edit (a read-only folder, a public page) leaves a reader with no way
  at all to the last rows. The local host has Edit; another host may not.
- The limit itself, 1,000 rows, was not questioned.
