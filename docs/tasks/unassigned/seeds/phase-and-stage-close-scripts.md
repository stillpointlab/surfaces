---
created: 2026-12-21T18:51:00-07:00
tags: [dev-tooling, quick-win]
---

# `phase:close` and `stage:close` milestone scripts

During Stage 8 (2026-12-21), none of the eight `stage8-phase<M>-complete` tags existed at stage
close and had to be backfilled by hand, because `surfaces` has no `phase:close` or `stage:close`
scripts yet. Context Manager already solves this with `npm run phase:close` and `npm run stage:close`
(`scripts/milestones.ts`, `scripts/milestoneBoard.ts`, `scripts/milestoneTags.ts` in
`stillpointlab/context-manager`).

## What it is

Add `npm run phase:close` and `npm run stage:close` in `package.json`, backed by a `tooling/` script
(run directly with Node 24's built-in TypeScript support, like `tooling/check-tasks.ts`, with unit
tests beside it):

- Verify the repo is on a clean, up-to-date `main` matching `origin/main` (after fetching tags).
- Infer the current stage and next phase from existing `stage*` tags (overridable via `--stage N`
  and `--phase M`), and support `--dry-run`, `--yes`, and `--no-dispatch`.
- Report board state before tagging:
  - Cards under `docs/tasks/stage<N>` (or `stage<N>/phase<M>`) not yet in `doneColumn` from
    `docs/tasks/tasks.yaml`.
  - Where `docs/tasks/tasks.yaml`'s `current:` pointer sits relative to the closing phase/stage.
  - Follow-up count in `docs/devlogs/stage<N>/followups.md`, plus presence of `changelog.md` and
    `reflections.md` (and a warning if `changelog.md` still contains `TBD`) on `stage:close`.
- Create and push the annotated `stage<N>-phase<M>-complete` or `stage<N>-complete` tag.

## To settle

- **Follow-up counting:** Context Manager's `openFollowups` counts top-level bullets without
  `~~strikethrough~~`, whereas `surfaces` often appends `**Resolved**` / `**Fixed**` / `**Seeded**`
  / `**Ruled**` sub-bullets during a stage and strikes entries at the next stage's setup. Decide
  whether to align on strikethroughs or teach the counter to distinguish resolved sub-bullets.
- **Stage-close reminders:** Whether `stage:close` should also remind about (or check) the manual
  full-repo browser CI run (`gh workflow run CI --ref main`, from
  [docs/devlogs/README.md](../../../devlogs/README.md#milestones)).
- **Changelog prompt:** Whether `phase:close` prints a standing changelog prompt (like Context
  Manager's `docs/process/prompts/changelog-append.md`) or leaves changelog drafting to `--no-dispatch`
  by default.

## Not in it

The in-app Tasks UI close dialog and host-contract git tagging, which live in
[phase-close-ritual.md](../../../../packages/apps/tasks/docs/tasks/stage1/phase4/seeds/phase-close-ritual.md).
