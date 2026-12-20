---
created: 2026-11-14T19:40:00-07:00
tags: [formats, apps, polish]
---

# A dark scheme pass

The local host follows the system's colour scheme, and Context Manager has no dark scheme, so
the local host is the first place the formats and apps are seen dark. Stage 4 found the code
editor's highlighting dark on dark (the code format's theme; stage 4 follow-ups, host-page).
Stage 5's specs check each app's shell by hand in a dark scheme as it is built.

A pass would open every format's preview and editor, and both apps, in a dark scheme and fix
what does not read: the code theme first, then whatever the shared tokens do not reach.

Built 2026-12-19, as part of Stage 8:

- Code syntax highlight colours across preview, editor, and diff
  ([its spec](../../stage8/phase7/specs/code-colours-in-a-dark-scheme.md), PR #294).
- Tasks app full light/dark theme pass across Sheet Matrix, unified Filter drawer, `/backlog`, and
  modals ([its spec](../../stage8/phase5/specs/light-dark-theme-and-local-validation.md), PR #297,
  verified in Context Manager in Phase 6).

The pass over the remaining formats and Inventory is still this seed.

Audited 2026-12-19, as another of them: [a dark scheme audit](../../stage8/phase7/reviews/a-dark-scheme-audit.md)
opened every format's views, the host's page and the inventory app in a dark scheme, in Chromium
and Firefox, and measured them. It fixes nothing and lists six fixes (DK-1 to DK-6), the code
editor's search bar first. This seed stays in the pool until they are built or dropped.
