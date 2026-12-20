---
column: todo
created: 2026-12-20T02:57:00-07:00
tags: [formats, feature, code]
---

# Spec: tabs or spaces in the code editor

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19, where it waits on
one call of his. From the seed [tab/space option](../../../unassigned/seeds/tab-space-option.md).
Not built. It asks Jamie two things, each with the answer it recommends._

_Stage 8, phase 8 (Jamie, 2026-12-20): to be built before the stage closes, once its questions are
answered._

## High-level goal

The seed, from August, asks that a person can "insert spaces instead of tabs as an option". The
editor has changed under it. Today it never inserts a tab: Tab indents the line by two spaces,
in every file. So the option the seed asks for is the only behaviour there is, and what is
missing is the other half. A file that is indented with tabs gets spaces mixed into it.

After this, the editor indents a file the way the file is already indented.

## What the editor does today

Tried on 2026-12-20 at `5125d12`, in the package's test DOM (`␠` a space, `⇥` a tab):

| The text, and the key                          | What is written            |
| ---------------------------------------------- | -------------------------- |
| `const value = 1;`, Tab                        | `␠␠const value = 1;`       |
| `a,b` with the caret after the comma, Tab      | `␠␠a,b`: the line indents  |
| `⇥foo()` in a Go file, Tab                     | `␠␠⇥foo()`                 |
| `⇥foo()`, Shift+Tab                            | `␠␠foo()`: the tab is gone |
| `⇥foo()` in a Go file, Enter at the line's end | the new line starts `␠␠`   |

The cause is one setting that is not made. Tab is CodeMirror's `indentWithTab`
(`packages/formats/code/src/editor/normal-keymap.ts`), which indents by the editor's indent
unit, and the unit is left at CodeMirror's default of two spaces. Nothing reads the file.

So a Go file, a Makefile or a tab-separated file (the last two open here as plain text, the
code format being the local host's fallback) cannot be edited in its own style, and a Makefile's
recipe line, which must start with a tab, cannot be typed at all.

## Technical requirement

- **The unit is read from the text.** When content is set, the editor looks at the lines that
  are indented. If most start with a tab, the unit is a tab. If they start with spaces, the unit
  is the smallest indent found (2, 4 or 8). With no indented line, the unit is the default.
- **The default is two spaces**, as now, with one exception: a file that is written with tabs
  by rule (a Go file, and a file named `Makefile`, which has no language here and opens as plain
  text) defaults to a tab. The list lives beside the language table in `src/format.ts`.
- It is set as CodeMirror's `indentUnit`, in a compartment, so `setContent` with another file
  can change it. Tab, Shift+Tab and Enter then all follow it: that is CodeMirror's own
  behaviour, and nothing else is written.
- **A host may say.** An `indent` attribute on `<code-editor>`: `auto` (the default, as above),
  `tab`, `2`, `4` or `8`. `getIndent()` answers what is in force, for a host that shows it.
- Tab still indents the line, wherever the caret is. See the second question.
- The preview and the diff do not indent and are not touched. A tab is drawn four columns wide
  in all three, as now.

## Questions for Jamie

1. **Is there a control, and where?** Recommended: **none in the editor's toolbar for now.**
   The file decides, and the attribute is there for a host. The toolbar today holds the keyboard
   mode alone, and an indent control that is right without being touched is one a person rarely
   needs. If you want one, the place is beside the keyboard mode, a small menu reading "Tabs" or
   "Spaces: 2", and it is a second small task.
2. **Should Tab type a tab when the caret is in the middle of a line?** Recommended: **yes,
   when the unit is a tab** (CodeMirror's `insertTab`: a tab at the caret, or an indent when
   text is selected), and no change when the unit is spaces. It is what makes a tab-separated
   line editable. The cost is that Tab then does two things depending on the file.

## Non-goals

- Converting a file from one style to the other.
- The tab's drawn width as a setting.
- Vim mode's own settings (`shiftwidth`, `expandtab`). Whether the Vim extension follows
  `indentUnit` was not checked.
- An `.editorconfig`. A host could read one and set the attribute.

## Acceptance / completion checklist

- [ ] The five rows of the table above, with the tab-indented rows now written with tabs.
- [ ] A file of 4-space indents: Tab adds four, Shift+Tab takes four.
- [ ] A new, empty Go file indents with a tab; a new, empty TypeScript file with two spaces.
- [ ] `setContent` with a file of another style changes the unit; an edit does not.
- [ ] The attribute overrides the file, and `getIndent()` answers.
- [ ] The save-keeps-the-file cases for the code editor still pass.
- [ ] Chromium and Firefox in the harness. Safari: Jamie's.
