---
column: done
pr: 311
created: 2026-12-20T00:41:00-07:00
tags: [components, accessibility, polish]
---

# Spec: an icon that is a picture, not a button

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19. A slice of the seed
[icons that are not buttons](../../../unassigned/seeds/icons-that-are-not-buttons.md): the
element's part, and the call sites outside the tasks app and the check-in dialog._

## High-level goal

`<spl-icon>` always rendered `role="button"` and a tab stop. An icon inside a real button was a
second tab stop, announced as a button with no name. In the local host, Tab went from the Undo
button to the Undo icon, then to the Redo icon inside a disabled Redo button, and only then to
the tree.

## Related context

- The element: `packages/components/spl-icon/src/spl-icon.ts`, `icon.scss`.
- The call sites in this repository: nine tags, every one an icon inside a button, a link or a
  row that carries the name. Five had `aria-hidden="true" inert` on them, which takes the tab
  stop away in a browser that knows `inert`. Four had `aria-hidden="true"` alone, which does not:
  Undo, Redo and the two spinners.

## Technical requirement

- **A `decorative` attribute on `<spl-icon>`.** Present: no role, no tab stop, no name, hidden
  from a screen reader, and a click passes to what holds the icon. Absent: a button, as before.
  It can be set and removed at any time, and the element's nodes stay the same ones.
- **The default stays a button.** Context Manager's call sites rely on it, and its pin moves
  without a change there.
- **Six tags use it**: the local host's Undo, Redo, the commit button's spinner, an app's icon in
  the explorer's list and in the tree, and the inventory app's back arrow.

## Calls made in the build, for Jamie to confirm or change

- **An attribute, with the button as the default**, not the other way round. The seed offers
  both. "No role unless the host asks" is the better default for a new element, and it would
  break every Context Manager call site that is a button until each is changed.
- **The word `decorative`**, from the seed.
- **No third kind**: a picture with a name (`role="img"`). No call site wants one today.

## Out of scope, and waiting

- **The tasks app's two tags** (the back arrow and the board's icon, `tasks-app.ts`) keep
  `aria-hidden="true" inert`. That package is stage 8's.
- **The check-in dialog's spinner** (`checkin-review.ts`) keeps `aria-hidden="true"`, and so,
  by the same reading, its tab stop (not tried in a browser). Stage 8's specs name that
  component. The spinner shows only while a check-in runs.
- **Context Manager's call sites**, 48 tags in 20 files. Each needs a look: which are buttons,
  and which are pictures. A seed in that repository's pool (`icons-that-are-pictures`), written
  with its pin of this change ([context-manager#1413](https://github.com/stillpointlab/context-manager/pull/1413)).

## Tried

- The element's tests, and a case in the tests of each call site.
- By script on the built local host, Chromium 159 and Firefox 159: Tab from the top of the page,
  14 presses. Before, the icons were 2 of the first 3 stops; after, none. A click on the Undo
  icon's own pixels still undoes. The explorer's header is the same picture before and after,
  pixel for pixel.
- Safari not tried. A screen reader not tried: what it is told was read from the page's
  attributes.
