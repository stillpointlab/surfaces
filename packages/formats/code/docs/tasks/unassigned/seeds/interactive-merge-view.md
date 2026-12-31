---
created: 2026-12-22T16:04:00-07:00
tags: [formats, code, feature, apps]
---

# Interactive merge view in `surfaces` (`@codemirror/merge`)

During the Stage 9 Git integration spike
([git-pr-amendment-flow](../../../../../../../docs/tasks/stage9/phase1/spikes/git-pr-amendment-flow.md)), we confirmed that
`@stillpointlab/code-format` (`packages/formats/code/src/diff/code-diff.ts`) already bundles
`@codemirror/merge` (`^6.12.2`) `MergeView` — currently configured read-only for `<code-diff>`.

`@codemirror/merge`'s `MergeView` natively supports interactive chunk-level merge controls
(`revertControls: 'a-to-b' | 'b-to-a'`) and an editable target pane with zero new dependencies.

## Idea

- Expose an interactive merge surface (e.g. `<code-merge>` or an editable/revert-controls mode on
  `<code-diff>`) through `@stillpointlab/code-format`'s public API so any host or app can offer
  hunk-by-hunk conflict resolution.
- **Tasks app integration note:** Stage 9 intentionally ships coarse conflict resolution
  (**`Take PR`**, **`Take mine`**, **`Cancel`** over read-only `<code-diff>`) to avoid
  side-tracking into a merge editor. Once this merge view exists in `surfaces`, the Tasks app's
  diverged-PR conflict strip can upgrade cleanly to let the user pull individual hunks from an
  agent's PR commit into their local card draft before pushing.
