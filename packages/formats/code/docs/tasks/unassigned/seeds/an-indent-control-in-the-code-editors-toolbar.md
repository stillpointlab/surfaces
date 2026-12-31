---
created: 2026-12-21T13:10:00-07:00
tags: [formats, polish, quick-win]
---

# An indent control in the code editor's toolbar

Jamie, 2026-12-20, answering
[tabs or spaces in the code editor](../../../../../../../docs/tasks/stage8/phase8/specs/tabs-or-spaces-in-the-code-editor.md):
"no toolbar control for now". The spec called a control "a second small task", and this card is
that task, kept so it is not lost.

## What is there

The editor reads a file's own indentation, and a file with none takes a default by its name
([#340](https://github.com/stillpointlab/surfaces/pull/340)). A host may set the default with
`indent-default` or fix the unit with `indent`. Nothing on the page shows which unit the editor
chose, and a person cannot change it.

## What the spec suggested

Beside the keyboard mode in the toolbar, a small menu that reads "Tabs" or "Spaces: 2" and
changes the unit for the open file.

## Open

- Whether the choice is kept: for the session, for the file, or not at all.
- Whether it only changes what Tab types, or also offers to convert the file. Converting was a
  non-goal of the spec.
- Whether a host that fixed the unit with `indent` hides the control.
