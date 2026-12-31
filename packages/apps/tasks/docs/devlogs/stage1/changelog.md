# Tasks app, Stage 1: Bugs, Small Seeds and Tweaks Changelog

- **Dates:** 2026-12-30 – (open)
- **Stage Tag:** TBD _(filled with `tasks-stage1-complete` at stage close)_

> Agent-drafted from evidence (merged PRs, git history, task cards). Appended per phase at phase
> close. Regenerable at any time; see [devlogs](../../../../../../docs/devlogs/README.md). Reflections
> do NOT belong here — they go in `reflections.md`.

> The tags carry the app's name, `tasks-stage<N>-phase<M>-complete`, because the repository's own
> stage 1 already has `stage1-phase1-complete`.

---

## Phase 1: The app's own board, and the backlog triaged (`tasks-stage1-phase1-complete`)

Range: 2026-12-30 (`stage9-complete`..`dfce46b`, this app's merges only). Two merges
([#374](https://github.com/stillpointlab/surfaces/pull/374): 40 files, +467/−50;
[#376](https://github.com/stillpointlab/surfaces/pull/376): 23 files, +238/−182). No code changed.

### Shipped

- The tasks app's board at `packages/apps/tasks/docs/tasks/`, with 15 seeds and one test plan moved
  from the repository-wide backlog
  ([#374](https://github.com/stillpointlab/surfaces/pull/374)).
- `bug` and `tweak` as kinds on this board and the repository-wide one
  ([#374](https://github.com/stillpointlab/surfaces/pull/374)).
- The backlog triaged ([the triage card](../../tasks/stage1/phase1/reviews/backlog-triage.md)): three
  seeds became bugs, one new bug and the
  [new task window](../../tasks/stage1/phase2/seeds/a-new-task-window.md) seed were added, and four cards
  were removed ([#376](https://github.com/stillpointlab/surfaces/pull/376)).

### Decisions

Jamie's, 2026-12-30, quoted on the brief and the triage card:

- The board starts at the app's own stage 1, not the repository's stage 10.
- The stage takes small work: bugs, then small seeds, then tweaks. Large seeds stay out unless the
  stage comes out at one or two phases. The phases are looked at again at each phase's close.
- Phase 2 opens with the new task window.
- Context Manager takes the new version at a milestone, not at each phase.
- The backlog view, the changelog and followups views, and the task board refresh test plan are
  dropped. The related list starts collapsed, and the phase close ritual is a reminder only.

### Testing & review

- Lint, which checks all three boards, and CI's `check` passed on both pull requests. CI's `browser`
  job was skipped on both.
- For #374 the full test suite was run locally: 5,983 passed, and two of the local host's file
  watching tests timed out, then passed twice run alone (in the follow-ups).
- The bugs' causes were read in the code. Only the card preview bug was seen in the running app.

### Deferred

- See [followups.md](followups.md): the two slow tests, and the pin note carried from stage 9.
