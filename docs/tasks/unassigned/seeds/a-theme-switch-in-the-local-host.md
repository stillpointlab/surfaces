---
created: 2026-12-21T13:10:00-07:00
tags: [local-host, polish]
---

# A theme switch in the local host

An idea from stage 8's backlog batch (Claude, 2026-12-19), listed there as waiting on Jamie's
go-ahead and never started. It was only a line in
[stage 8's follow-ups](../../../devlogs/stage8/followups.md#phase-7), so it is here to be ranked
or struck.

## What is there

The local host follows the system's colour scheme and has no control of its own. To see the other
scheme a person changes the system setting or uses the browser's developer tools, which is what
[stage 8's validation card](../../stage8/phase5/tests/stage-8-validation.test.md) tells its reader
to do.

## The idea

A control in the local host's page with three choices: follow the system, light, dark. The choice
is kept in the browser.

## Before starting

- Jamie has not said he wants it.
- It edits the local host's `page.scss` and `theme.css`. Stage 8's phase 5 reworked both for the
  tasks app, so read them as they are now.
- Whether the formats and apps follow a scheme the page sets, or only the system's, was not
  looked at. [The dark scheme pass](dark-scheme-pass.md) over the remaining formats and the
  inventory is still open, and a switch makes its gaps easier to reach.
