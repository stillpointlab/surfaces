---
created: 2026-12-21T15:20:00-07:00
tags: [formats, code, diff, feature]
---

# Ignore passes over blank lines too

Found by Jamie on 2026-12-21, walking stage 8's hand-check card in Safari. He set the diff's
whitespace choice to Ignore and expected an added empty line to stop counting as a change: it
"doesn't work for new empty lines (maybe it was that way already)?".

It was that way already, and it is as written. This card keeps the expectation.

## What Ignore does today

- It passes over spaces and tabs **within a line**: at its start, at its end, and between words.
  A line that differs in those alone is not marked.
- It does not pass over line breaks. An added or removed empty line is still a change, and so is
  a line that was split in two.
- The note above the view follows the same rule: "differ in whitespace alone" is said only when
  the two sides are the same once the spaces and tabs within lines are taken out.

This is what `git diff -w` does. Tried on the same files on 2026-12-21: with `-w`, a line with
spaces added at its end drops out of the diff and an added empty line stays. Git's own switch for
the second is a separate one, `--ignore-blank-lines`.

It has been so since the choice was first built on 2026-06-29. The reason is in
`packages/formats/code/src/diff/whitespace.ts`: the view lines the two sides up by their lines,
so the comparison keeps every line break and takes out only what is inside a line.

## Tried on 2026-12-21

In the built local host, in Chromium, with the choice set to Ignore:

| The file's change                                     | Marked?              |
| ----------------------------------------------------- | -------------------- |
| Spaces added at a line's end                          | No                   |
| Spaces added at a line's start                        | No                   |
| A space added inside a word                           | No                   |
| An empty line added between two lines                 | Yes                  |
| Two empty lines added at the file's end               | Yes                  |
| Spaces at one line's end and a real change on another | Only the real change |

Firefox agreed on the first case, and Jamie saw the same in Safari on the local host and in
Firefox. Not tried here: Safari, and Context Manager's Diff page.

## Questions for a spec

- Is it Ignore that changes, or a fourth choice? Git keeps the two apart, and a blank line can
  carry meaning (Markdown's paragraphs, a hard break's two spaces).
- What the view shows where an empty line was passed over: the two sides no longer have the same
  number of lines, so something has to stand in the gap without being marked as a change.
- Whether the note's "whitespace alone" then covers empty lines too.
- Whether a line holding only spaces counts as empty.
