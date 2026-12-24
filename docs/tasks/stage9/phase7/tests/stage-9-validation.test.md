---
column: done
created: 2026-12-24T14:45:00-07:00
completed: 2026-12-24
tags: [apps, polish, host-contract]
---

# Stage 9 Validation (Context Manager + Local Runner)

> End-to-end validation walk for Stage 9
> ([Stage 9 brief](../../phase1/briefs/in_app_editing_and_git.md),
> [Phase 7 spec](../specs/cm-stage9-adoption-and-validation.md)), covering unlocked in-app task card
> editing, single-click expansion & pinning, 2D keyboard navigation, `?card=` URL & Back state,
> responsive `1100px` split ↔ in-place layout, PR-aware `<checkin-review>` v2, per-card quick push,
> agent PR auto-adopt & conflict resolution, and eager post-merge release across both **Context
> Manager** (`stillpointlab/context-manager#1468`) and **Local Runner** (`packages/hosts/local`).

## Setup

- [x] **Context Manager:** built `stillpointlab/context-manager` on
      `feat/stage9-phase7-cm-adoption` (`packages/surfaces` pinned to `bef0bb1`), started local
      `npm run e2e:server`, connected `stillpointlab/scratch`, and ran Playwright regression walks
      (`01-setup`, `00-refresh`, `02-enable-1A`, `03-moves-1B-1C-1D`, `04-create-1E`,
      `05-checkin-1F`, `06-release-1F`, `30-app-files-lock`) plus the dedicated Stage 9 walk
      (`e2e/walks/31-stage9-editing-and-pr-amendment.walk.ts`).
- [x] **Local Runner:** copied `docs/tasks` into a fresh scratch git repository, launched
      `node packages/hosts/local/bin/surfaces.js`, and walked Stage Matrix + `/backlog` via
      Playwright across Light/Dark `prefers-color-scheme` and `1280×900` / `960×900` viewports.

---

## 1. Single-click expansion, pinning, drag safety & 2D keyboard navigation

- [x] Single-clicking any tracked or linked card on Stage Matrix or `/backlog` expands it in place
      with full unwrapped title, 2-line body excerpt preserving headings as **bold**, compact kind
      & sync pills, tags (no file path, no footer bar), and `<spl-icon>` **Edit** and **Pin**
      buttons beside `⋯`. Legacy `.tracked-preview` modal is retired (`0` occurrences).
- [x] Pinning a card keeps it expanded when unselected and persists across full page reloads
      (`localStorage`); unpinning collapses immediately unless selected; top-bar `⋯` exposes
      **Keyboard shortcuts…** (`<modal-dialog>`) and **Unpin all cards**.
- [x] Drag-and-drop moves across columns and backlog reordering work cleanly without colliding with
      single-click selection or bottom-edge pin resize handles.
- [x] Spreadsheet-style 2D keyboard navigation (`↑`/`↓`, `Shift+↑`/`Shift+↓`, `←`/`→`, `Enter` to
      open Edit, `Escape` to close editor or clear selection) works on Stage Matrix and `/backlog`.

## 2. In-app `<md-editor>` editing & link-on-first-Save (both hosts)

- [x] **Context Manager:** opening a `tracked` card in `<spl-card-editor-pane>` calls
      `GET .../views/:instancePublicId/file` and leaves zero linked digital goods on close without
      saving (`.card-badge--tracked` remains visible).
- [x] Saving in-app runs `write-card-file` through generic `POST .../views/:instancePublicId/ops`,
      lazily links on first Save (`bySystem: true`), immediately re-projects the card & Check-in
      count, and populates the **`Changes`** (`<code-diff language="markdown">`) tab.
- [x] Generic file validation (`hostEntry.validateFile` → `validateTaskCardPath`) rejects
      `docs/tasks/unassigned/order.yaml`, `tasks.yaml`, and template files with
      `400 TASKS_INVALID_CARD_PATH`, while raw `/digital-goods/dg_...` pages and raw `PUT .../draft`
      without `scopeUnlocked` stay locked behind `409 APP_SCOPE_LOCKED`.
- [x] **Local Runner:** opening and saving a card works unlocked inside `<spl-tasks-app>` without
      clicking **Show files**, diffs against git `HEAD` in **`Changes`**, and keeps the sidebar
      explorer lock intact.

## 3. Responsive `1100px` breakpoint & `?card=` URL / browser Back

- [x] At `>= 1100px` (`1280×900`), `<spl-tasks-app>` renders side-by-side split view with the
      draggable vertical divider; in Context Manager the sticky editor pane clears the fixed `60px`
      site header (`y >= 60`).
- [x] Below `1100px` (`960×900`), layout switches automatically to full-width in-place view with
      **`← Back to Stage N`** / **`← Back to Backlog`** and hides the Stage/Phase header strip
      (`.tasks-header-section[hidden]`).
- [x] Opening a card syncs `?card=<relPath>` via `history.pushState` (no full page reload, no
      clobbering of in-place moves or refreshed state); browser Back (`popstate`) closes the inline
      editor cleanly without reloading. Direct loads and legacy redirects preserve `?card=`.

## 4. Per-card quick push (Context Manager)

- [x] Editor header advertises **`↑ Push to new PR`** / **`↑ Push to PR #N`** (`prPush: true`);
      opening the Single-Card Push dialog shows inline **`Diff ▾`** and the quiet scope note
      (`Only this card will be committed — N other uncommitted board change(s) remain local`).
- [x] Confirming pushes only that card while unrelated column moves remain dirty locally.

## 5. Mixed agent-opened PR flow: auto-adopt & conflict resolution (Context Manager)

- [x] Refresh (`GIT_TASKS_REFRESH`) discovers an open agent PR touching a task card + a non-task
      code file (`src/stage9-walk-code.txt`), cleanly auto-adopts the card update, and surfaces the
      quiet inline `.tasks-sync-notice` banner (`Synced 1 updated file from PR #N`).
- [x] When both the agent PR and local draft change, Refresh flags `prDiverged`; opening the card
      fetches `prDiverged.remoteContent` via `GET .../views/:instancePublicId/file` and renders the
      side-by-side `<code-diff>` conflict strip (`PR #N latest` vs `Your local draft`) with
      **`Take PR`**, **`Take mine`**, and **`Cancel`**.
- [x] Clicking **`Take mine`** sends a forward commit (`force: false`, `expectedHeadSha`) via
      `POST .../views/:instancePublicId/resolve-pr-conflict`, clears divergence, and leaves
      `src/stage9-walk-code.txt` byte-for-byte untouched on the agent PR branch.

## 6. Upgraded `<checkin-review>` v2 (Context Manager)

- [x] Check-in modal groups dirty files by open PR (`Open PR #N · <branch>` with `agent PR` /
      `CM PR` pill + `Not on an open PR yet`), expands inline per-row **`Diff ▾`** lazily via
      `read-card-file`, offers the dynamic destination picker (`+1 new file added to #N` vs new PR),
      and highlights diverged rows with **`Uncheck diverged`** and **`Resolve…`** /
      **`Resolve in editor…`** jumping straight to the editor conflict strip.

## 7. Eager post-merge release (Context Manager)

- [x] Merging the amended agent PR and clicking **`⟳ Refresh`** eagerly releases the linked task
      card (`dormant: true` → back to `REPO` / `Tracked in repo`) while leaving unrelated dirty
      board cards intact.

## 8. Light & Dark themes (both hosts)

- [x] Verified Light and Dark themes in Context Manager (`html[data-theme="dark"]`) and Local
      Runner (`prefers-color-scheme: dark`) across Stage Matrix, expanded cards, split `<md-editor>`
      / `<code-diff>`, `/backlog`, `<checkin-review>` v2, Single-Card Push, and conflict strip.
      Found and fixed `.tasks-header-section[hidden]` (`display: flex` overriding `[hidden]`) in
      both `tasks.scss` and `surfaces`'s `shell.scss`.

---

## Sign-off

- [x] All 8 validation sections passed across Context Manager and Local Runner.
