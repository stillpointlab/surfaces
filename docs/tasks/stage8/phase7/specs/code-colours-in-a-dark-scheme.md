---
column: done
pr: 294
created: 2026-12-19T17:20:00-07:00
tags: [formats, polish, quick-win]
---

# Spec: the code's colours in a dark scheme

_One of stage 8's small backlog tasks, picked by Jamie on 2026-12-19. The first item of the seed
[a dark scheme pass](../../../unassigned/seeds/dark-scheme-pass.md): "the code theme first"._

## High-level goal

Code reads in a dark scheme. In the local host and the harness, a keyword, a string, a comment and
a variable's name each have a colour that stands out from a dark ground, in the code preview, the
code editor and the diff.

## Related context

- Stage 4 found it (host-page, 2026-11-14): "the code editor's highlighting is dark on dark".
- The views use CodeMirror's `defaultHighlightStyle`, drawn for a light ground. On the local
  host's dark ground (`#0d1117`) its keyword has a contrast of 1.9 to 1, a variable's definition
  2.2 and a string 2.5.
- Main files: `packages/formats/code/src/editor/highlight.ts` (new), the three elements,
  `packages/hosts/local/src/client/theme.css`, `tooling/harness/harness.css`.

## Technical requirement

- One highlight style for the editor, the preview and both sides of the diff: CodeMirror's
  default, with each of its fourteen colours under a `--spl-code-*` property and the default's
  colour as the fallback. The tags a colour is given to stay CodeMirror's
  (`defaultHighlightStyle.specs`), so no new dependency.
- A host that sets none of the properties sees what it saw before. Context Manager sets none.
- The local host and the harness set all fourteen, light (the default's values) and dark.
- A test fails when CodeMirror's default gains or changes a colour, since it would have no
  property and no dark value.

## Non-goals

- The rest of the seed: every other format's preview and editor, and both apps, in a dark
  scheme. The tasks app's is stage 8's phase 5.
- A second style, or a choice of styles.
- Bracket matching and the diff's changed-line grounds, which this does not touch.

## Acceptance / completion checklist

- [x] The light scheme's colours are the ones it had, by the computed colour of each kind of
      token in the built local host.
- [x] The dark scheme's colours each have a contrast of 6 to 1 or more against the ground.
- [x] The preview, the editor and the diff show the same colours.

## As built

Tried by script on the built local host in Chromium, light and dark, on a TypeScript file in its
Preview, its Edit view and its Changes view. Light: the computed colours are CodeMirror's own.
Dark: keyword 9.7 to 1, a definition 7.5, a type 9.1, a number 12.3, a comment 8.0, a template's
backtick 9.8, a class 12.6, a property 8.8. The dark values are in the hosts' theme files and are
a first choice: lighter colours of the default's own hues.

## Context Manager

Context Manager's dark theme sets the same fourteen values in stillpointlab/context-manager#1411.
Nothing there reads them until its pin moves past this work, and that pin is stage 8 phase 6's:
the range also carries the tasks redesign.
