# Stage 8: Tasks App Redesign Reflections

**Date:** 2026-12-21

> Human-led, written at stage close. Agents review (typos, unsubstantiated claims) and may propose
> attributed notes for the agent-observations section, but never draft or rewrite the human's prose;
> see [devlogs](../README.md). The mechanical record lives in [`changelog.md`](changelog.md).

---

## Challenges

- Still working out coord issues between two agents working in the same repo on the same task board
  - The pace is just different, agents start to question where to put their tasks, not clear on when
    things should close
  - I'm starting to consider alternative work arrangements, e.g. tie stage/phase to agents rather
    than projects? For surfaces I might break out the tasks into each format/app so I can have one
    agent work on Tasks while another works on the local host or a format

---

## Learnings & reflections

- Neon was able to pick up the receipt ledger pretty well without too much instruction
  - Receipts are pretty valuable and managing them over phases seems ideal
  - There is still a bit of book keeping on my side but it is getting better. Mostly I just have to
    decide on when to close the ticket
  - Observing PR merges is a nice feature, I also need to add the ability to observe deploys since
    agents often want to gate marking receipts as delivered until they are prod deployed
- The mockups Gemini did before we did any building, as well as some mockups for interface tweaks
  like the filter bar, were very useful in avoiding re-work later
- Once again, the simple smoke test walkthroughs found and fixed basic issues (mostly visual
  tweaks).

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

- I want to improve the review process using templates. Right now I am reviewing in a couple of
  ways:
  - Review code changes in github then merge in github
  - Follow test task walkthroughs and add feedback

  and I want to move more of that into CM. For example, if I improve the code diff I can do the code
  review in CM and establish some rules (e.g. I don't have to review task card frontmatter updates).

- I need to improve the task edit flow, if I open a review file, for example, from the task
  dashboard, it is not unlocked so I can edit it (e.g. check off tasks or add notes). Instead I have
  to unlock from the project page and open from the unlocked file menu.
  - This would be addressed if we make tests more like templates that are filled in and put that
    editing experience directly into the task app instead of navigating to the edit page
