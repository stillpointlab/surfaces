---
column: done
pr: 339
created: 2026-12-20T03:01:00-07:00
tags: [formats, host-contract, code]
---

# Spec: the diff's whitespace handling in one place

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19, where it waits on
the modes' names. From the seed
[the diff's whitespace handling lives in one place](../seeds/diff-whitespace-in-one-place.md).
Not built. It asks Jamie four things, each with the answer it recommends. Context Manager's side
follows later and is not part of it._

_Stage 8, phase 8. Jamie answered the four questions on 2026-12-20 and it is built in
[#339](https://github.com/stillpointlab/surfaces/pull/339): see "Jamie's answers" and "As built"._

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

## Jamie's answers (2026-12-20)

1. **The names:** the recommended ones "sound fine": `compare`, `ignore` and `show`.
2. **Wrap and collapse come along:** yes.
3. **The note's words:** "in each host, but perhaps there is a default that is overridable". So
   the entry carries default words, and a host gives its own for the ones it says differently.
   This changes the requirement above, which had the package answer what differs and no words.
4. **The two counts:** "fine to defer as long as we don't lose it". The seed this spec came from
   is built and leaves the pool, so the counts have a seed of their own:
   [the diff's two counts](../../../../../packages/formats/code/docs/tasks/unassigned/seeds/the-diffs-two-counts.md).

The questions as they were asked:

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

- [x] The new entry builds, and importing it loads no CodeMirror (2.3 KB built, and the entries
      test holds it).
- [x] `diffAttributes` gives the same four attributes Context Manager's `applyDiffPrefs` sets,
      for each of its twelve combinations, under the new names.
- [x] `whitespaceDifference`: the same text, endings alone, whitespace alone, both, mixed
      endings, a text of one line, and a real change beside different endings.
- [x] The local host's Changes view says the same words as before in each of those cases, and
      keeps its choice across a reload.
- [x] `diff-whitespace.ts` in the local host is gone or is words alone.
- [x] Chromium and Firefox. Safari: Jamie's.

## As built (2026-12-20, [#339](https://github.com/stillpointlab/surfaces/pull/339))

- **`diffAttributes` gives `wrap` and `collapse-unchanged` only where the option is given.** The
  two whitespace attributes are always there. A host that sets neither option, as the local host
  does, leaves the element's defaults alone, and setting `collapse-unchanged` where it was unset
  would have rebuilt the view for nothing.
- **The words (answer 3).** `whitespaceNote(difference, words?)` and `DIFF_NOTE_WORDS` are in
  the entry. The defaults name the sides as the element lays them out, "on the left" and "on the
  right". The local host gives all three of its own, so its sentences are the ones they were.
- **`whitespaceDifference` names the sides `left` and `right`**, as `<code-diff>`'s `setContents`
  does, where the local host's code said `head` and `file`.
- **The local host's `diff-whitespace.ts` is its words alone**: one function, `changesNote`.
- **Context Manager** moves to the entry in the pull request of its next pin: `applyDiffPrefs`
  becomes one call, its stored `normal` and `visual` are read once as `compare` and `show`, and it
  gains the note.
- **Found on the way and not this change's:** in Firefox a second Changes view opened 0.3 seconds
  after the first lands on the preview. The host without this change does the same. Its seed:
  [a second Changes view opened at once lands on the preview](../../../unassigned/bugs/a-second-changes-view-opened-at-once-lands-on-the-preview.md).
- Walked in the built local host, Chromium and Firefox. Safari not tried.
