---
column: done
created: 2026-12-19T18:15:00-07:00
tags: [apps, polish]
---

# Stage 8 Validation (local)

> Jamie's own validation of stage 8 (the Tasks app redesign), the manual feel check before Phase 6
> (Context Manager adoption) and the stage tag
> ([milestones](../../../../devlogs/README.md#milestones)). About fifteen minutes by hand in the
> local host. It walks every redesigned surface once — stage-only routing, the single-row merged
> header, the unified `Filter ▾` drawer (Phase + Tags), the unified Sheet Matrix, the separate
> `/backlog` page, and the modal dialogs — and holds the Firefox visual pass carried from Phase 5's
> local validation. It is not the
> [release walk](../../../unassigned/tests/local-host-release-walk.test.md), which covers broader
> host regressions; what a script cannot judge is here: real drag-and-drop feel, auto-scroll speed,
> and visual polish in your browser.

## Setup (once)

- [x] In this repository, on `main`: `npm ci && npm run build`.
- [x] A scratch copy of this repository's `docs/tasks` (so drag-and-drop, card edits, and check-ins
      never touch the real working tree):

  ```sh
  S=`pwd`
  rm -rf ~/s8 && mkdir -p ~/s8/docs && cp -r $S/docs/tasks ~/s8/docs/tasks
  cd ~/s8 && git init -q && git add -A && git commit -qm start
  ```

- [x] `node $S/packages/hosts/local/bin/surfaces.js ~/s8`. Open the printed address and open
      `docs/tasks` (`Tasks`). Nothing here touches a remote.

---

## 1. Stage-only routing & single-row merged header

- [x] Opening Tasks lands directly on `/stage/8` (the current stage), not on a single-phase board.
- [x] Manually change the URL hash to `#/app/docs/tasks/tasks.yaml/stage/8/phase/4` → redirects
      cleanly to `#/app/docs/tasks/tasks.yaml/stage/8?phase=4` with `Phase 4` pre-filtered and an
      active `Phase 4 ✕` pill beside `Filter (1) ▾`.
- [x] Header density: Stage tabs, `Backlog` tab with live count badge, `+ Stage`, `+ Phase` beside
      `+ Stage`, live card counter, and `Filter ▾` read cleanly in one compact header box; top bar
      offers `Refresh`, `Settings`, and `Check in` once changes exist.

## 2. Unified `Filter ▾` drawer (Phase + Tags)

- [x] Click `Filter ▾` → expands full-width inside the header box showing **Phase** pills ("All
      phases", `Phase 1 (N)`, …) above **Tags** (infix input + `Apply` / `Clear all` + recursive
      visual group builder).
- [x] Type a partial tag (e.g. `ap`) in the infix input → keyboard-navigable autocomplete popover
      appears with matching tags and card counts (`↑`/`↓`, `Tab` completes, `Esc` closes).
- [x] Type a typo tag (e.g. `(apps AND polsh)`) and press `Enter` / `Apply` → non-blocking warning
      banner (`role="status"`) names the unknown tag and offers a one-click typo suggestion button;
      builder highlights the unknown tag combobox.
- [x] Type a mixed-operator expression without parentheses (`apps AND polish OR quick-win`) and
      press `Apply` → inline `role="alert"` error explains grouping is required while keeping both
      your typed text and the previous valid filter intact.
- [x] Use `+ Tag` and `+ Group` in the visual builder and click a tag combobox trigger → bounded
      searchable popover opens, filters smoothly, and syncs bidirectionally with the infix input.
- [x] Select a Phase pill and keep a tag filter active, then click `Filter (2) ▴` to collapse →
      compact Phase and Tag summary pills appear next to `Filter (2) ▾`; clicking `✕` on each clears
      it cleanly.

## 3. Unified Sheet Matrix & modal dialogs

- [x] Visual density: one continuous table with a single `Todo | In progress | Done` header,
      full-width `Phase N` divider rows, `★ current` badge on the current phase, collapsed empty
      phase row (create one with `+ Phase` if needed), 6 distinct kind stripes, and 1-line cards
      showing filename & tags on hover.
- [x] Drag-and-drop by hand: drag a card across columns within a phase, across phases, and onto a
      collapsed empty phase row → target cells/rows highlight clearly and the move lands cleanly.
- [x] Move a card that another card links to (for example,
      `stage8/phase1/briefs/tasks_app_redesign.md` or any spec linked from the brief) to another
      phase → `<modal-dialog id="confirm-dialog">` opens asking whether to update referencing links
      (never a native browser `window.confirm` box), with focus starting safely on Cancel.
- [x] Open a phase row's `⋯` menu (`+ New …`, `Set as current phase`, `Close…`) and a card's `⋯`
      menu (`Edit title`, `Edit tags`, `Move to stage…`, `Send to backlog`), plus top-bar `Settings`
      and `Check in` (`<checkin-review>`): verify each dialog lays out cleanly (including the "Add a
      new tag…" input + `Add` button on one row in `Card tags`).
  - Layout in the create dialog is a bit off -- the New Cards Land In section has large vertical
    whitespace underneath the column list and the Done column has large vertical whitespace
    underneath the column list.
  - Also a lot of vertical whitespace underneath the modal title (Board Settings) although this
    might be the top of the scrolling area as well (it is a combination of the space under the title
    and at the top of the scrolling container)

## 4. Separate `/backlog` page

- [x] Click the `Backlog` tab → opens `/backlog` showing `unassigned/` in priority order with kind
      stripes, rank numbers, hover actions (`↑`, `↓`, `⋯`), `+ New seed`, and the shared `Filter ▾`
      drawer (tags only, no Phase pills).
- [x] Drag a low-ranked backlog card upward toward the top edge of the viewport → the viewport
      auto-scrolls smoothly as the pointer nears the edge, and a crisp `3px` blue insertion bar
      shows exact before/after drop placement between rows.
- [x] Apply any tag filter on `/backlog` → `↑` / `↓` buttons disable with the tooltip "Clear tag
      filter to reorder backlog", and drag reordering is blocked until the filter is cleared.
  - re-order buttons disabled but I can still initiate a drag-n-drop, although the drop target
    doesn't show and nothing happens on release
- [x] Promote a backlog card via `⋯ → Move to stage…` → modal offers Stage / Phase / Column pickers;
      after moving, the `Backlog` tab count decrements and Check in ("Tasks check-in: Backlog" /
      stage check-in) lists both the moved card and `unassigned/order.yaml`.

## 5. Light & dark themes, Firefox, and narrow viewports

- [x] **Carried (Phase 5):** open the same scratch host in **Firefox** (Playwright's headless
      Firefox Nightly hit a macOS profile-folder error during Phase 5's scripted pass, while
      Chromium light + dark passed all 36 checks at `1280px`, `768px`, and `360px`). Verify Stage
      view, expanded `Filter ▾` (including `<select>` dropdowns and popovers), `/backlog`, and
      modals read cleanly in Firefox.
- [x] Light and dark schemes: verify contrast, borders, kind stripes, `★ current` badge, drop
      indicators, and focus rings in both themes. (Tip: to preview dark mode without changing macOS
      System Settings, you can also toggle **Dark** in the dev harness via `npm run dev` → tasks, or
      use DevTools Rendering → `prefers-color-scheme: dark`.)
- [x] Narrow viewports (`~768px` and `~360px`): resize the browser window → at `~768px` the Sheet
      Matrix scrolls horizontally with readable card titles; at `~360px` the local host stacks the
      explorer above the Tasks pane, the header/filter drawer/popovers stay inside the viewport, and
      `Board settings` wraps all controls without clipping.

---

## Sign-off

- [x] All sections above pass, or every failure is written in
      [Stage 8 follow-ups](../../../../devlogs/stage8/followups.md) before the stage is tagged.
