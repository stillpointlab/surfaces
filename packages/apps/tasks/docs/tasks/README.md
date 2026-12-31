# Tasks: `@stillpointlab/tasks-app`

The tasks app's own task board, in the same shape as the repository-wide
[`docs/tasks/`](../../../../../docs/tasks/README.md): `tasks.yaml`,
`stage<N>/phase<M>/{seeds,spikes,briefs,specs,reviews,tests,bugs,tweaks}/`, and `unassigned/` ranked
by `order.yaml`.

A card belongs here when it is about the tasks app itself: its board, its backlog, its cards or its
manifest. A card about both apps, a host, a shared component or a format stays on the
repository-wide board. The tasks app's finished cards from before 2026-12-30 are there too, under
the stages that built them.

A stage's changelog, follow-ups and reflections are cards here too, one of each in the stage's last
phase: `changelogs/stage<N>-changelog.md`, `followups/stage<N>-followups.md` and
`reflections/stage<N>-reflections.md`. They keep the rules and the templates of the repository's
[devlogs](../../../../../docs/devlogs/README.md).
