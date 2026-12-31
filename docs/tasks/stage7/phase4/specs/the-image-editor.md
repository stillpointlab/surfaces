---
column: done
pr: 247
completed: 2026-12-08
created: 2026-12-06T14:30:00-07:00
tags: [formats, local-host, feature, code]
---

# Spec: the image editor

_From the [media editors brief](../../phase1/briefs/basic_media_editors.md), phase 4, and the
[spike on the image editor in the page](../../phase1/spikes/the-image-editor-in-the-page.md),
whose "Recommendation" and "Decided" this builds. One PR here, in the image format's package,
with one line in the local host. It stands on phase 3 as built:
[the bytes editor contract](../../phase3/specs/the-bytes-editor-contract.md) and
[the pane edits bytes](../../phase3/specs/the-pane-edits-bytes.md). Drafted by the claude agent
on 2026-12-06; Jamie ruled on its three questions on 2026-12-07 ("Decided", at the end)._

## High-level goal

A person opens a picture in the local host, crops it, resizes it, turns it or flips it, and
saves it: over the file where the file's kind can be written back, as a copy where it cannot.
The editor is an element that keeps the bytes editor contract, so the pane built in phase 3
drives it with no change.

## Related context

- Decided on the image spike's card: save over for JPEG, PNG and WebP; a copy as PNG for GIF,
  AVIF and BMP; one JPEG profile, 0.92; a lossless WebP stays lossless; a 16-bit PNG is a copy
  only; 100 megapixels at most, checked from the file's header; no worker yet; what a save
  drops (metadata, colour outside sRGB) is said in the README; a moving picture is not edited.
  On the brief: no new dependency, ideally; what can be saved is a list the editor reads, not a
  shape built around today's set.
- From the spike's findings, each run in Chromium and Firefox:
  - every way of reading applies a JPEG's orientation tag, so the editor starts from the
    picture as shown (3);
  - `createImageBitmap` with `resizeQuality: 'high'` is the one resize that is good in both (7);
  - a crop, a flip and a quarter turn through `drawImage` are exact moves of pixels (9);
  - a type a browser cannot write comes back as PNG with no error, and only the `Blob`'s type
    says so; the quality must be passed every time (2);
  - a canvas over the browser's limit fails without an error (6);
  - a moving picture is told by `ImageDecoder`'s `frameCount > 1`, not by its ending (1).
- Main files: `packages/formats/image/` (`src/format.ts`, `src/preview/`, `package.json`'s
  entries, `tsup.config.ts`, the README); `tooling/vitest.ts` (`browserTest`), as the PDF
  package uses it; `packages/common/src/toolbar.ts` and `pointer-drag.ts`;
  `packages/hosts/local/src/client/page.ts` (`keyIsThePage`).
- What the pane does with an editor of bytes is in the pane spec's "As built", under "For the
  image editor's builder".

## Technical requirement

### 1. The element

- `<image-editor>`, in the image package's new `./editor` entry, a `BytesEditorElement`. The
  descriptor names it: `editor: { tag: 'image-editor', load }`, with no `needs` of its own.
- Given a source, it fetches the file whole as a `Blob`, reads what the file is from its first
  bytes (requirement 3), and only then decodes it. It shows the picture fitted to the space it
  has, on a canvas no larger than the screen needs.
- An empty source lets the picture go. A file that cannot be read or decoded says so in the
  element, and nothing can be saved.

### 2. The edits

- **Crop.** A box over the picture, dragged by its corners and sides, with four number fields
  beside it (left, top, width, height, in the picture's pixels) for a keyboard and for an exact
  size. Nothing changes until Apply; Cancel, and Escape, put the box away (decided, 1). Each
  crop applied is one step of the editor's undo.
- **Turn,** a quarter left or right. **Flip,** across or down.
- **Resize.** Width and height in pixels, proportions kept unless the person unlocks them. Up
  to the bound, larger as well as smaller (decided, 2).
- **Undo and redo** of the editor's own: two buttons, and Ctrl+Z, Ctrl+Shift+Z (Cmd on a Mac)
  while the focus is in the editor. The history lasts while the source is held, across saves.
- **The edits are one net transform:** a crop box in the source's pixels, the quarter turns
  and flips, and the size. Each edit folds into it, whatever the order they were made in. So:
  - the picture is worked from the decoded source once, at a save: one crop, one turn, at most
    one resample, one encode, however many edits were made;
  - a second save in the same sitting starts from the source again, and adds no second loss;
  - edits that come back to what was last given or saved (four turns, two flips, an undo) are
    "nothing to save", and the editor says so with `dirty-change`.
- What the person sees while editing is the net transform shown on the fitted canvas. The
  full-size picture is worked only by `getBytes`.
- `readonly="true"` disables every tool.

### 3. What can be saved

One table in the package, `src/editor/kinds.ts`, which the editor reads and the README's table
is tested against:

| The file is                                | `getSaves()`                         | Written as                      |
| ------------------------------------------ | ------------------------------------ | ------------------------------- |
| a JPEG                                     | over, and a copy with its own ending | JPEG at 0.92                    |
| a PNG of 8 bits a channel                  | over, and a copy with its own ending | PNG                             |
| a WebP, lossless (a `VP8L` chunk)          | over, and a copy with its own ending | WebP at 1, which is lossless    |
| a WebP, lossy                              | over, and a copy with its own ending | WebP at 0.92                    |
| a PNG of 16 bits a channel                 | a copy alone, `.png`                 | PNG of 8 bits                   |
| a GIF, an AVIF, a BMP                      | a copy alone, `.png`                 | PNG                             |
| moving (more than one frame), any kind     | nothing                              | not edited: the editor says why |
| over 100 megapixels, or a side over 65,535 | nothing                              | not opened: the editor says why |
| an SVG                                     | nothing                              | not edited here: see below      |

- **The kind is read from the file's bytes, not its ending:** the signature, then the size (a
  PNG's first chunk, a JPEG's frame header, a GIF's and a BMP's header, a WebP's first chunk,
  an AVIF's `ispe` box), a PNG's bit depth, a WebP's `VP8L`. These are functions of bytes with
  no DOM, tested as such.
- **The size is checked before the picture is decoded,** and a picture over the bound is
  refused in words that give its size and the bound. A size the header does not give (a file
  cut short, a kind not known) is "cannot be read".
- **Moving** is asked of `ImageDecoder` for a GIF, a PNG and a WebP, after the size check.
  Where the browser has no `ImageDecoder`, such a file is treated as still.
- **Writing** is one function, `encode(canvas, kind)`, which passes the quality every time and
  checks the answer: a `Blob` of no bytes, or of a type other than the one asked for, rejects
  `getBytes` with words. A canvas the browser cannot make (the result's size is over its
  limit) is checked before it is drawn, and rejects the same way.
- **An SVG** reaches this editor only in a host that has not given it a descriptor of its own
  (the local host has, in phase 3). The editor then says an SVG is edited as its source, and
  offers no tool.
- **A copy's ending** is the file's own as written (`.JPG`, `.jpeg`) where the kind is kept.

### 4. The package

- `./editor` in `package.json`'s exports, the build and the entries test, beside `./preview`.
  Importing `./format` or `./preview` loads none of the editor.
- No new dependency. Styles through the package's own `.scss` and the tokens, light and dark.
- The toolbar keeps `common`'s toolbar rules (one tab stop, arrow keys between its buttons),
  and the crop box's handles use `common`'s pointer drag.
- **Tests that need a canvas run in a browser:** the package gains a `vitest.browser.config.ts`
  as the PDF package has, so CI runs them on a pull request that changes this package. They
  are few and fast (Jamie's standing rule). Everything that is a function of bytes or of
  numbers (the kinds, the headers, the net transform) is tested in the ordinary run.
- **The local host:** `keyIsThePage` leaves Ctrl+Z and its redo to the image editor while the
  focus is in it, as it does for a text editor. Nothing else in the host changes: the pane, the
  registry and Save are phase 3's.

### 5. Words

- The package's README gains: the table of what is shown and what is saved, by kind; the list
  of cases that offer a copy alone, and those that offer nothing, each with its reason; and
  what a save does to a picture: it is encoded again; the camera's settings, date and position,
  the XMP and the DPI are dropped; colours outside sRGB are clipped; half-clear colours may
  shift slightly; a turn of a JPEG whose sides are not multiples of 16, saved again and again
  across sittings, adds loss each time.
- The local host's README names the image editor where it names the formats' editors.

## Clarifications

1. **Why the kind is not the ending.** A moving PNG, a 16-bit PNG and a lossless WebP have the
   endings of files that are none of those, and a `.jpg` that is a PNG must be written as what
   it is, or its name would lie about it after a save.
2. **Why the whole file is fetched.** The decoders take a `Blob`. The URL owes ranges, and a
   later editor may read the header alone first; for a picture the whole is a few megabytes.
3. **Why the fitted canvas.** A turn of a 24-megapixel picture freezes the page for a quarter of
   a second, and of 100 megapixels for more than a second (the spike, finding 6). Shown small,
   an edit is immediate, and the wait is at Save, where a person expects one.
4. **Context Manager at its next pin.** Its pages offer Edit where a descriptor names an
   editor, and it cannot save bytes. So the pin, in phase 5, must not offer an editor whose
   entry needs a URL. That is one check there, and nothing in this spec.
5. **This is where the pane's Save for bytes is first tried in a browser.** Phase 3 proved it
   over a sample editor in tests alone. The checks by hand below are also that pane's.

## Non-goals

- A lossless turn or flip of a JPEG by its orientation tag: a spec of its own in this phase,
  after this one (decided, 3).
- Drawing, shapes, text, filters, colour or levels: the
  [intermediate image editor](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/image-editor-intermediate.md).
- A turn by any angle but a quarter. Zoom, or panning a picture larger than the pane.
- Export As, with a quality, a kind or kept metadata:
  [its seed](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/export-as-with-its-settings.md).
- A worker:
  [its seed](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/the-image-editor-works-off-the-main-thread.md).
- Editing a moving picture, or an SVG as a picture.
- A before-and-after view against the last commit.
- Context Manager.

## Acceptance / completion checklist

- [x] `describeBytesEditorContract` passes on `<image-editor>`, in the browser run, for a kind
      that saves over and for one that only copies.
- [x] Tests, the kinds, in the ordinary run: each row of the table from a small file of that
      kind; a `.jpg` that is a PNG; a file cut short; each header's size; over the bound.
- [x] Tests, the net transform, in the ordinary run: every pair of edits folded in either
      order gives the same picture as doing them one after the other; four turns, two flips and
      an undo each come back to "nothing to save"; a crop made after a turn and after a resize
      lands on the right source pixels.
- [x] Tests, in the browser run, on the spike's four-quarter picture: a crop, each flip and
      each turn give the expected corners with no blended pixel; a resize gives the size asked;
      a JPEG, a PNG and a WebP are each written as their own type; a lossless WebP comes back
      bit for bit; a 16-bit PNG and a GIF offer a copy alone and write a PNG; a moving GIF
      offers nothing; an encoder's wrong type rejects.
- [x] A test that the README's table is the package's table.
- [x] Tests that `./format` and `./preview` load nothing of the editor.
- [x] By hand, on the built host in Chromium and Firefox, in a repository, each seen in a
      screenshot, light and dark:
  - a JPEG cropped, turned and saved: the tree marks it changed, the commit dialog lists it,
    the Preview shows it, and the file on disk has the new size;
  - saved twice in one sitting with an edit between: the second file is made from the source
    and not from the first save (its size in bytes is what one save of that edit gives);
  - an edit, then its undo: nothing is unsaved, and leaving asks nothing;
  - a GIF: Save is not offered; "Save a copy" offers `name.png`, writes it, and opens it;
    Undo in the explorer takes the copy away;
  - a 16-bit PNG and a moving GIF: what each says;
  - a change on disk under unsaved edits: the banner; Reload gives the file as it is;
  - leaving with unsaved edits asks first;
  - a picture of 24 megapixels: the time from Save to saved, written in the PR;
  - the keyboard alone: a crop by its number fields, a turn, Save.
- [x] `npm run check` passes, and the package's browser run passes.

## Implementation plan

1. The kinds and the headers, as functions of bytes, with their tests.
2. The net transform, with its tests.
3. The element: load, show, the tools, undo; then `getBytes` and `encode`.
4. The contract suite and the browser tests.
5. The descriptor, the entry, `keyIsThePage`.
6. The READMEs, and the checks by hand.

### Work package

- **Owns:** `packages/formats/image/` (a new `src/editor/`, `src/format.ts`, the entries, the
  build and test configs, the README), and in the local host `keyIsThePage` in `page.ts` and
  one line of its README.
- **Must not change:** `packages/common`, the image preview, the pane, the registry, the
  server, any other format.
- **After:** phase 3's three builds.

## Decided

Jamie, 2026-12-07, on the draft's three questions:

1. **A crop is a box, then Apply or Cancel.** "box with apply". The crop tool shows the box and
   its four number fields, and nothing changes until Apply. The other way weighed was live, the
   picture being the box as it is dragged, which leaves nothing outside the box to drag back
   into without an undo.
2. **Resize may make a picture larger, up to the bound.** "resize can make bigger up to a
   bound". Larger adds no detail, but a person may need a size a form asks for. The bound is
   the editor's own: 100 megapixels, and no side over 65,535.
3. **The lossless turn of a JPEG by its tag is in this phase.** "in this phase". Read with the
   draft's lean as a spec of its own straight after this one, so the first editor lands sooner
   and the tag's byte work is reviewed alone. It is not in this spec.

## As built

Built by an Opus 5.5 sub-agent; read and checked by the orchestrating agent.

What the spec left to the build:

- **A step of undo is a whole transform.** Each crop or resize applied is one step, and so is
  each turn or flip. An edit that changes nothing is no step. "Unsaved" is the transform now
  against the one last given or saved.
- **Resize is a panel with Apply and Cancel,** as the crop is, so typing a size makes no steps.
  While either panel is open the other tools and the undo are disabled. Enter applies, Escape
  cancels, and the focus goes back to the tool's button.
- **The keys:** Ctrl+Z and Ctrl+Shift+Z (Cmd on a Mac), and Ctrl+Y for redo where Ctrl is the
  key, as the page's own. A number field keeps them for its text.
- **The fitted canvas** fits the space and never grows past the picture's own size, as the
  preview does. It is drawn at the screen's density from a copy whose longer side is at most
  4,096 pixels, made once with the resize that is good in both browsers.
- **A save draws once:** one decode; where there is a resize, the crop and the resample in one
  `createImageBitmap` in the source's axes; then one exact move of pixels for the orientation.
  The result's canvas is tried first, by drawing one pixel and reading it back, and its pixels
  are let go as soon as the file is written.
- **Nothing done, nothing encoded.** With no edit, a file whose kind is kept answers its own
  bytes, for a save and for a copy, so a copy of an untouched JPEG is that JPEG.
- **The words** are in `src/editor/words.ts`: the tools (Crop, Turn left, Turn right, Flip
  across, Flip down, Resize, Undo, Redo), the panels' fields, and each refusal. A file that is
  read and offers nothing (moving, an SVG, over the bound) says so as a plain line; one that
  could not be loaded, read or decoded says so as an error.

Where it departs, or adds:

- **The crop's handles do not use `common`'s pointer drag.** That helper moves an item between
  containers and reports only the drop. The handles use pointer events and pointer capture of
  their own, as the sheet editor's do.
- **`keyIsThePage` did not change.** Since phase 3 it leaves the keys to whatever has the focus
  inside the pane's body while the Edit view is open, which covers this editor. Shown by hand
  in both browsers: Ctrl+Z in the editor undoes a turn and leaves the journal's step alone.
- **The table has a tenth row:** a file that is no kind named here, or is cut short, offers
  nothing. It is the spec's "cannot be read", listed so the README's table is whole.
- **A PNG of fewer than 8 bits a channel** (a palette, 1 to 4 bits) saves over, as one of 8
  does.
- **An AVIF that says it is a sequence** (the `avis` brand) is taken as moving from its header.
  `ImageDecoder` is asked for a GIF, a PNG and a WebP, as the spec says.
- **No `applyPath`.** After a rename the editor keeps the name it was given, as its label and
  as the copy's ending, until the file is opened again. The pane gives an editor of bytes no
  new source on a rename.
- **From the orchestrating agent's read, built before the PR:** the crop shades what it will
  cut away; a resize field that holds no whole number says so in its own words, where it gave
  the bound's; and both panels take their own numbers, where the browser's check of a field
  stopped Apply and said so in its own bubble (a crop width of 0 is now a width of 1).
- **The harness shows the preview alone.** It drives every editor as an editor of text, so the
  package's fixtures leave the editor out. The editor is tried in the local host.

Checked:

- `npm run check` from a clean tree, on main with the follow-ups' fixes: 4,782 tests. The
  package's browser run: 75 passed, and 4 skipped (the suite's own, for a file that cannot be
  saved over).
- By hand on the built command, in Chromium 159 and Firefox 159, light and dark, in a
  repository, each seen in a screenshot. **This was the first run in a browser of the pane's
  Save, "Save a copy" and banner for an editor of bytes,** carried from phase 3:
  - a JPEG cropped by a drag of a handle and by its fields, turned and saved: 600 × 1,000 on
    disk, the tree marks it changed, the commit dialog lists it, the Preview shows it;
  - saved twice in one sitting with an edit between: the second file is, byte for byte, one
    save of that edit from the source;
  - an edit and its undo: nothing unsaved, and leaving asks nothing;
  - a GIF: no Save; "Save a copy" offers `anim.png`, writes a PNG and opens it; the explorer's
    Undo takes the copy away;
  - a 16-bit PNG and a moving GIF: each says why, in words;
  - a change on disk under unsaved edits: the banner, the edits kept; Reload gives the file as
    it is;
  - leaving with unsaved edits asks first;
  - the keyboard alone: a crop by its fields, a turn, Ctrl+S.
- **A picture of 24 megapixels, from Save to saved:** Firefox 0.6 to 1.0 s; Chromium 0.6 to
  1.6 s. The spread in Chromium was not explained: a probe in the same page measured 0.6 s
  each time, and the driver's own page 1.4 to 1.6 s.
- After each host stopped, `~/.cache/surfaces` held nothing.

Not tried: Safari; touch; Ctrl+Y on a Mac; a result too large for the browser's canvas through
the pane (the check itself is tested, a canvas that large would take hundreds of megabytes in
a test). The package's browser run is Chromium alone, as every package's is; Firefox is by
hand.

**Changed after Jamie's validation in Safari, 2026-12-19 ([#280](https://github.com/stillpointlab/surfaces/pull/280)):**
Safari was the browser not tried, and two things in it were wrong. It writes no WebP: asked for
one it answers a PNG with no error, so a save of a WebP was refused after the edits were made.
The editor now asks the browser when it opens a JPEG or a WebP whether it writes that type, and
where it does not, offers a copy as a PNG and says why (a new row of the table, `unwritten`).
And it has no `ImageDecoder`, so a moving GIF, PNG or WebP was taken as still and given every
tool. A file's frames are now counted from its own bytes first (`src/shared/frames.ts`), and
`ImageDecoder` is asked only where they say it is still. Both are tested in the browser run with
Safari's answers imitated in Chromium; neither was run in Safari by an agent, which has none.
