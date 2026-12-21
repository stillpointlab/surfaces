---
created: 2026-12-21T15:10:00-07:00
tags: [formats, polish]
---

# Text on the accent in a dark scheme

Finding DK-2 of [a dark scheme audit](../../stage8/phase7/reviews/a-dark-scheme-audit.md). Third in the order Jamie agreed on 2026-12-21.

`--spl-primary-blue` is `#58a6ff` in dark, a light blue made to be read as text on a dark
ground. Three places use it as a ground under white text, at 1.95 to 2.53 against a line of 4.5:

- the md editor's pressed toolbar buttons (bold, italic and the rest), and the same under the
  pointer;
- the md editor's link box, its Add button;
- the code editor's completion list, the chosen row. Its white is written into the code format's
  theme; the md editor's is `--spl-button-text`.

It needs a rule for text on the accent: either the accent darkens where it is a ground, or the
text on it is dark in the dark scheme. A dark text on this blue would be 7.49.

With it, a neighbour that is low in both schemes: the chosen match of a search is drawn on
`--spl-focus-ring` as a solid ground, 2.14 in dark and 2.84 in light. The theme file's own
fallback for it is a translucent blue; the local host's token is solid.

Measured in the local host alone. Context Manager has a dark theme of its own with its own token
values, and the audit did not open it: whether this shows there is to try.
