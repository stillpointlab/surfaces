---
created: 2026-12-21T13:10:00-07:00
tags: [local-host, polish]
---

# A theme switch in the local host

An idea from stage 8's backlog batch (Claude, 2026-12-19), listed there as waiting on Jamie's
go-ahead and never started. It was only a line in
[stage 8's follow-ups](../../../devlogs/stage8/followups.md#phase-7), so it is here to be ranked.

## What is there

The local host follows the system's colour scheme and has no control of its own. To see the other
scheme a person changes the system setting or uses the browser's developer tools, which is what
[stage 8's validation card](../../stage8/phase5/tests/stage-8-validation.test.md) tells its reader
to do.

## The idea

Three choices: follow the system, light, dark. The choice is kept in the browser. Nothing but the
local host's stylesheet reads the system's scheme (looked for on 2026-12-21): the formats and apps
take their colours from the shared tokens, and the dev harness already sets them from a "Dark"
box. So the host sets the tokens under a class as well as under the media query.
Context Manager already does it this way: its dark values sit under `html[data-theme='dark']`.

## Jamie's word (2026-12-21)

"seed is fine, it is something I will want but it may go into a Settings for the surfaces app".
So it is wanted, it is not for now, and its place may be a settings page of the host, not a
control on the page itself.

## Before starting

- It edits the local host's `page.scss` and `theme.css`. Stage 8's phase 5 reworked both for the
  tasks app, so read them as they are now.
- It has not been tried. [The dark scheme pass](dark-scheme-pass.md) over the remaining formats
  and the inventory is still open, and a switch makes its gaps easier to reach.
