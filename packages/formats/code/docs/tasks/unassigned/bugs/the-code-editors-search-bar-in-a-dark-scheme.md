---
created: 2026-12-21T15:10:00-07:00
tags: [formats, polish, quick-win]
---

# The code editor's search bar in a dark scheme

Finding DK-1 of [a dark scheme audit](../../../../../../../docs/tasks/stage8/phase7/reviews/a-dark-scheme-audit.md), and first in the order Jamie agreed on 2026-12-21. The one dark fix that is
plainly broken.

Ctrl+F in the code editor, and "go to line". The bar's ground is the theme's, but its fields and
buttons keep CodeMirror's light look while their text takes the theme's light colour: what is
typed measures 1.18 against its field, the buttons 1.04 to 1.19, and Firefox's placeholder 1.1.
The word being searched for cannot be read as it is typed. The same bar shows in the sheet's and
the template's raw text, where they are a `<code-editor>`.

The code format's theme gives `.cm-panels` a ground and a colour and says nothing of
`.cm-textfield` or `.cm-button`, so CodeMirror's own light rules apply. The fix is those two
from the theme's tokens. One file.

Measured in the local host alone. Context Manager has a dark theme of its own with its own token
values, and the audit did not open it: whether this shows there is to try.
