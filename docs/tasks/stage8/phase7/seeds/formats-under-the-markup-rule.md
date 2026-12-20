---
column: in-progress
pr: 313
created: 2026-11-10T12:47:26-07:00
tags: [formats, code]
---

# The formats under the markup rule

The `innerHTML` lint rule covers components and app elements, not the formats. Eleven of their
element modules set markup directly (md's editor, toolbar, icon and preview; code's editor, preview
and diff; xmdl's editor and preview; sheet's editor; image's preview), mostly static scaffolding
around an engine. A pass moves them onto `html` and `render` and widens the rule to
`packages/formats`. From the stage 2 follow-ups (2026-11-08).

## Built

**2026-12-20**, as one of stage 8's small backlog tasks (on the list Jamie agreed on 2026-12-19).

- **The rule covers `packages/formats/*/src`** (`eslint.config.ts`), tests apart, as it covers
  components, app elements and a host's page.
- **Eighteen places in nine modules** now set markup with `render(target, html…)`: the
  scaffolds of code's editor, preview and diff, md's editor and preview, and image's preview;
  code's and md's toolbars and md's raw-view toolbar; md's icon; the sheet editor's toolbar icons
  and menus.
- **xmdl's editor and preview** emptied their root with `innerHTML = ''`, which is now
  `replaceChildren()`.
- **A stylesheet is set as text**, not as markup: each scaffold renders an empty `<style>` and
  sets its `textContent`, as `html.ts` asks.
- **Icons are markup the template built.** md's icon table and the sheet editor's icon functions
  hold `html` literals, so no string of markup is passed about.
- **One line is let through by name**, with its reason beside it: `<md-preview>` sets its
  renderer's answer (`md-preview.ts`). That markup is the host's, sanitized by the renderer the
  host injects, and cannot be built by `html`.

Two small things changed with it:

- **The image preview's own escaping is gone** (`escapeAttribute`). `html` escapes the address
  and the alternative text. It escapes `'` as well, which changes no attribute's value.
- **An icon name an object carries by default draws nothing.** `<md-icon icon-name="constructor">`
  drew the text of a function, since the name was looked up in a plain object. Both icon tables
  are now read by own keys. No caller passes such a name.

How it was checked:

- **The markup is the same, byte for byte.** A throwaway test mounted every element in 119
  states (loading, ready, read-only, raw view, every popover and menu open, a menu item chosen,
  frontmatter as a panel, a failed image, hostile names) and wrote each shadow root's markup
  before and after: none differs.
- The formats' own tests, 5,252 in the whole suite, and a new test for `<md-icon>`.
- By script on the built local host in Chromium 159 and Firefox 159, 12 checks in each: every
  format's element drawn with its stylesheet applied, every toolbar icon with a size, the code
  editor's keyboard-mode toolbar redrawn in place after a switch, a sheet menu opened, an image
  shown. Safari not tried.

Known and left:

- **`<md-preview>`'s default renderer does not sanitize.** It is for the dev harness, and says
  so. A host that forgets to inject one shows raw markup. Not new, and not this task's.
- The pdf, audio and video formats set no markup and needed no change.
