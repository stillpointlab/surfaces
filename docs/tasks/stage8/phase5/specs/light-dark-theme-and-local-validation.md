---
column: done
pr: 297
completed: 2026-12-19
created: 2026-12-18T15:30:00-07:00
tags: [apps, polish, local-host]
---

# Spec: light/dark theme polish and local host validation

_From the [Stage 8 brief](../../phase1/briefs/tasks_app_redesign.md), phase 5. Final visual,
accessibility, and release-walk hardening inside `surfaces` before Context Manager adopts the new
pin in Phase 6. One PR in `surfaces`._

## High-level goal

Verify and tune the redesigned Tasks app (merged header, unified Sheet Matrix, `<spl-tasks-filter>`,
and `/backlog`) across both light and dark color schemes and desktop/narrow viewports in the local
host, and update the local host release walk and Stage 8 validation plan.

## Related context

- Brief: [Stage 8 — Tasks app redesign](../../phase1/briefs/tasks_app_redesign.md)
- Related pool seeds:
  - [board-theme-pass](../../../unassigned/seeds/board-theme-pass.md)
  - [dark-scheme-pass](../../../unassigned/seeds/dark-scheme-pass.md)
- Main files:
  - `packages/apps/tasks/src/element/board.scss`, `nav.scss`, `tag-filter.scss`, `backlog.scss`
  - `packages/apps/tasks/src/shell/shell.scss`
  - `packages/hosts/local/src/client/page.scss` (dark/light `--spl-*` token definitions)
  - `docs/tasks/unassigned/tests/local-host-release-walk.test.md`

## Technical requirement

- **Both-themes visual pass (Chromium + Firefox, light & dark):**
  - Inspect Stage view (populated phases, collapsed empty phases, current phase marker, diverged /
    blocked / dirty / PR status indicators, needs-attention strip), expanded and collapsed
    `<spl-tasks-filter>` (including nested groups and syntax-error state), `/backlog` list, and
    modal dialogs (`Settings`, `Edit title`, `Edit tags`, `Create card`, `Close phase/stage`,
    `<checkin-review>`).
  - Fix contrast, border hierarchy, kind-stripe legibility, hover/focus ring visibility, and
    truncation/overflow glitches using `--spl-*` tokens only (`tooling/check-tokens.ts` must pass).
- **Responsive check:** Verify clean layout and horizontal table scroll at narrow widths (`~360px`
  and `~768px`) without broken wrapping in the two-row header or filter builder.
- **Update release walk & Stage 8 validation:**
  - Update the Tasks sections of `docs/tasks/unassigned/tests/local-host-release-walk.test.md` to
    reflect stage-only landing, `/stage/:s/phase/:p` redirect, phase filter pills, infix + visual
    tag filter, `/backlog` page, and Sheet Matrix drag-and-drop.
  - Create `docs/tasks/stage8/phase5/tests/stage-8-validation.test.md` for Jamie's manual feel check.

## Non-goals

- Context Manager pin bump and server/client adoption (Phase 6).
- Dark-scheme pass for non-Tasks formats (remains in `dark-scheme-pass.md`).

## Acceptance / completion checklist

- [x] Light and dark screenshots/checks verified in Chromium (all 36 desktop/tablet/mobile checks at
      `1280px`, `768px`, and `360px` across Stage view, unified Filter drawer, `/backlog`, and
      modals); Firefox `<select>` dark-mode contrast hardened in CSS and manual Firefox check
      carried to `stage-8-validation.test.md` (Playwright headless Firefox Nightly hit a macOS
      profile-folder error locally).
- [x] `tooling/check-tokens.ts` and `npm run check` pass with zero warnings.
- [x] `local-host-release-walk.test.md` updated and `stage-8-validation.test.md` ready for sign-off.
