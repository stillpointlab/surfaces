---
column: done
pr: 317
created: 2026-12-20T01:44:00-07:00
tags: [common, dev-tooling, spike]
---

# How the icons are made

A spike, from the seed
[how the icons are made](../../../unassigned/seeds/how-the-icons-are-made.md). It wrote no product
code: a scratch page with five ways of drawing the same 36 icons as custom elements, run in
Chromium 159 and Firefox 159 by a Playwright driver. Safari was not tried.

## Question

`<spl-icon>` draws each icon as a CSS mask, one rule a name, the icon's SVG in a data URL written
twice. Jamie, 2026-11-21: as the icons keep coming, review the method, and consider another (a
sprite sheet, a font, and so on).

## The short answer

- **Keep the masks. Change how the stylesheet reaches each element.** The cost of the method
  today is not what is downloaded. It is that every `<spl-icon>` builds its own `<style>` from
  the whole 22 kB sheet. One sheet that every element adopts draws the same pictures and makes
  1,000 icons in a quarter to a half of the time.
- **Write each icon once.** The data URL in a custom property that both mask properties read
  takes the sheet from 22.0 kB to 12.0 kB as written. Compressed it saves little (3.2 kB to
  2.9 kB), so this is for the person editing a path, not for the network.
- **A sprite sheet is not worth its cost here.** A sheet written into the page cannot be reached
  from inside the element's shadow root, in either browser. A sheet in a file can, and then every
  host must serve that file at an address the element knows.
- **An icon's own SVG in the element is the one real alternative**, and the only one that gives
  two colours in one icon. It is no smaller and no faster than masks with a shared sheet, so
  there is no reason to move until an icon needs a second colour.
- **Two things to settle whatever the method:** nothing says where the paths came from or under
  what licence, and nothing but hand-editing keeps the README's list, the harness's and the
  stylesheet's the same.

## Findings

### 1. What is shipped, and what each way would weigh

36 icons. 34 are one `<path>` in a 24 × 24 box; `more-horizontal` is three circles and `spinner`
a stroked circle, so "a table of paths" would need those two redrawn or the table to hold markup.

| What                                              | As written | gzip  | brotli |
| ------------------------------------------------- | ---------- | ----- | ------ |
| The stylesheet as shipped                         | 21,980     | 3,215 | 2,770  |
| of which the rules that are not icons             | 1,664      | 458   | 353    |
| Masks, each icon written once (a custom property) | 12,011     | 2,949 | 2,544  |
| A module of the icons' paths alone                | 5,638      | 2,321 | 2,083  |
| One sprite sheet of SVG symbols                   | 7,291      | 2,398 | 2,141  |
| The five icons this repository uses, as paths     | 829        | 467   | 427    |

Bytes. The seed's "each path is written out twice" costs 10 kB as written and under 300 bytes
once compressed: a compressor sees the repeat.

This repository's own pages use five of the 36 (`spinner`, `back-arrow`, `undo`, `redo`, `task`),
in nine tags. Context Manager has about 36 call sites (the seed's count; not looked at here).
Shipping only the icons a page uses would save this repository's pages about 2.3 kB compressed.

### 2. What it costs to make icons, by the way they are made

The time to create N elements, put them in the page and lay them out, the middle of seven runs,
in milliseconds:

| Way                                               | Chromium 100 | 1,000 | 5,000 | Firefox 100 | 1,000 | 5,000 |
| ------------------------------------------------- | ------------ | ----- | ----- | ----------- | ----- | ----- |
| A. As shipped: a `<style>` of every icon, in each | 32           | 65    | 315   | 13          | 50    | 258   |
| B. The same rules, one sheet every element adopts | 10           | 16    | 149   | 13          | 22    | 101   |
| C. The icon's own SVG in the element              | 13           | 21    | 95    | 21          | 38    | 165   |
| D. `<use>` of a sprite file                       | 23           | 34    | 191   | 25          | 48    | 238   |

- B is A with one line changed in the element: `shadow.adoptedStyleSheets = [sheet]` in place of
  a `<style>` whose text is set each time. It draws the same pictures (the two rows of 36 differ
  by under 100 pixels of 60,800, the spinner having turned).
- C and D draw the same shapes as A to within anti-aliasing (about 200 pixels of 60,800).
- D paints slowly in Chromium at scale: 5,000 took 768 ms to the next frame, against 134 to 184
  for B and C.
- Headless, and measured while two other browser runs were going on this machine. The order of
  the ways held across the seven runs of each; the figures are not to be read closer than that.

### 3. A sprite written into the page does not reach the element

`<use href="#name">` inside the element's shadow root, pointing at a `<symbol>` in the page's own
document, drew nothing in Chromium and nothing in Firefox: a fragment address is looked up in the
shadow root's own tree. So a sprite is either copied into every element (which is C, slower) or a
file. A file works in both browsers (D) and needs an address every host serves (not tried under the
local host's page policy). No package of plain elements has needed
a host to serve a file for it yet; the format workers do, by a rule the hosts' builds follow, and
an SVG fetched by `<use>` is not something those builds follow.

### 4. An icon font

Not tried. It is one more file a host must serve, as the sprite is, with a build step to make
it, one colour as the masks have, and a screen reader meets its private-use characters unless
each is hidden. Nothing it offers is missing from the masks.

### 5. The lists agree today, by hand

The stylesheet, the README and the harness's fixtures each name the same 36 icons. No check says
so: a new icon is added in three places by whoever remembers.

### 6. Where the paths came from

The seed says they are Material Design's. Nothing in the package says so: no note in the
stylesheet, the README or the package, whose licence field is MIT. Material's icons are under
Apache 2.0, which asks that a copy of the licence and its notices travel with them. Which icons are Material's, and whether
any was drawn here or taken from elsewhere, was not traced.

## Recommendation

Three small tasks, each a pull request, and one thing for Jamie to rule.

1. **One sheet for every `<spl-icon>`** (B). The element makes one `CSSStyleSheet` the first time
   it is built and every shadow root adopts it. No change to the markup, the attributes or the
   look, so Context Manager's pin moves with nothing to do. A browser with no constructable
   sheets keeps the `<style>`. Chromium and Firefox have them; Safari from 16.4, and what this
   repository takes as its oldest Safari was not looked up.
2. **Each icon written once**, as a custom property both mask properties read, so a path is
   edited in one place.
3. **A test that the three lists are one**: the names in the stylesheet, the README's table and
   the harness's fixtures.
4. **For Jamie: the icons' origin and licence.** If they are Material's, the package wants the
   Apache notice beside its own. If some are not, which.

**Ruled 2026-12-21 (Jamie):** add the notice, worded as "some". He has not tracked where each
icon came from. Built in [#351](https://github.com/stillpointlab/surfaces/pull/351). Tasks 1 to
3, and the tracing, are on the pool's seed,
[how the icons are made](../../../unassigned/seeds/how-the-icons-are-made.md).

Left as it is: the method. Masks give no request, no markup, one element for every host and
`currentColor`. The day an icon wants two colours, its own SVG in the element (C) is the way,
and it can sit beside the masks for that icon alone.

Not weighed here: whether Context Manager's icons outside this element join it. That is a task
in its repository.

## References

- `packages/components/spl-icon/src/spl-icon.ts`, `icon.scss`, `README.md`.
- The scratch page and its driver are not kept in the repository: `bench.html` (five elements,
  `icon-a` to `icon-e`), `bench.mjs` and `facts.mjs`, under `~/.cache/claude-scratch/icon-spike`
  on the machine the spike ran on.
