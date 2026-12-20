---
column: in-progress
pr: 290
title: 'Good editor: expansion'
tags: [feature, formats, quick-win]
created: 2026-08-11T22:06:12-07:00
---

- # foo -> h1, ## foo -> h2
- as we do with * for bullet lists
- Moved from Context Manager's backlog pool, 2026-11-10.

## Built, 2026-12-19

Jamie, 2026-12-19, picking this from the pool as one of stage 8's small backlog tasks, and adding
to it: "the other expansion that would really be nice is \` turning on inline code mode and
\`\`\` turning on code block mode (although \`\`\` might want to wait for a language that
follows)".

- `# ` to `###### ` at the start of a line makes a heading of that level.
- `` `text` `` becomes a code span when its closing backtick is typed. The mark is put on at the
  close and not at the opening backtick, so a backtick alone can still be typed; the keys pressed
  are the same either way.
- ` ``` ` or ` ```ts `, alone in a paragraph, then Enter, opens a code block in that language. It
  waits for Enter so that the language can be typed.
- Backspace straight after a rule has run puts the typed text back. The list rules had no way
  back before this.

The package's README has the table ("Markdown typed in the rich view").

Not built: `> ` for a quote and `---` for a rule, which nobody asked for.
