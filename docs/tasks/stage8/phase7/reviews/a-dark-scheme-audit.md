---
column: done
pr: 305
created: 2026-12-19T23:50:00-07:00
tags: [formats, apps, polish]
---

# A Dark Scheme Audit — 2026-12-19

> An investigation, from the seed [a dark scheme pass](../../../unassigned/seeds/dark-scheme-pass.md):
> "open every format's preview and editor, and both apps, in a dark scheme". One of stage 8's
> backlog tasks, second in the order Jamie agreed on 2026-12-19. It changes no code: this card is
> the fix list, and each fix is its own task.

Scope: the built local host at `main` `49ecd71` (no package has changed since), dark by
`prefers-color-scheme`, in Chromium 159 and Firefox 159. Every preview and editor (md, code,
sheet, xmdl, image, pdf, audio, video), the Changes view, the host's own page with its menus and
dialogs, and the inventory app. The tasks app is left out: it is stage 8's, and its own phase did
its dark pass. Context Manager is left out: it has no dark scheme.

**Corrected 2026-12-21.** Context Manager does have a dark theme: `html[data-theme='dark']` in
its `src/client/styles/_base.scss`, since 2026-07. The sentence above is wrong, and so is the
task list's "only the light values show". This audit did not open Context Manager, so whether
DK-1 and DK-2, which are in the formats' own styles, show in its dark theme is not known. It is
on the pool's seed as something to look at.

Overall: **the dark scheme holds.** The grounds, the text, the borders, the notices and the
dialogs all come from the theme's tokens, and almost all of it reads. Of about 6,000 things
measured in each browser, about 90 fall short of their line in dark. Most are the same few
things met in many states, and some are short in light too. What is the dark scheme's own comes
down to **six fixes**. One is plainly broken: **the code editor's search bar is light fields
with light text on them (DK-1)**. The others are under the line by less, or matter less.

## What was run

- **A folder of samples** with one file for each view and each state worth seeing: a markdown
  file with every block, code in five languages, a CSV, a `.sheet` with formats, a template with
  every kind of parameter, pictures (PNG, JPEG, GIF, two SVGs, a broken one), four PDFs (text,
  twelve pages, locked, not a PDF), sound, film, a file no format opens, an inventory, and
  uncommitted changes for the marks, the Changes view and the commit dialog.
- **85 states,** each opened by a script in a light and a dark page of the built host: 39 views as
  they open, and 46 after something is done (a menu opened, a dialog, text selected, a search,
  a completion list, a cell being edited, the crop and resize panels, a wrong password, the banner
  for a file changed on disk, the question on leaving unsaved edits).
- **In each state, every piece of text, every control's edge, every placeholder and every icon
  was measured:** its colour against the ground behind it, as the browser computed them, by the
  WCAG contrast formula. The line is 4.5 to 1 for text, and 3 to 1 for large text, an icon and a
  control's edge. Each state was also photographed. Every dark photograph from Chromium was read
  by eye, and eight of Firefox's, whose measurements matched Chromium's.
- **What the measure cannot see was measured by hand:** a ground that is a gradient or a picture
  (the search bar's buttons), and anything shown only under the pointer.

Not checked: Safari. Context Manager. The tasks app. The harness, which has its own theme file.
What the browser draws itself and a script cannot photograph: an open `<select>`'s list, a date
field's calendar, the film player's menu. Vim's visual mode, which the script did not get to
show. Printing. A forced-colours or high-contrast setting.

## The fix list

Contrast is given as dark, then light in brackets. Both browsers measured the same but where
said.

### DK-1 — code: the search bar and "go to line" are unreadable (High)

Ctrl+F in the code editor, and so in the sheet's and the template's raw text where they are a
`<code-editor>`. The bar's ground is the theme's, but its fields and buttons keep CodeMirror's
light look while their text takes the theme's light colour:

| What                                           | Dark         | Light        |
| ---------------------------------------------- | ------------ | ------------ |
| The search and replace fields, what is typed   | 1.18         | 14.76        |
| The buttons (next, previous, all, replace, go) | 1.04 to 1.19 | 10.5 or more |
| The search field's placeholder (Firefox)       | 1.1          | passes       |

The word being searched for cannot be read as it is typed. `theme.ts` gives `.cm-panels` a
ground and a colour and says nothing of `.cm-textfield` or `.cm-button`, so CodeMirror's own
light rules apply.

### DK-2 — shared: white text on the blue accent (Medium)

`--spl-primary-blue` is `#58a6ff` in dark, a light blue made to be read _as_ text on a dark
ground. Three places use it as a ground under white text:

| What                                                   | Dark | Light |
| ------------------------------------------------------ | ---- | ----- |
| md editor: a pressed toolbar button (bold, italic, …)  | 2.53 | 5.19  |
| md editor: the same with the pointer on it (`#79c0ff`) | 1.95 | 7.68  |
| md editor: the link box's Add button                   | 2.53 | 5.19  |
| code editor: the chosen row of a completion list       | 2.53 | 5.19  |

The completion row's white is written into `theme.ts`; the md editor's is `--spl-button-text`.
A dark text on this blue would be 7.49.

A neighbour, low in both schemes: **the chosen match of a search** is drawn on `--spl-focus-ring`
as a solid ground, 2.14 in dark and 2.84 in light under plain text, and lower under some of the
code's colours. The theme file's own fallback for it is a translucent blue; the local host's
token is solid.

### DK-3 — shared: the primary button (Medium)

White on `--spl-button-bg` `#3b8a73`: **4.14** (6.22 in light), against a line of 4.5. It is
every primary button: Save, the dialogs' Rename, Create, Discard and Commit, the PDF's Open, the
image editor's Apply, the inventory's Add, Add zone and Save, and the code editor's chosen key
map. One token. A green of `#347d68` would give 4.91 with white.

### DK-4 — image, md: a picture drawn in dark ink on nothing (Medium)

A transparent picture is shown on the page's ground. `ink.svg`, black lines and black text with
no ground of its own, is **1.11** against the dark ground (21 in light): in the image preview
it cannot be seen. The same follows for the image editor, whose chequer is two dark tones, and
for a picture inside a markdown document; that is read from their styles, not tried with this
picture. Diagrams and signatures are the usual case. This one is a design choice before it is a
fix: a light plate behind a transparent picture, a chequer
that has a light tone in both schemes, or leave it.

### DK-5 — shared: placeholder text in Chromium (Low)

No stylesheet sets a placeholder's colour, so Chromium uses its own grey, `#757575`: **4.11** on
the dark ground (4.61 in light). The inventory's filter and tags
fields, the commit dialog's branch name, the md editor's link box. Firefox draws a placeholder
from the text colour and passes. Safari not tried.

### DK-6 — host: the menu button on the chosen row (Low)

The `⋯` on the tree's chosen row while the tree has the focus: `#8b949e` on `#253730`, **4.09**
(5.33 in light).

## What reads, by format

- **md.** Preview and editor: headings, links, quotes, lists, tables, code blocks, the
  frontmatter chip and its text, the toolbar and its three menus, the raw text. The copy button
  on a code block shows under the pointer at 6.15. But for DK-2 and DK-4.
- **code.** Preview, editor and Changes view in five languages: every token colour set by
  [the code's colours](../specs/code-colours-in-a-dark-scheme.md) passes, the selection, the
  active line, the gutter, search matches, the completion list's other rows, vim's command line.
  But for DK-1 and DK-2.
- **sheet.** Preview, editor, toolbar, both alignment menus and the value format menu, the
  active cell, a cell being edited, a CSV that cannot be read, the raw text.
- **xmdl.** Preview with its coloured tokens (6.73), the apply view with each kind of parameter,
  the notices for a template that cannot be read, the raw text.
- **image.** Preview and editor of a picture with its own ground, the crop and resize panels,
  the message for a picture that cannot be loaded. But for DK-4.
- **pdf.** The page stays white, as paper. The locked file's form and its wrong-password line.
- **audio, video.** The browser's own players follow the scheme in both browsers. The film's
  stage is dark in both schemes: `--spl-media-backdrop` is set in neither, and its fallback is
  the dark ground.
- **The host's page.** The tree, its marks and its menus, the header, the rename, new file and
  delete dialogs, the commit dialog, the changed-on-disk banner, the leave-unsaved question, the
  message for a file no format opens. But for DK-6.
- **The inventory app.** The overview, a zone that cannot be read, a zone's table, the add form
  and its further fields, the edit dialog, "needs attention".

The theme file sets all 48 of its light properties in dark too. Sixteen properties the formats
read are set in neither scheme (the sheet's eleven, the template's four and the film's
backdrop). The sheet's and the template's each fall back to a shared one that is set, so they
follow the scheme.

## In both schemes, so not the dark scheme's doing

Seen by the same measure, low in light as well. Listed so they are not lost; none is a dark fix.

- **The edges of fields.** A text field's border against the page: 1.55 in dark, 1.61 in light,
  against a line of 3. The template's parameter fields and the raw text areas: 1.24 and 1.16. A
  field marked wrong, the inventory's: 2.05 and 1.93. The fields are found by their labels and
  their grounds more than their edges.
- **The fold mark** in the code editor, the `…` of a folded block: `#888888` on `#eeeeee`, 3.06
  in both, CodeMirror's own. In dark it is a bright chip.
- **A horizontal rule** in markdown: 1.24 in dark, 1.16 in light.
- **Disabled controls** are under the line in both and are exempt from it: Save while there is
  nothing to save (2.18 and 2.82), the image editor's Undo, a sheet toolbar button.
- **Only in light:** the tree's and the header's small icons, `#999999` on white, 2.85 (3.84 in
  dark); and CodeMirror's own colour for a regular expression, `#ee4400`, 3.84.

## Seen on the way, not looked into

- The template's apply view has no left margin on its title and version lines.
- A focused field in the template's apply view takes the browser's own focus ring, white in dark,
  where other fields take the theme's blue.
- The markdown preview does not colour the code in a fenced block.

## Task list

For Jamie to rule on and order. None is built here, and none needs a change in Context Manager:
the shared styles they touch reach it at its next pin, where only the light values show.

**Ruled 2026-12-21 (Jamie).** The order: DK-1, then DK-3 with DK-5 and DK-6 as one task, then
DK-2, then DK-4. DK-4: a chequer in the image preview and editor; a picture in a markdown
document is left to sit on the page's ground, as its author may have meant. The edges of fields
are left: he has not noticed them. The fixes are seeds in the pool, where he looks for tasks:
[the search bar](../../../../../packages/formats/code/docs/tasks/unassigned/bugs/the-code-editors-search-bar-in-a-dark-scheme.md),
[three small fixes](../../../unassigned/tweaks/three-small-dark-scheme-fixes.md),
[text on the accent](../../../unassigned/bugs/text-on-the-accent-in-a-dark-scheme.md) and
[a chequer behind a transparent picture](../../../../../packages/formats/image/docs/tasks/unassigned/tweaks/a-chequer-behind-a-transparent-picture.md).
The boxes below stay as they were on 2026-12-19.

- [ ] **DK-1:** the search bar's fields and buttons from the theme's tokens. One file.
- [ ] **DK-3:** one token's value, in the local host's theme and the harness's.
- [ ] **DK-2:** a rule for text on the accent. Either the accent darkens where it is a ground, or
      the text on it is dark in the dark scheme. The chosen search match with it.
- [ ] **DK-5:** a placeholder colour in the shared form styles.
- [ ] **DK-6:** the row's menu button.
- [ ] **DK-4:** Jamie's choice first, then the build.
- [ ] **The edges of fields,** if wanted: a pass of its own, in both schemes.
