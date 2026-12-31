---
created: 2026-12-21T15:10:00-07:00
tags: [formats, apps, polish, quick-win]
---

# Three small dark scheme fixes

Findings DK-3, DK-5 and DK-6 of [a dark scheme audit](../../stage8/phase7/reviews/a-dark-scheme-audit.md), as one task: each is one value or one rule. Second in the
order Jamie agreed on 2026-12-21, after
[the code editor's search bar](../../../../packages/formats/code/docs/tasks/unassigned/bugs/the-code-editors-search-bar-in-a-dark-scheme.md).

- **DK-3, the primary button.** White on `--spl-button-bg` `#3b8a73` is 4.14 in dark, against
  a line of 4.5. It is every primary button: Save, the dialogs' Rename, Create, Discard and
  Commit, the PDF's Open, the image editor's Apply, the inventory's Add, Add zone and Save. One
  token, in the local host's theme and the harness's. `#347d68` would give 4.91.
- **DK-5, placeholder text in Chromium.** No stylesheet sets a placeholder's colour, so Chromium
  uses its own grey: 4.11 on the dark ground. The inventory's filter and tags fields, the commit
  dialog's branch name, the md editor's link box. A placeholder colour in the shared form styles.
  Firefox passes. Safari not tried.
- **DK-6, the menu button on the chosen row.** The `⋯` on the tree's chosen row while the tree
  has the focus: 4.09.
