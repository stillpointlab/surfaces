---
column: done
title: 'Related tasks'
tags: [code, apps]
created: 2026-08-11T22:06:12-07:00
---

- if e.g. a spec is a result from a spike, then the YAML frontmatter should have some property to
  represent the relation
  - NOTE: in some cases we have
    `**Implementation task:** [public_page_viewer_bootstrap](../tasks/public_page_viewer_bootstrap.md)`
    in the markdown
- **Jamie, 2026-12-30 (stage 1 triage), on a mockup:** "related list is fine, let's make it
  collapsable and collapsed by default". The mockup: an open card has a "Related" section under its
  tags, with one link for each card, its kind letter beside it. The links come from a `related:` list
  of card paths in the frontmatter.
- Moved from Context Manager's backlog pool, 2026-11-10.

## Built (2026-12-31, phase 4)

- **The list** is `related:` in a card's frontmatter: card paths from the manifest's folder, as in
  `order.yaml`. It is written by hand (or by an agent); the board does not edit it.
- **On an open card** it is "Related (2)" under the tags, closed until it is opened. Each link goes to
  the card's own page with the card open, on whichever stage or in the backlog it is.
- **A card that moves** is still found, by its kind folder and file name. An entry that names no card,
  or could name two, is shown crossed out.
- **One way:** the card that lists another shows the link; the other card shows nothing.
- **Context Manager** needs its pin moved to show the list, and one change of its own (in the
  [follow-ups](../../phase5/followups/stage1-followups.md)).
