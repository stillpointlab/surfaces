# Stage 9: In-App Task Card Editing & PR Amendment Flow Changelog

- **Dates:** 2026-12-22 – ongoing
- **Stage Tag:** TBD _(filled with `stage9-complete` at stage close)_

> Agent-drafted from evidence (merged PRs, git history, task cards). Appended per phase at phase
> close. Regenerable at any time; see [devlogs](../README.md). Reflections do NOT belong here — they
> go in `reflections.md`.

> The stage's theme is the
> [Stage 9 brief](../../tasks/stage9/phase1/briefs/in_app_editing_and_git.md): enabling unlocked
> in-app Markdown viewing, editing, and diffing of task cards inside `@stillpointlab/tasks-app`
> across both Context Manager and Local Runner, plus PR-aware git integration (open-PR discovery,
> per-card quick push, upgraded Check-in v2, and forward-commit PR amendments).

---

## Phase 1: Spikes, interactive mockups, Stage 9 brief, and specs (`stage9-phase1-complete`)

Range: 2026-12-22 – 2026-12-23 (`3a71270`..`b55ab15`). Three merges
([#356](https://github.com/stillpointlab/surfaces/pull/356),
[#357](https://github.com/stillpointlab/surfaces/pull/357),
[#358](https://github.com/stillpointlab/surfaces/pull/358); 17 files changed, +8,999/−2).

### Shipped

- Opened Stage 9 with the inline card editing UI spike and interactive mockup
  ([inline-card-editing-ui.md](../../tasks/stage9/phase1/spikes/inline-card-editing-ui.md),
  `inline-card-editing-ui-mockup.html`)
  ([#356](https://github.com/stillpointlab/surfaces/pull/356)).
- Added the Git PR amendment flow spike and mockup
  ([git-pr-amendment-flow.md](../../tasks/stage9/phase1/spikes/git-pr-amendment-flow.md),
  `git-pr-amendment-flow-mockup.html`), the finalized
  [Stage 9 brief](../../tasks/stage9/phase1/briefs/in_app_editing_and_git.md), and two backlog seeds
  (`interactive-merge-view`, updated `git-in-the-local-host-revisited`)
  ([#357](https://github.com/stillpointlab/surfaces/pull/357)).
- Added the pinning, Backlog edit parity, and 2D grid navigation refinement spike + mockup v2
  ([card-pinning-backlog-and-grid-navigation.md](../../tasks/stage9/phase1/spikes/card-pinning-backlog-and-grid-navigation.md),
  `card-pinning-backlog-and-grid-navigation-mockup.html`) and implementation specs for Phases 2–7
  ([#358](https://github.com/stillpointlab/surfaces/pull/358)).

### Decisions

Recorded in the [Stage 9 brief](../../tasks/stage9/phase1/briefs/in_app_editing_and_git.md)
("Decided", 2026-12-22):

- Link tracked cards on first Save in Context Manager (never on entering Edit) and eagerly release
  once merged upstream matches the local copy.
- Reflect open cards in URL state (`?card=<relPath>`) so browser Back closes the editor and reloads
  restore it cleanly.
- Project a structured ~200-character body excerpt preserving Markdown headings as bold segments.
- Keep `surfaces` work uninterrupted across Phases 2–5 (with a Local Runner mid-stage UI feel check
  at Phase 4) before Context Manager integration in Phases 6–7.

---

## Phase 2: Card excerpt projection, expandable selection, pinning & 2D grid nav (`stage9-phase2-complete`)

Range: 2026-12-23 (`b55ab15`..`03d4cab`). One implementation merge
([#359](https://github.com/stillpointlab/surfaces/pull/359): 22 files changed, +2,408/−507) plus
Phase 2 closeout.

### Shipped

- [Card excerpt projection, expandable selection, pinning, and 2D grid keyboard navigation](../../tasks/stage9/phase2/specs/card-excerpt-and-expandable-selection.md)
  ([#359](https://github.com/stillpointlab/surfaces/pull/359)):
  - **Structured excerpt projection** (`types.ts`, `cardProjection.ts`, `projection.ts`): added
    `SharedTaskExcerptSegment` (`{ text: string; bold?: true }`) and
    `excerpt?: SharedTaskExcerptSegment[]` on `CardProjection` and `SharedTaskCard`.
    `parseCardProjection` skips frontmatter, fenced code blocks (` ``` ` / `~~~`), template
    guidance blockquotes, HTML comments, horizontal rules, and the leading H1; preserves ATX
    headings as bold segments; strips inline Markdown markers; caps at ~200 characters on a word
    boundary with `…`; and passes through `projectCardEntry` for boards, stages, backlog, and cached
    projections.
  - **Single-click inline expansion & `<spl-icon>` header actions** (`card-expansion.ts`,
    `task-board.ts`, `tasks-backlog.ts`, `board.scss`, `backlog.scss`, `@stillpointlab/spl-icon-component`):
    single-clicking any tracked or linked card on Stage Matrix or `/backlog` expands it in place
    with full unwrapped title, 2-line bold-heading excerpt, compact status pills and tags, and
    `<spl-icon decorative>` **Edit** (`edit-pencil`, dispatching bubbling `edit-card`) and **Pin**
    (`pin` / `pin-filled`) buttons next to `⋯`. Added `pin` and `pin-filled` mask glyphs to
    `@stillpointlab/spl-icon-component`. Removed synthetic double-click handling, legacy
    `.tracked-preview` modal, and `.backlog-header-hint`.
  - **Persistent pinning & bottom-border vertical drag resize**: persists pinned paths and per-card
    custom heights (`48px`–`420px`) in `localStorage` scoped by `storage-key` across Stage Matrix and
    Backlog; unpinning collapses immediately unless selected; capture-phase `ns-resize` handle stops
    propagation before `enablePointerDrag`, resets on double-click, and emits `card-content-request`
    (`{ path }`) degrading cleanly to the excerpt.
  - **Spreadsheet-style 2D keyboard navigation & `Keyboard shortcuts…` modal** (`task-board.ts`,
    `tasks-backlog.ts`, `tasks-app.ts`, `shell.scss`): Stage Matrix tracks card or empty-cell
    selection (`↑`/`↓` in column across phases landing on empty cells, `Shift+↓`/`Shift+↑` direct
    phase jumps, `←`/`→` across columns in same phase, `Enter` dispatches `edit-card` on cards and
    is a no-op on empty cells, `Escape` clears selection keeping pinned cards open); Backlog
    supports `↑`/`↓`, `Enter`, `Escape`; top-bar `⋯` menu exposes **Keyboard shortcuts…**
    (`<modal-dialog>`) and **Unpin all cards**.

### Decisions

- Used `@stillpointlab/spl-icon-component` (`<spl-icon decorative>`) for the expanded card header
  Edit (`edit-pencil`) and Pin (`pin` / `pin-filled`) actions instead of inline SVGs, adding `pin`
  and `pin-filled` to the shared icon set.
- Retired the legacy `.tracked-preview` modal early in Phase 2 alongside removing tracked-card
  preview clicks so single-click expansion behaves identically on tracked and linked cards.

### Testing & review

- Added unit tests across `cardProjection.test.ts`, `projection.test.ts`, `task-board.test.ts`,
  `tasks-backlog.test.ts`, `tasks-app.test.ts`, and `spl-icon.test.ts`.
- Verified `npm run lint` (`eslint`, `check-tokens`, `check-tasks`), `npm run format` (Prettier
  3.9.6), `npm run typecheck`, `npm run build`, and all 305 test files (including all 34
  `@stillpointlab/tasks-app` test files and `@stillpointlab/spl-icon-component`).

### Deferred

- See [followups.md](followups.md#phase-2): `edit-card` and `card-content-request` events are wired
  for consumption in `<spl-tasks-app>` in Phase 3 (`in-app-markdown-editor-and-diff-pane`).
