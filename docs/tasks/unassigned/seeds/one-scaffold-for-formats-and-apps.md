---
created: 2026-11-01T15:32:34-07:00
tags: [scaffold, common, host-contract, major-feature]
---

# One scaffold for formats and apps

Formats and apps are the same kind of citizen to the host: stateless clients of `get` / `list` /
`put`, where `put` is a proposal. So one scaffold should produce either. The best case, in Jamie's
words on 2026-11-01: "a single scaffold for apps that gives all of the features needed for the
editor/previews". Grows from the `common` package (log, element contracts, tokens) that the
migration's convention spec creates in Context Manager's stage 5 phase 11.

The format template is not a workspace today, so a template change is proven by scaffolding a trial
format with `npm run new-format`, testing it, then removing it and restoring the lockfile by hand.
The one scaffold should make its template testable in place (stage 1 follow-ups, phase 5).

The template also has no `./format` entry (stage 4 follow-ups, format-descriptors), so a format
made with `npm run new-format` has no descriptor and no host can register it. It needs
`src/format.ts`, the export and its stub, splitting with `./dist/chunks/*` in `sideEffects`, the
two tests and the fixtures switched to `format:`.

Stage 6 took this seed to its board and built the part its three new formats needed
([spec](../../stage6/phase2/specs/scaffold-registrable-formats.md), #183): the templates are
workspaces, so `npm run check` tests a template where it lies, and a format made with
`npm run new-format` has its `./format` entry and registers with no edit by hand. The two
paragraphs above are answered by it.

What the seed still holds is its first paragraph: one scaffold that makes an app as well as a
format. Back in the pool on 2026-12-19, the stage closed.
