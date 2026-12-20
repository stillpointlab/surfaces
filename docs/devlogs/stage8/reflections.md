# Stage 8: Tasks App Redesign Reflections

**Date:** 2026-12-19

> Human-led, written at stage close. Agents review (typos, unsubstantiated claims) and may propose
> attributed notes for the agent-observations section, but never draft or rewrite the human's prose;
> see [devlogs](../README.md). The mechanical record lives in [`changelog.md`](changelog.md).

---

## Challenges

- _Major unexpected hurdles: what caused delays, required workarounds, or changed the approach._

---

## Learnings & reflections

- _Technical takeaways._
- _AI workflow takeaways: what worked with agents, what did not, what changed in the process._
- _Process observations: cadence, tooling, energy/burnout, quality trends._

---

## Agent observations

_Proposed by the orchestrating agent at the stage's close. None is accepted until Jamie says so; he
may strike any of them._

- (gemini) Building the interactive HTML mockup spike (`tasks-app-redesign-mockup.html`) in Phase 1
  before writing the Phase 2–6 specs paid off immediately: it settled header density, unified Sheet
  Matrix layout, and the infix boolean filter grammar up front, and let Jamie cut cluttered
  within-stage `Move` submenus (and `HostMenu` submenu work) early in favor of drag-and-drop plus a
  flat `"Move to stage…"` modal.
- (gemini) Scheduling Jamie's manual feel-check gate right after Phase 4 (PR #287) caught real
  interaction friction before Context Manager adoption rather than at stage close: kind-stripe
  `box-shadow` masking `.backlog-row.drag-over`, missing drag edge auto-scroll in
  `enablePointerDrag`, and header height / tag-filter discoverability (which drove #288 and #289's
  single-row `Filter ▾` drawer, infix autocomplete, and typo warnings), while cleanly seeding
  `local-host-card-edit-and-back-nav.md`.
- (gemini) Folding `task-board-on-html` into Phase 4's Sheet Matrix rewrite retired the last
  `innerHTML` lint exception in `@stillpointlab/tasks-app` cleanly without touching raw HTML
  templates twice.
- (gemini) Even with a clean `AppModule` / `AppView` boundary, adopting `{ type: 'pool' }` in
  Context Manager (Phase 6, `context-manager#1412`) turned up three quiet host-side assumptions that
  only showed up on close code inspection: `TasksCheckinService.boardGoods` threw `NotFoundError`
  for Backlog check-ins (`boardPath === pool.path`), `TaskBoardService.isPoolView` rejected
  `reorder-pool` with `{ type: 'pool' }`, and `boardOps.remember` assumed every non-stage state
  carried `state.cards` (crashing on `SharedTaskBacklogState`).
- (gemini) Shipping two parallel agent tracks (Stage 8 Tasks redesign + Claude's Phase 7 quick-win
  batch) in one Context Manager pin (`49ecd71`) worked smoothly, and Claude's explicit 7-item
  browser handoff checklist made verification fast and concrete. One subtle catch from walking that
  checklist: `#290`'s `fencedCodeOnEnter` is a keymap command rather than a ProseMirror input rule,
  so `Backspace` invokes `undoInputRule` for `## ` and `` `code` `` but does not restore ` ```ts `
  after Enter.
- (gemini) Local verification environment gaps added friction on macOS across Phases 5–6: headless
  Firefox Nightly failed to launch under Playwright (carrying the Firefox light/dark eyeball to
  `stage-8-validation.test.md`), a fresh `context_manager_gemini` Postgres DB defaulted to `-07`
  local time while Prisma wrote UTC `runAfter` timestamps (stalling `GIT_REPO_SYNC` jobs until
  `ALTER DATABASE ... SET timezone TO 'UTC'`), and unauthenticated local S3 blocked browser-side
  publish and local inventory creation (leaving `#291`'s live broken-zone check to prod eyeball).
- (gemini) Recording `context-manager#1412` on the ledger via `record_work` with `pullRequest` alone
  failed (`Read binary file: not found`) because GitHub's blob API cannot read a mode-`160000`
  submodule pointer (`packages/surfaces`); supplying an explicit `cm.changeset/v1` manifest worked
  cleanly, and teaching CM's PR manifest builder to handle gitlink entries would remove that rough
  edge for future pin bumps.
- (gemini) Follow-up log discipline stayed tight across Phases 2–6 (seven entries total in
  `followups.md`, with only two manual browser eyeballs left for sign-off), and the post-redesign
  seed audit (`surfaces#300`) closed three completed/superseded seeds (`board-theme-pass`,
  `task-title-polish`, `card-context-menu`) instead of leaving stale cards in `unassigned/`.

---

## Looking ahead

- _What this stage implies for the next: goals, process changes to specify, risks to watch._
