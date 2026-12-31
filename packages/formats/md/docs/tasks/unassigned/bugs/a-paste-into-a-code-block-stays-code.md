---
title: 'A paste into a code block stays code'
tags: [formats, code, polish]
created: 2026-12-30T18:44:43-07:00
---

From Context Manager's old bug list (`docs/ideas/bugs.md` there, last added to in 2025), folded into
cards on 2026-12-30 on Jamie's word. Its line read: "can't paste into code blocks: appears to try
convert to markdown". Context Manager's stage 10 calls a card like this a bug; this pool has no such
kind, so it is a seed here. The editor moved to this repository after the line was written, and the
fault moved with it.

## What the code does

Read on 2026-12-30 at `f9beb5d`. Not reproduced in a browser.

- The md editor's `handlePaste` (`packages/formats/md/src/editor/prosemirror-editor.ts`) takes the
  clipboard's plain text, and when `isMarkdown` says it looks like Markdown it parses the text and
  replaces the selection with the parsed document.
- It does not look at where the selection is. Inside a code block the same thing happens.
- `isMarkdown` is true when the text has one strong sign (a line that opens with `#` and a space, a
  fenced block, or a table row) or two of the weaker ones (a line that opens with `-`, `*` or `+`
  and a space, with a number and a full stop, or with `>`; a pair of underscores or of asterisks
  with text between; a link). Pasted code often qualifies: a shell or Python comment is a strong
  sign, and YAML with a list and a name in snake case has two weak ones.
- So code pasted into a code block is parsed as Markdown. A `# comment` becomes a heading, and the
  result is put in place of the selection as blocks, not as the code block's text.
- No test covers a paste.

## The change

A paste whose selection is inside a code block is not parsed: `handlePaste` answers false there and
the editor's own paste puts the text in as it is. A test pastes code with a `#` line into a code
block and reads the block back unchanged.

## The other side

Context Manager shows the fix when its surfaces pin moves past it. Its stage 10 plan bins format and
app fixes into one phase with one pin move.
