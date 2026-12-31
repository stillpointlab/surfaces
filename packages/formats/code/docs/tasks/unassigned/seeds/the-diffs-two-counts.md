---
created: 2026-12-20T15:56:25-07:00
tags: [formats, host-contract, feature]
---

# The diff's two counts: whitespace alone, and the rest

Jamie's idea of 2026-11-21, beside his question about sharing the local host's whitespace
handling: a diff says how many lines changed in whitespace alone and how many changed otherwise.
It was a line in the seed
[the diff's whitespace handling lives in one place](../../../../../../../docs/tasks/stage8/phase8/seeds/diff-whitespace-in-one-place.md).
That seed's spec was built without it on 2026-12-20, and Jamie's word on leaving it out was "fine
to defer as long as we don't lose it". This seed is where it is kept.

Why it was left out: the counts need the diff's chunks. `<code-diff>` would report them, by an
event or a method, which changes that element's contract. The task that was built changed no
element: it put the modes, the attributes and what differs between two whole texts into
`@stillpointlab/code-format/diff-options`.

What a spec would have to settle (the claude agent's list, not Jamie's):

- **Who counts.** The element, from the chunks it already has, or the no-DOM entry, from the two
  texts with a diff of its own. The first is one source of truth; the second works before the
  element is there and on a server.
- **What a line changed "in whitespace alone" is.** Whitespace within the line, as
  `ignore-whitespace` compares. Whether a line whose ending alone differs counts, given that the
  element marks no line for that.
- **Where a host shows the two numbers**, and whether they change what the whitespace control
  offers (a person looking at 400 changed lines, 396 of them whitespace, wants "Ignored").
- **Both hosts.** The local host's Changes view and Context Manager's diff page and claim review.
