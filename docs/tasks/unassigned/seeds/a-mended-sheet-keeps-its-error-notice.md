---
created: 2026-12-20T02:52:00-07:00
tags: [formats, sheet, polish]
---

# A mended sheet keeps its error notice

A sheet that cannot be read opens in the editor as raw text, with a notice: "This sheet could not
be read; showing the raw text. / Unclosed quoted field at row 1, column 1." When the text is
mended there, the notice stays and still names the fault that is gone. It goes only when the Raw
Text switch is turned off and the grid shows.

Found by the walk of the [sheet editor's test plan](../tests/sheet-editor.test.md) on 2026-12-20,
beside its section 2, in Chromium and Firefox, in the local host at `5125d12`: `malformed.csv`'s
text replaced by `a,b` and `"c",d`.

What a spec would settle (the claude agent's list, not Jamie's):

- Whether the notice follows the text as it is typed, or says once that the sheet could not be
  read when it was opened, in words that stay true.
- Whether the switch should say the grid is there to go back to, once the text reads again.
- The same for a `.sheet` whose envelope is mended, which was not tried.
