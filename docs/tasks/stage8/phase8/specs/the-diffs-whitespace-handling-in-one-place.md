---
column: todo
created: 2026-12-20T03:01:00-07:00
tags: [formats, host-contract, code]
---

# Spec: the diff's whitespace handling in one place

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19, where it waits on
the modes' names. From the seed
[the diff's whitespace handling lives in one place](../../../unassigned/seeds/diff-whitespace-in-one-place.md).
Not built. It asks Jamie four things, each with the answer it recommends. Context Manager's side
follows later and is not part of it._

_Stage 8, phase 8 (Jamie, 2026-12-20): to be built before the stage closes, once its questions are
answered._

## High-level goal

Two hosts mount `<code-diff>` and each wrote its own whitespace handling around it. After this
the three modes, the attributes for a mode, and what is said when two texts differ in whitespace
or in line endings alone live beside the element. The local host uses them. Context Manager can
move to them at a later pin, and gains the note it has no like of.

## Related context

- The local host: `packages/hosts/local/src/client/diff-whitespace.ts` (53 lines, no DOM): the
  type `'compare' | 'ignore' | 'show'`, `whitespaceAttributes`, `lineEndings`, `whitespaceNote`.
  Its words are in `words.ts`, and the choice is kept by `stored.ts` under
  `surfaces.diff-whitespace`.
- Context Manager, read on 2026-12-20 at `2a83d223` and not changed:
  `src/client/utils/diffView.ts` has `'ignore' | 'normal' | 'visual'`, two more preferences
  (wrap, collapse), all kept as one object under `spl.diffPrefs`, and `applyDiffPrefs`, which
  sets the element's four attributes. The diff page and the claim review use it.
- `<code-diff>` has four attributes for this: `wrap`, `show-whitespace`, `ignore-whitespace`,
  `collapse-unchanged`.
- `@stillpointlab/code-format/diff` registers the element and loads CodeMirror's merge view. A
  host works out the note before the element is there, so the shared code cannot live in that
  entry.

## Technical requirement

- **A new entry with no DOM and no CodeMirror**: `@stillpointlab/code-format/diff-options`. It
  holds:
  - `DiffWhitespace` and `DIFF_WHITESPACE`, the three modes in order;
  - `diffAttributes(options)`: the element's attributes for
    `{ whitespace, wrap?, collapseUnchanged? }`, so one call sets all four;
  - `lineEndings(text)`, as now;
  - `whitespaceDifference(left, right)`: what differs, as data and with no words:
    `null`, or `{ only: 'endings' | 'whitespace' | null, endings: { left, right } | null }`.
- **Each host keeps its own words, control and storage.** The local host's `whitespaceNote`
  becomes a few lines over `whitespaceDifference` and its `words.ts`. Its tests move with the
  functions; the words' tests stay.
- **The local host changes nothing a person sees.** Same control, same stored key, same notes.
- `<code-diff>` itself is not changed.
- The package's README documents the entry, and says the note exists because the element
  compares lines and not their endings.

## Questions for Jamie

1. **Which names do the modes take?** Recommended: **the local host's, `compare`, `ignore` and
   `show`.** Each says what the diff does with whitespace. `normal` says nothing and `visual`
   says less than `show`. Context Manager then reads its old stored `normal` and `visual` once
   and writes the new names, which is a few lines in its own pull request.
2. **Do wrap and collapse come along?** Recommended: **yes, as options of `diffAttributes`,**
   with no control added to the local host. They are attributes of the same element, and
   Context Manager's `applyDiffPrefs` is then one call.
3. **Where do the note's words live?** Recommended: **in each host.** The package answers what
   differs. The local host says "the last commit"; Context Manager would say "the published
   version" or "the other side". Shared default words would be wrong for one of them.
4. **The two counts** (lines changed in whitespace alone against lines changed otherwise, your
   idea of 2026-11-21). Recommended: **not in this task.** It needs the diff's chunks, so
   `<code-diff>` would report them, which changes that element's contract. This task changes no
   element. It stays in the seed as the next step.

## Non-goals

- Context Manager's change. It waits for a pin.
- A whitespace control in `<checkin-review>`, which stage 8's specs name. It has none today.
- Any change to what `<code-diff>` draws.

## Acceptance / completion checklist

- [ ] The new entry builds, and importing it loads no CodeMirror (the bundle's size says so).
- [ ] `diffAttributes` gives the same four attributes Context Manager's `applyDiffPrefs` sets,
      for each of its twelve combinations, under the new names.
- [ ] `whitespaceDifference`: the same text, endings alone, whitespace alone, both, mixed
      endings, a text of one line, and a real change beside different endings.
- [ ] The local host's Changes view says the same words as before in each of those cases, and
      keeps its choice across a reload.
- [ ] `diff-whitespace.ts` in the local host is gone or is words alone.
- [ ] Chromium and Firefox. Safari: Jamie's.
