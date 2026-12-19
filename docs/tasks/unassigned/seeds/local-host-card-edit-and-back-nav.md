---
created: 2026-12-19T15:05:00-07:00
tags: [apps, polish, host-contract]
---

# Edit and Back navigation when opening an app card in local host

From Jamie's Stage 8 Phase 4 feel check (2026-12-19, PR #287): double-clicking a task card in the
local host opens its Markdown preview, but offers no **Edit** button and no in-page way to return
to the Tasks board other than browser Back (or clicking the app row in the explorer sidebar).

What happens today (`packages/hosts/local/src/client/`):

- **`open-card` (`apps/app-pane.ts`):** When `<spl-tasks-app>` dispatches `open-card` with a card
  `path`, `AppPane` calls `navigate(formatAddress({ view: 'preview', path }))`.
- **Locked app region (`page.ts` + `pane.ts`):** An app instance's folder is locked by default so
  raw file edits cannot break structural files (`tasks.yaml`, `order.yaml`, folder renames/deletes).
  Because `FilePane` checks `lockedBy(path)` across the whole app region, every card `.md` file
  opens read-only with the locked notice (_"Show the app's files to edit it here"_) and no Edit
  switch.
- **Return navigation (`pane.ts`):** `FilePane`'s header shows only the file path and view switch
  (`Preview` / `Changes`), with no `"← Back to Tasks"` breadcrumb or return action when opened from
  an app.

What a spec would have to settle:

- **Return to app:** Showing a `"← Back to <App>"` button in `FilePane` (returning to the exact
  app URL / stage / backlog / filter state you came from) when a file was opened via `open-card` or
  belongs to an app instance.
- **Editing card prose while locked:** Whether an app's lock should distinguish structural files
  (manifest, order files, renames/deletes) from editable card `.md` bodies — or whether `FilePane`'s
  locked banner should offer a direct action (e.g. unlock / edit card body) rather than making the
  user hunt for "Show files" on the sidebar row.
- **Frontmatter guardrails:** If editing a card `.md` body is allowed directly from the board while
  locked, whether raw frontmatter stays editable as Markdown (like Context Manager's document
  editor) or needs any extra validation on save.
