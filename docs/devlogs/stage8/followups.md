# Stage 8 Follow-ups

Write-ahead log of knowingly deferred work — short bullets appended at the moment of deferral, by
humans and agents alike. No triage, estimates, or owners at capture time. Reviewed at the next
stage's setup. See [devlogs](../README.md#follow-up-wal).

Opened 2026-12-18 during Stage 8, Phase 2.

## Phase 2

- 2026-12-18 (stage-only routing and pool view): `<spl-tasks-app>` currently renders a minimal
  `.tasks-backlog-placeholder` for `{ type: 'pool' }` (without check-in wiring, reorder controls, or
  a `Backlog` tab link in `<spl-tasks-nav>`), and `/stage/:stage?phase=<N>` passes
  `extras.phaseFilter` through without yet filtering stage phase rows in `<spl-task-board>`. Both
  are intentionally deferred to Phase 4 (`separate-backlog-page` and `unified-sheet-matrix-and-nav`).
  - **Carried** to Phase 4 (2026-12-19, Jamie).
  - **Resolved** 2026-12-19 (Phase 4): `<spl-tasks-nav>` now renders the `Backlog` tab with live
    pool count and `+ Phase` beside `+ Stage`, `<spl-tasks-app>` seeds `extras.phaseFilter` into
    the unified `Filter ▾` drawer and `<spl-task-board>`, and `/backlog` renders
    `<spl-tasks-backlog>` with priority reordering, `<spl-tasks-filter>`, `"Move to stage…"`, and
    `"Tasks check-in: Backlog"` check-in wiring.
- 2026-12-18 (noticed in passing during local test run on macOS / Node v24.21.0):
  `packages/hosts/local/src/server/journal/host.test.ts` (`a renamed link is still a link after the
rename and its undo`) fails locally on macOS (pre-existing, unrelated to Stage 8; CI runs on
  Ubuntu).
  - **Fixed** 2026-12-19 (Phase 3 closeout): `packages/hosts/local/src/server/port.ts` moved entries
    via `link(2)` + `unlink(2)`, and macOS/BSD `link(2)` follows symlinks by default (turning a
    renamed symlink into a hard link to its target). Added `moveSymlink` (`readlink` + atomic
    `symlink` + `unlink`) for contentless moves of symbolic links, with a direct unit test in
    `port.test.ts`; `journal/host.test.ts` now passes all 30 tests on macOS and Linux.

## Phase 3

- 2026-12-19 (boolean tag filter): `<spl-tasks-filter>` is exported from
  `@stillpointlab/tasks-app/element` and `tagFilter.ts` from `@stillpointlab/tasks-app`, ready to be
  wired into `<spl-task-board>` and `<spl-tasks-backlog>` in Phase 4. Filter expression persistence
  (URL / `localStorage`) remains intentionally out of scope per spec, and light/dark visual tuning
  across hosts rides Phase 5 (`light-dark-theme-and-local-validation`).
  - **Carried** to Phases 4–5 (2026-12-19, Jamie).
  - **Partially resolved** 2026-12-19 (Phase 4): `<spl-tasks-filter>` is now wired into both the
    Stage view (`<spl-task-board>`) and `/backlog` (`<spl-tasks-backlog>`). Light/dark cross-host
    visual tuning remains carried to Phase 5 (`light-dark-theme-and-local-validation`).
  - **Resolved (local host & harness)** 2026-12-19 (Phase 5, PR #297): tuned light/dark contrast,
    popovers, `<select> option` colors, focus rings, and responsive behavior across Stage view,
    `<spl-tasks-filter>`, `/backlog`, and modals.
  - **Resolved (Context Manager)** 2026-12-19 (Phase 6,
    [context-manager#1412](https://github.com/stillpointlab/context-manager/pull/1412)): verified
    Stage 8 Tasks Sheet Matrix, unified `Filter ▾` drawer, `/backlog`, and quick-win dark syntax
    colours in both light and dark themes inside Context Manager.

## Phase 4

- 2026-12-19 (Phase 4 feel check, PR #287): double-clicking a card in the local host opens a
  read-only Markdown preview with no Edit switch (because the app folder is locked by default) and
  no `"← Back to Tasks"` return action in `FilePane`.
  - **Seeded** 2026-12-19 (PR #288): tracked in
    [local-host-card-edit-and-back-nav.md](../../tasks/stage9/phase7/seeds/local-host-card-edit-and-back-nav.md)
    and ranked in `docs/tasks/unassigned/order.yaml`.
- 2026-12-19 (Phase 4 closeout): `local-host` release-walk scripts that previously interacted with
  browser `window.confirm` boxes now target `<modal-dialog id="confirm-dialog">`, and the unified
  single-row `Filter ▾` drawer (Phase + Tags + autocomplete + unknown-tag warnings + searchable
  combobox) rides Phase 5's light/dark theme polish and local validation pass.
  - **Carried** to Phase 5 (`light-dark-theme-and-local-validation`).
  - **Resolved** 2026-12-19 (Phase 5, PR #297): updated Section 5 of
    `docs/tasks/unassigned/tests/local-host-release-walk.test.md` for stage-only landing,
    `/stage/:s/phase/:p` redirect, single-row header + unified `Filter ▾` drawer, `/backlog`, Sheet
    Matrix drag-and-drop, and `<modal-dialog id="confirm-dialog">`, and completed the light/dark +
    responsive visual pass.

## Phase 5

- 2026-12-19 (Phase 5 local validation, PR #297): Playwright's headless Firefox Nightly failed to
  launch on macOS (`Could not find profile folder`), so the automated 36-check visual/geometry
  audit ran in Chromium (light + dark at `1280px`, `768px`, and `360px`), while Firefox `<select>`
  dark-mode contrast was hardened in CSS.
  - **Carried** to [stage-8-validation.test.md](../../tasks/stage8/phase5/tests/stage-8-validation.test.md)
    (Section 5) for Jamie's manual Firefox eyeball check.
  - **Resolved** 2026-12-21 ([#346](https://github.com/stillpointlab/surfaces/pull/346),
    [#347](https://github.com/stillpointlab/surfaces/pull/347),
    [#348](https://github.com/stillpointlab/surfaces/pull/348)): Jamie walked and signed off
    [stage-8-validation.test.md](../../tasks/stage8/phase5/tests/stage-8-validation.test.md)
    (including Section 5 Firefox light/dark and narrow viewports); the two polish findings (Board
    settings modal spacing and filtered `/backlog` drag start) plus `Escape`-to-cancel drag were
    fixed in #347 and #348.

## Phase 6

- 2026-12-19 (Phase 6 Context Manager adoption,
  [context-manager#1412](https://github.com/stillpointlab/context-manager/pull/1412)): browser
  verification of `#291` (broken inventory zone YAML `"Open in editor"` link) could not create a
  fresh local inventory in the unauthenticated local dev slot (S3 writes unavailable); unit/client
  tests confirm `inventoryApp.ts` answers `link-editor` with the zone's editor URL. Eyeball once
  live on CM prod (alongside
  [stage-8-validation.test.md](../../tasks/stage8/phase5/tests/stage-8-validation.test.md) before
  tagging `stage8-complete`).

## Phase 7

- 2026-12-20 (backlog batch): eight specs were written and not built, each waiting on Jamie's
  answers to its questions. **Jamie placed them the same day.** Five are in
  `docs/tasks/stage8/phase8/specs/`, to build before the stage closes, then pin into Context
  Manager and release: the inventory's zone URL and folder
  ([#332](https://github.com/stillpointlab/surfaces/pull/332), answered), the diff's whitespace
  handling ([#331](https://github.com/stillpointlab/surfaces/pull/331)), tabs or spaces
  ([#329](https://github.com/stillpointlab/surfaces/pull/329)), the files git ignores
  ([#330](https://github.com/stillpointlab/surfaces/pull/330)) and a format told by a file's bytes
  ([#316](https://github.com/stillpointlab/surfaces/pull/316)). Three are back in the pool with
  their seeds, in `docs/tasks/unassigned/specs/`: revert a changed file
  ([#304](https://github.com/stillpointlab/surfaces/pull/304)), errors at their line and column
  ([#315](https://github.com/stillpointlab/surfaces/pull/315)) and the PDF preview's find
  ([#333](https://github.com/stillpointlab/surfaces/pull/333)). Phase 7 then holds no card that
  is not `done`. **Open:** four of phase 8's five specs still wait on answers.
- 2026-12-20 (phase 8): the zone, the diff's whitespace and tabs or spaces are built and merged
  ([#338](https://github.com/stillpointlab/surfaces/pull/338),
  [#339](https://github.com/stillpointlab/surfaces/pull/339),
  [#340](https://github.com/stillpointlab/surfaces/pull/340)). **The files git ignores went back
  to the pool** (Jamie): his answers opened two larger questions, `.git` shown and edited, and a
  served folder that holds several repositories, and he wants time to think. The spec is in
  `docs/tasks/unassigned/specs/` with what was said and found, and the second question has a
  seed. **Open:** phase 8 has one spec left, a format told by a file's bytes, waiting on answers;
  Context Manager's side of the three built ones waits for its next pin.
  - **Resolved** 2026-12-20: the bytes spec is built
    ([#342](https://github.com/stillpointlab/surfaces/pull/342)–[#344](https://github.com/stillpointlab/surfaces/pull/344))
    and Context Manager's side is in its pin,
    [context-manager#1417](https://github.com/stillpointlab/context-manager/pull/1417).
  - 2026-12-21, the files git ignores: still not ruled, and no longer waiting on its own. Jamie's
    thought is that git in the local host should follow the selected file, with a reasonable
    range of git tools, and that the hidden files come with that work. Kept on the seed
    [git in the local host, revisited](../../tasks/unassigned/seeds/git-in-the-local-host-revisited.md).
- 2026-12-20 (backlog batch): the rulings the reviews and spikes ask for are on their cards: the md
  editor's remaining round-trip findings (MD-H3, MD-H5, MD-H6, MD-P1, MD-P2,
  [a save without an edit](../../tasks/stage8/phase7/reviews/a-save-without-an-edit.md)), the dark
  scheme fix list ([#305](https://github.com/stillpointlab/surfaces/pull/305)), the icons' licence
  ([#317](https://github.com/stillpointlab/surfaces/pull/317)), the effects of deleting an app
  ([#318](https://github.com/stillpointlab/surfaces/pull/318)), the listing's limits
  ([#319](https://github.com/stillpointlab/surfaces/pull/319)), one look for buttons and fields
  ([#322](https://github.com/stillpointlab/surfaces/pull/322)) and a PDF signature
  ([#323](https://github.com/stillpointlab/surfaces/pull/323)).
  - **Ruled** 2026-12-21 (Jamie), the md editor: the order is MD-H3 and MD-H6, then the gap
    after a block, then the block's spelling; an empty link (MD-H5) is kept and shown with a small
    marker. Its open findings are four seeds in the pool and the rest is on
    [a save keeps the rest of the file](../../../packages/formats/md/docs/tasks/unassigned/seeds/a-save-keeps-the-file.md).
  - **Ruled** 2026-12-21 (Jamie), the dark scheme's fix list: the order is DK-1, then DK-3 with
    DK-5 and DK-6, then DK-2, then DK-4 as a chequer in the image views alone. The edges of
    fields are left. Four seeds in the pool, listed on
    [a dark scheme pass](../../tasks/unassigned/seeds/dark-scheme-pass.md).
  - **Ruled** 2026-12-21 (Jamie), the icons' licence: add the Apache notice, worded as "some",
    since where each icon came from was not tracked
    ([#351](https://github.com/stillpointlab/surfaces/pull/351)). The spike's three build tasks
    and the tracing are on
    [how the icons are made](../../tasks/unassigned/seeds/how-the-icons-are-made.md).
  - **Ruled** 2026-12-21 (Jamie), deleting an app: the write-up's recommendations stand, with a
    detailed confirmation of what is lost as the condition. On
    [delete an app](../../tasks/unassigned/seeds/delete-an-app.md), with a recommended order.
  - **Ruled** 2026-12-21 (Jamie), the listing's limits: the two fixes that keep nothing go ahead
    in the next stage, as
    [a seed at the top of the pool](../../tasks/unassigned/tweaks/the-local-host-lists-once-a-request.md);
    keeping the listing stays its own seed and needs a spec.
  - **Ruled** 2026-12-21 (Jamie), one look for buttons and fields: the local host's look is the
    shared one, the functional colours stay close to Context Manager's set, a form message is
    neutral until `.error`, and Context Manager overrides through `--spl-` variables. On
    [the seed](../../tasks/unassigned/seeds/one-look-for-the-apps-buttons-and-fields.md), with
    [its three plain tasks](../../tasks/unassigned/tweaks/the-borrowed-classes-listed-and-checked.md)
    apart.
  - **Deferred** 2026-12-21 (Jamie), a PDF signature: not ruled. Signing a PDF, drawn or
    digital, is on the back burner until a client asks; both seeds are at the bottom of the pool.
  - **Ruled** 2026-12-21 (Jamie), Export As, whose spike's five questions were missing from this
    entry's list: the settings live in the image editor, one button, the metadata tick off at
    first, no encoder of our own now, and colour beyond sRGB after the first pass. On
    [the seed](../../../packages/formats/image/docs/tasks/unassigned/seeds/export-as-with-its-settings.md), with the profile and
    the encoder as seeds beside it.
- 2026-12-20 (backlog batch): the theme switch in the local host was not started. It needs Jamie's
  go-ahead and edits `page.scss` and `theme.css`, which this stage's own specs name.
  - **Seeded** 2026-12-21:
    [a theme switch in the local host](../../tasks/unassigned/seeds/a-theme-switch-in-the-local-host.md),
    ranked in `docs/tasks/unassigned/order.yaml`.
  - **Ruled** 2026-12-21 (Jamie): a seed is right; he will want it, perhaps in a settings page of
    the surfaces app.
- 2026-12-20 (walks, [#321](https://github.com/stillpointlab/surfaces/pull/321),
  [#328](https://github.com/stillpointlab/surfaces/pull/328)): 12 steps of the sheet plan and 3 of
  the inventory plan are open on the walk copies, and the three sheet fixes
  ([#325](https://github.com/stillpointlab/surfaces/pull/325)–[#327](https://github.com/stillpointlab/surfaces/pull/327))
  were not walked again after they merged. Six seeds from the two walks are in the pool.
- 2026-12-20 (backlog batch): nothing in this phase was tried in Safari, with a Mac's keys in a real
  browser, in a Firefox window, or with a screen reader. The Ctrl-click and ⌘-click hint, the
  editor's pictures and the sheet grid's clipboard keys are the ones to try by hand.
  - **Carried** to Jamie's final walk before `stage8-complete`.
  - 2026-12-21: the steps are on
    [a card](../../tasks/stage8/phase8/tests/phases-7-and-8-by-hand.test.md), with phase 8's.
  - **Resolved (Safari & Mac keys)** 2026-12-21
    ([#353](https://github.com/stillpointlab/surfaces/pull/353),
    [#352](https://github.com/stillpointlab/surfaces/pull/352)): Jamie walked and signed off
    [phases-7-and-8-by-hand.test.md](../../tasks/stage8/phase8/tests/phases-7-and-8-by-hand.test.md)
    in Safari on Context Manager prod and the local host; the Ignore whitespace blank-line finding
    was seeded in
    [ignore-passes-over-blank-lines-too.md](../../../packages/formats/code/docs/tasks/unassigned/seeds/ignore-passes-over-blank-lines-too.md).
    Screen reader remains untested.
- 2026-12-20 (Context Manager's pin,
  [context-manager#1413](https://github.com/stillpointlab/context-manager/pull/1413)): Context
  Manager's tasks walks (`e2e/walks`, 30 steps) were written for the board before this stage's
  redesign and fail at step 02, which looks for an "Unassigned" column. The tasks app does not
  differ between the two pins, so the pin is not held by it. **Open:** the walks rewritten for the
  redesign, in Context Manager; Jamie has offered it to Gemini, which built the redesign.
  - **Resolved** 2026-12-20: Gemini rewrote them in
    [context-manager#1414](https://github.com/stillpointlab/context-manager/pull/1414). Walked at
    the next pin: 30 of 30 walk files, twice, and the standalone lane.
- 2026-12-20 (the same pin): a followed link opens a tab of its own there, where the local host
  stays in its pane: Jamie's to confirm. Its 48 `<spl-icon>` tags have not been looked at for
  `decorative` (a seed in that repository's pool).
  - 2026-12-21: the link is a step on
    [the card](../../tasks/stage8/phase8/tests/phases-7-and-8-by-hand.test.md).
  - **Ruled** 2026-12-21 (Jamie): "new tab is what I prefer". It stays as built.

## Phase 8

- 2026-12-20 (a format told by a file's bytes): the rule a host follows was turned round from the
  spec's, to text first and bytes second, so that a host whose files come over a network pays no
  extra request per file. A binary file of plain ASCII under an ending no format claims then opens
  as text. **Open:** Jamie's to confirm, or to ask for the spec's order back
  ([#343](https://github.com/stillpointlab/surfaces/pull/343)).
  - **Ruled** 2026-12-21 (Jamie): "text first should stand".
- 2026-12-20 (the same): Context Manager still finds a format by a file's name alone. A medium
  under the wrong ending opens in its own preview in the local host and not there. **Open:** its
  own task in Context Manager, with the cost of the ranged request to GitHub weighed.
  - 2026-12-21: a seed is proposed for Context Manager's pool, where it belongs
    ([context-manager#1426](https://github.com/stillpointlab/context-manager/pull/1426)).
- 2026-12-20 (the inventory says zone): what still says room is on
  [a seed](../../../packages/apps/inventory/docs/tasks/unassigned/tweaks/the-last-places-that-say-room.md). Jamie's own inventory
  repositories need their `rooms` folder renamed to `zones` before they open at the new pin; the
  fixture in `stillpointlab/scratch` is renamed.
  - **Resolved** 2026-12-21: the pin was released (Context Manager `fa94632b`), and Jamie's
    hardware inventory was renamed by a pull request in its own repository once the release had
    finished, merged the same day. Every repository in the organization and Jamie's own were
    searched on their default branch for an `inventory.yaml` or a `rooms/` folder; no other
    inventory needed it. Between the release and that merge the inventory opened with no zones.
- 2026-12-20 (tabs or spaces): no control in the toolbar yet, by Jamie's answer; the editor follows
  the file and its host's default.
  - **Seeded** 2026-12-21:
    [an indent control in the code editor's toolbar](../../../packages/formats/code/docs/tasks/unassigned/seeds/an-indent-control-in-the-code-editors-toolbar.md).
- 2026-12-20 (phase 8): none of the four was tried in Safari, or in a Firefox window.
  - **Carried** to Jamie's final walk before `stage8-complete`.
  - 2026-12-21: the steps are on
    [a card](../../tasks/stage8/phase8/tests/phases-7-and-8-by-hand.test.md).
  - **Resolved (Safari)** 2026-12-21 ([#353](https://github.com/stillpointlab/surfaces/pull/353),
    [#352](https://github.com/stillpointlab/surfaces/pull/352)): Jamie walked and signed off
    [phases-7-and-8-by-hand.test.md](../../tasks/stage8/phase8/tests/phases-7-and-8-by-hand.test.md)
    in Safari; the Ignore whitespace blank-line finding was seeded in
    [ignore-passes-over-blank-lines-too.md](../../../packages/formats/code/docs/tasks/unassigned/seeds/ignore-passes-over-blank-lines-too.md).
