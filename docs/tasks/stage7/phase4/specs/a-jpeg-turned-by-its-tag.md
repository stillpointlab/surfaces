---
column: done
pr: 249
completed: 2026-12-08
created: 2026-12-07T16:30:00-07:00
tags: [formats, feature, code]
---

# Spec: a JPEG turned by its tag

_From the [spike on the image editor in the page](../../phase1/spikes/the-image-editor-in-the-page.md),
finding 3 and "Decided" 1 ("yes, when possible lossless"), and
[the image editor's spec](the-image-editor.md), "Decided" 3: a spec of its own in this phase,
after the editor. One PR here, in the image format's package alone. Drafted by the claude agent
on 2026-12-07; Jamie ruled on its two questions the same day ("Decided", at the end)._

## High-level goal

A person turns or flips a JPEG and saves it, and the picture loses nothing: the file's own
bytes are written back with its orientation tag set, so no pixel is decoded or encoded again,
and what the camera wrote in the file stays. Any other edit saves as the editor saves today.

## Related context

- Decided on the image spike's card (1): where the only edits are turns and flips, a JPEG is
  saved by its orientation tag. On the same card: metadata is dropped by a save that encodes
  (4), and that is said in the README.
- From the spike, finding 3, run in Chromium and Firefox:
  - every way of reading a picture applies the tag, so the editor's source is the picture as
    shown, and a turn the editor makes is on top of the tag the file already has;
  - the page rewrote the tag's value from 1 to 6, about 30 lines of byte work, and both
    browsers then showed the file turned; nothing else in the file changed;
  - the tag's eight values cover every turn and flip;
  - a file with no EXIF block needs one written in (reasoned there, not tried);
  - a save that encodes writes the turned pixels and no tag.
- The editor as built: `packages/formats/image/src/editor/`. The edits are one net transform
  (`transform.ts`: a crop, an orientation of a mirror then quarter turns, a size). `getBytes`
  (`image-editor.ts`) answers the file's own bytes for no edit, and otherwise renders and
  encodes (`picture.ts`). What can be saved is the table in `kinds.ts`, which the README's
  table is tested against. `headers.ts` reads a JPEG's size from its frame header.

## Technical requirement

### 1. When the tag is the save

- The file is a JPEG, and the transform now is **an orientation alone**: its crop is the whole
  source and its size is the cropped source's (`isResampled` is false). Then `getBytes`, for
  `over` and for `copy` alike, answers the source's bytes with the orientation tag set, and
  decodes nothing.
- With no edit it answers the file's own bytes untouched, as today. With a crop or a resize in
  the transform it renders and encodes, as today, and the file written has the turned pixels
  and no tag.
- It is not a choice the person makes. Where the tag can be set, it is.
- **Where the tag cannot be set safely** (requirement 3's refusals) the save renders and
  encodes, as today. It is never an error.

### 2. The tag's value

- A new module of numbers, `src/editor/orientation-tag.ts`: the eight EXIF values as the
  transform's `Orientation` (a mirror, then quarter turns) and back, and the value a file
  should carry after the editor's orientation is laid on top of the one it has.
- The source is the picture as shown, so it already has the file's own tag applied. The new
  value is the file's orientation followed by the editor's. A file at 6 (turned right) that the
  person turns right again is written at 3.
- The file's own value is read from its bytes; a file with no tag, or a value outside 1 to 8,
  is at 1.

### 3. The bytes

A new module of bytes with no DOM, `src/editor/jpeg-tag.ts`:
`withOrientation(bytes, value): Uint8Array | null`. It answers `null` where it will not write.

- **The tag is there** (an `APP1` segment that begins `Exif\0\0`, a TIFF header of either byte
  order, tag `0x0112` in the first directory, a SHORT of count 1): its two bytes are written
  over. The file's length does not change.
- **No EXIF block:** one is written in, the least that holds the tag (a TIFF header, a
  directory of one entry), after the `SOI` and after a JFIF `APP0` where the file begins with
  one. About 36 bytes.
- **`null`, so the save encodes:**
  - there is an EXIF block and the tag is not in its first directory (decided, 2);
  - the file's segments cannot be walked to the start of its scan, or the EXIF block is not
    what its own lengths say;
  - the tag is there in a shape other than one SHORT;
  - a second `Exif` block follows the first.
- Every byte outside the `APP1` segment it wrote or changed is the source's.
- The XMP packet, where there is one, is left as it is. Its own copy of the orientation
  (`tiff:Orientation`) is not read by the browsers, and is not set here.

### 4. What the person is told

- The table's JPEG row (`kinds.ts`) says how it is written both ways: turned or flipped alone,
  its own bytes with the orientation tag set; otherwise JPEG at 0.92. The README's table
  follows it, by the test that is there.
- The README's section on what a save does gains: a JPEG that is only turned or flipped keeps
  every pixel as it was, and keeps what the camera wrote (its settings, date and position, the
  XMP, the DPI, the colour profile); the stored size in the file's header is the unturned one,
  and a program that does not read the tag shows it unturned. Its line on a turned JPEG adding
  loss each sitting goes: that now holds only for a save that also crops or resizes. It says
  too that a JPEG whose EXIF block has no orientation tag is encoded when it is turned.
- Nothing is said in the editor itself (decided, 1).

## Clarifications

1. **Two kinds of save now differ in what they keep.** A turn alone keeps the camera's date
   and position; a crop drops them, as ruled on the spike's card. That follows from "when
   possible lossless": lossless is the file's own bytes. The README says which is which.
2. **The embedded thumbnail** is stored the way the picture is, so the tag turns both.
3. **After a save by the tag, the editor is as after any save:** it holds the source it was
   given and the transform it saved. A second save in the sitting starts from that source, by
   whichever route its transform then asks for.
4. **Why not the lossless crop.** A cut on the block grid needs the coded blocks moved, which
   is `jpegtran`'s work and not a few lines of bytes. It stays out, as on the spike's card.
5. **Only a JPEG.** A WebP may carry EXIF with the tag, and a PNG an `eXIf` chunk. A lossless
   WebP and a PNG already lose no pixel on a save, and a lossy WebP by its tag was not run in
   the spike.

## Non-goals

- A lossless crop of a JPEG.
- Keeping metadata in a save that encodes:
  [Export As, with its settings](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/export-as-with-its-settings.md).
- The tag route for a WebP or a PNG.
- Setting the XMP packet's orientation.
- Any change to the contract, the pane or the host.

## Acceptance / completion checklist

- [x] Tests, the values, in the ordinary run: each of the eight to an orientation and back;
      every pair laid one on the other gives the value that moves a small grid of numbers the
      same way; a turn right of a file at 6 is 3.
- [x] Tests, the bytes, in the ordinary run, each on a small file made for it:
  - the tag there, in each byte order: two bytes differ, and the length is the same;
  - no EXIF block, with and without a JFIF `APP0`: the block is where the spec says, and
    every other byte is the source's;
  - each refusal answers `null`, an EXIF block without the tag among them;
  - the bytes from the scan's start to the file's end are the source's, in every case written.
- [x] Tests, in the browser run, on the four-quarter JPEG: for each of the eight orientations
      the editor can reach, the saved bytes decode to the expected corners, and are not an
      encode (the scan is the source's); a file that begins at 6 and is turned right decodes
      upside down; a turn with a crop is an encode with no tag; a turn of a file whose EXIF
      block has no tag is an encode; four turns are nothing to save.
- [x] The README's table is the package's table, and its section on what a save does says the
      above.
- [x] By hand, on the built host in Chromium and Firefox, with a photo that carries a
      camera's EXIF (date, position) and a thumbnail:
  - turned and saved: the Preview shows it turned; the file grew by nothing, or by the few
    bytes of a new block; `exiv2` still lists the date and position, and the tag's new value;
  - the same photo turned and cropped: saved as an encode, the date and position gone, as
    the README says;
  - a JPEG with no EXIF block, flipped and saved, then opened again in each browser: flipped;
  - the saved files read by three programs outside the browsers (`exiv2`, ImageMagick,
    Pillow), and what each shows written in the PR. The desktop's image viewer is a step on
    [Jamie's validation card](../../phase5/tests/stage-7-validation.test.md).
- [x] `npm run check` passes, and the package's browser run passes.

## Implementation plan

1. The values, with their tests.
2. The bytes, with their tests and the small files.
3. `getBytes` takes the route; the browser tests.
4. The table's row, the README, and the checks by hand.

### Work package

- **Owns:** in `packages/formats/image/`, the two new modules and their tests, `getBytes` in
  `src/editor/image-editor.ts`, the JPEG row in `src/editor/kinds.ts`, the test files under
  `dev/media/`, and the README.
- **Must not change:** `packages/common`, the local host, the preview, the transform's
  meaning, any other format.
- **After:** [the image editor](the-image-editor.md).

## Decided

Jamie, 2026-12-07, on the draft's two questions:

1. **The editor does not say which way a save will go.** "no, might confuse the user". Save is
   Save, and the README says which saves keep every pixel and the metadata. The other way
   weighed was a line in the editor when a save would keep the file's own bytes.
2. **A JPEG with an EXIF block and no orientation tag in it is encoded.** "re-encode". The
   draft leaned to adding the tag by a new directory at the block's end, which was the largest
   piece of byte work in it; that is not built. Such a file, turned, is saved as a crop is:
   with the loss of an encode and without its metadata. A camera's file has the tag, and a
   file with no EXIF block gets a small one, so both are saved by the tag.

## As built

Built by an Opus 5.5 sub-agent; read and checked by the orchestrating agent.

What the spec left to the build:

- **Where the new block goes:** after the `SOI`, after a JFIF `APP0` the file begins with, and
  after an `APP0` straight after that (a JFXX extension, which JFIF asks to follow it). So it
  is always before an XMP packet.
- **The new block's bytes:** 36, big-endian, its first directory at 8, one entry (`0x0112`, a
  SHORT of count 1), and no next directory.
- **How a file's own value is read** (`readOrientation`): the tag in the first directory, in
  the shape of one SHORT. No tag, or a value outside 1 to 8, is 1. Both browsers were shown to
  read a value of 9, and a tag typed as a LONG, as 1.
- **A copy** is the same bytes as a save over the file.
- **The laying of one orientation on another is `followedBy`.** A module that exports `then`
  is taken for a promise by `await import()`, and the test run hung on it.

Where it departs, or adds:

- **Four more refusals, each of which encodes:**
  - **an EXIF block that comes after another `APP1`** (an XMP packet). Firefox 159 reads a
    JPEG's orientation from its first `APP1` alone, and Chromium from its first EXIF block, so
    the two do not show such a file the same way, and a tag set there would turn it in one;
  - the tag twice in the first directory;
  - an `Exif` segment whose name is not followed by its two zero bytes;
  - a marker with no length (a restart, an end) before the scan.
- **One more guard, in `getBytes`'s route:** the picture as decoded must be the stored size
  laid by the tag that was read. Where it is not, the browser read the file another way, and
  the save encodes.
- **The table's row reads** "JPEG at 0.92; turned or flipped alone, its own bytes with the
  orientation tag set", the encode first: a test that is not this spec's asks each row to
  begin with the type it writes.
- **One case of the editor's browser test changed:** a turned `quarters.jpg` is now its own
  bytes, so its header still says 120 × 80, and the test also reads the decoded width.
- **The README lists the JPEGs that are encoded even when only turned,** the one with an EXIF
  block and no tag among them (decided, 2), and how each of the twelve new test files was
  made: `quarters.jpg` with segments spliced in, so each has its scan.

Checked:

- `npm run check` from a clean tree: 4,923 tests. The package's browser run:
  96 passed, and 4 skipped.
- The values: all 64 pairs of a file's value and an editor's orientation move a grid of
  numbers as the file shown and then the editor's move do, the second by the matrix the save
  draws with. EXIF's own table of the eight is written out in the test, apart from the module.
- The bytes: each guard was taken out in turn, and a test failed for every refusal.
- In the browser run: with the file's own value ignored, six tests fail; with the two
  orientations laid the other way round, two.
- By hand on the built command, in Chromium 159 and Firefox 159, on a made photo of 3,000 ×
  2,000 (Pillow; an EXIF block written by hand with a make, a model, a date, a position, the
  tag and a thumbnail; XMP; a colour profile). It is not a camera's file:
  - turned right and saved: the Preview shows it turned; the file is the same 158,758 bytes
    long; `exiv2`'s listing differs from the source's in the orientation's line alone;
  - turned and cropped: an encode, and `exiv2` lists nothing of what was there;
  - a file at 6, turned right: written at 3, and shown upside down;
  - a JPEG with no EXIF block, flipped: 36 bytes longer, and flipped when opened again;
  - the files the two browsers wrote by the tag are the same, byte for byte.
- Read outside the browsers: `exiv2`, ImageMagick (`identify`, and `-auto-orient`) and
  Pillow (`exif_transpose`) each read the tag written, and each lays the picture as the
  browsers do. The thumbnail is stored unturned, as the picture is.

Not tried: a camera's own file; a progressive JPEG; a file with a maker note, a second
picture (MPF) or a gain map (the tag's two bytes are written over and nothing moves, so
offsets elsewhere hold; reasoned, not run); Safari; the desktop's image viewer, which is on
Jamie's validation card.
