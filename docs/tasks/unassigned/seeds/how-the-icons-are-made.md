---
created: 2026-11-21T14:30:00-07:00
tags: [common, dev-tooling, code]
---

# How the icons are made

`<spl-icon>` (`packages/components/spl-icon`) draws each icon as a CSS mask: one rule per name
in `icon.scss`, holding the icon's SVG as a data URL, twice (`mask-image` and
`-webkit-mask-image`), coloured by `currentColor`. It was chosen for convenience. Jamie,
2026-11-21, on adding `undo` and `redo`: as the icons keep coming, review the method, and
consider another (a sprite sheet, a font, and so on).

Where it stands: 36 icons and about 23 kB of stylesheet, all of it shipped to every page that
loads the element, whichever icons the page uses. Each new icon adds about 600 bytes, and its
path is written out twice.

What a review would weigh (the claude agent's list, not Jamie's):

- **CSS masks, as now.** No request, no markup, colour by `currentColor`, one element for every
  host. Every icon ships to everyone, an icon cannot have two colours, and a path is edited
  inside a URL-encoded string.
- **An SVG sprite sheet** (`<use href="…#name">`). One cached file, real SVG a designer can
  open, more than one colour possible. An external sheet does not cross a shadow root's styles
  the same way and needs a URL every host can serve, which a package of plain files has not
  needed so far; an inline sheet has to be put on each page.
- **Inline SVG from a module per icon.** Only the icons a page imports are shipped, and the
  build can check a name exists. The element becomes a renderer of markup, and hosts that set
  `icon-name` from data lose the tree-shaking.
- **An icon font.** One file and text-like sizing. Poorer for accessibility and alignment, a
  build step to make the font, and the one most projects have moved away from.

Also worth settling in the same pass: where the paths come from and under what licence (they
are Material Design's), a check that the README's list, the harness's list and the stylesheet
name the same icons, and whether Context Manager's own icons outside this element join it.

**Looked into on 2026-12-20**, the spike
[how the icons are made](../../stage8/phase7/spikes/how-the-icons-are-made.md): keep the masks;
share one stylesheet between the elements (a quarter to a half of the time to make 1,000 icons);
write each icon once; a test that the three lists agree. A sprite written into the page cannot
be reached from the element's shadow root. For Jamie to rule: where the paths came from and
their licence. Nothing is built.

## What is left to build (2026-12-21)

Jamie ruled on the licence the same day the stage closed: "to be safe, add the license, use some
vague 'some' to cover". He has not tracked where each icon came from, and some were drawn by an
agent. The notice and a copy of Apache 2.0 are in the package
([#351](https://github.com/stillpointlab/surfaces/pull/351)).

The spike's tasks, which were on its card alone. Each is a small pull request:

1. **One stylesheet for every `<spl-icon>`.** The element makes one `CSSStyleSheet` the first
   time it is built and every shadow root adopts it. No change to the markup or the look, so
   Context Manager's pin moves with nothing to do.
2. **Each icon written once**, as a custom property both mask properties read, so a path is
   edited in one place.
3. **A test that the three lists are one**: the names in the stylesheet, the README's table and
   the harness's fixtures.
4. **Which icons are Material's.** Not traced: `close` is, character for character, and that is
   all that was compared. Task 3 walks every icon, so the tracing can ride with it, and the
   notice can then name them.

The other icon cards: [icons that are not buttons](icons-that-are-not-buttons.md), whose rest is
the tasks app's two tags, the check-in dialog's spinner and Context Manager's call sites (a seed
in its pool, `icons-that-are-pictures`).
