---
column: done
created: 2026-12-30T22:25:00-07:00
tags: [board, backlog, polish, code]
---

# A card's preview in Markdown

For [the bug](../bugs/a-cards-preview-is-not-rendered-markdown.md). The choices are the agent's, for
Jamie to correct.

## Goal

An open card shows its text as Markdown, by the Markdown format's own renderer, in a stylesheet made for
the small space. Both hand-written formatters stop being what a person sees.

## Choices

- **One element for both sizes.** `<md-preview>` gets two display options. `compact` is the small-space
  stylesheet: headings at the size of the text, tight blocks, short pictures, no copy buttons. `clamp`
  cuts it after a number of lines (three, or `--md-preview-clamp-lines`).
- **The short preview's source** is `preview` on the projected card: the start of the body as Markdown.
  It is cut only between blocks, so no mark is left open, once it holds about 300 characters. A first
  `#` heading (the card's title again), HTML comments and an opening quote (a template's guidance) are
  left out. A card that is only a quote shows it.
- **The pinned, resized preview** shows the whole body, less the first `#` heading and the comments. Code,
  quotes, tables and numbered lists now show.
- **Sanitizing stays the host's.** The previews are drawn only once a host has put its own renderer in
  (`hasPreviewRenderer()`, new in the md format). Until then a card shows the plain excerpt it shows
  today, so a host that has not caught up is never handed unsanitized markup.
- **Links:** an `http(s)` link opens in a new tab and leaves the card as it is. Any other is plain text: a
  link beside the card's file means nothing to the page the board is on. The editor still has them.
- **Pictures:** an `http(s)` one shows. Any other shows its alternative text, for the same reason.

## Not here

- Following a card's relative links from its preview, which needs the host to say where they lead.
- Context Manager's half: installing its renderer before the board draws, at the pin move.
