---
column: done
created: 2026-12-22T19:24:00-07:00
completed: 2026-12-23
pr: 363
tags: [apps, host-contract, polish, code]
---

# Spec: Local Runner unlocked card editing adoption and mid-stage UI feel check

_From the [Stage 9 brief](../../phase1/briefs/in_app_editing_and_git.md), phase 4. Builds on Phase 3
([in-app-markdown-editor-and-diff-pane](../../phase3/specs/in-app-markdown-editor-and-diff-pane.md)).
Supersedes [local-host-card-edit-and-back-nav](../../../unassigned/seeds/local-host-card-edit-and-back-nav.md).
One PR in `surfaces`, followed by Jamie's mid-stage UI feel check in Local Runner._

## High-level goal

Wire `read-card-file` and `write-card-file` into `surfaces`'s local host (`packages/hosts/local`) so
task cards edit and save unlocked directly inside `<spl-tasks-app>` — keeping `tasks.yaml`,
`order.yaml`, and raw file-tree edits locked — and run a mid-stage UI feel check in Local Runner
before beginning the Git phases.

## Related context

- Brief: [Stage 9 — In-app task card editing and PR amendment flow](../../phase1/briefs/in_app_editing_and_git.md)
- Depends on: [Phase 3 spec](../../phase3/specs/in-app-markdown-editor-and-diff-pane.md)
- Superseded seed: [local-host-card-edit-and-back-nav](../../../unassigned/seeds/local-host-card-edit-and-back-nav.md)
- Main files in `stillpointlab/surfaces`:
  - `packages/apps/tasks/src/cardOps.ts` / `packages/apps/tasks/src/core.ts` (core `write-card-file`
    validation & write op)
  - `packages/hosts/local/src/client/apps/app-pane.ts` + `apps.test.ts`
  - `packages/hosts/local/src/client/address.ts` (`?card=` query preservation on app hash routes)
  - `packages/hosts/local/src/server/apps/` (app op dispatch + git HEAD base lookup for `Changes`)

## Technical requirement

### 1. Tasks core card write op & path validation (`packages/apps/tasks`)

- Add `write-card-file` to the Tasks app core op handler (`cardOps.ts` / `core.ts`):
  - Validate that `path` resolves inside the Tasks instance's docs root, ends with `.md`/`.markdown`,
    sits inside a declared kind folder (phase board or `unassigned/` pool), and is **not**
    `tasks.yaml`, `order.yaml`, or a template file. Reject anything outside card scope with an
    explicit error code (`TASKS_INVALID_CARD_PATH`).
  - Write the new bytes via the host's `AppFiles` port (participating cleanly in local host undo
    journal / revision tracking), re-project the card via `parseCardProjection`, and return
    `{ card }`.
- Add `read-card-file` support returning `{ content, baseContent }`, where `baseContent` comes from
  git `HEAD` in the local host when inside a git repository (or `null` for untracked/non-git files)
  so the `[Edit | Changes]` diff tab works natively in Local Runner.

### 2. Local host `AppPane` & hash routing (`packages/hosts/local`)

- Remove the legacy `open-card` listener in `packages/hosts/local/src/client/apps/app-pane.ts` that
  navigated away to `FilePane`'s read-only preview.
- Ensure `address.ts` and `AppPane` round-trip `?card=<relPath>` (alongside `?phase=<N>`) cleanly
  on `#/app/<manifestPath>/stage/<N>?card=...` and `#/app/<manifestPath>/backlog?card=...`, so
  browser Back closes the inline editor without losing the Stage/Backlog context.
- Confirm that opening the same card from the **file explorer tree** still respects the app lock
  (`FilePane` stays read-only unless the user clicks "Show files") — only `<spl-tasks-app>` itself
  edits card files directly.
- Confirm external file changes (e.g. an agent editing the card on disk while open in Local Runner)
  keep `AppPane` synced cleanly without silently clobbering unsaved editor edits.

### 3. Mid-stage UI feel-check gate (Local Runner)

- Add a short feel-check review card under `docs/tasks/stage9/phase4/reviews/` (matching Stage 8
  Phase 4's feel-check pattern) covering:
  - Single-click selection & expansion (bold headings in 2-line excerpt, tags, header Edit & Pin
    icons, no footer bar, no path)
  - Card pinning (persists on refresh, immediate collapse on unpin unless selected) + bottom-border
    drag resize revealing formatted task content on both Stage Matrix and Backlog
  - Spreadsheet-style 2D keyboard navigation (`↑`/`↓` including empty cells, `Shift+↑`/`Shift+↓`
    phase jumps, `←`/`→`, `Enter`, `Escape`) and top-bar `⋯` → `Keyboard shortcuts…` modal
  - Responsive `1100px` breakpoint (side-by-side resizable splitter ↔ in-place `← Back`) on both
    Stage Matrix and `/backlog`
  - `[Edit | Changes]` diff tab, WYSIWYG + Raw + frontmatter chip, `⌘S` save, unsaved guard, and
    browser Back across Light and Dark schemes.

## Non-goals

- Context Manager backend or client adoption (deferred to Phases 6–7 to keep CM integration at the
  end of Stage 9).
- Local Runner multi-repo / branch-switching git work
  ([git-in-the-local-host-revisited](../../../unassigned/seeds/git-in-the-local-host-revisited.md)).

## Acceptance / completion checklist

- [x] `write-card-file` validates card scope strictly (rejects `tasks.yaml`, `order.yaml`,
      templates, and paths outside kind folders) and returns the re-projected `SharedTaskCard`.
- [x] Local Runner answers `read-card-file` (with git `HEAD` `baseContent`) and `write-card-file`
      without requiring "Show files" unlock.
- [x] `?card=` and browser Back work smoothly in Local Runner on both Stage Matrix and `/backlog`.
- [x] Unit tests cover path validation, `read-card-file`, `write-card-file`, and `AppPane` routing.
- [x] `npm run check` passes across `surfaces`; Local Runner mid-stage UI feel check ready for Jamie.
