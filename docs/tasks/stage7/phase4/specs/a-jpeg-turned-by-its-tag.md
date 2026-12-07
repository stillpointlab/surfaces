---
column: todo
created: 2026-12-07T16:30:00-07:00
tags: [formats, feature, code]
---

# Spec: a JPEG turned by its tag

_From the [spike on the image editor in the page](../../phase1/spikes/the-image-editor-in-the-page.md),
finding 3 and "Decided" 1 ("yes, when possible lossless"), and
[the image editor's spec](the-image-editor.md), "Decided" 3: a spec of its own in this phase,
after the editor. One PR here, in the image format's package alone. Drafted by the claude agent
on 2026-12-07; the two questions at the end are open._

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
- **An EXIF block without the tag:** a new first directory is added at the end of the block,
  holding the old entries and the tag, in tag order, and the header points to it. Nothing that
  is already in the block moves, so no offset inside it changes (question 2).
- **`null`, so the save encodes:**
  - the file's segments cannot be walked to the start of its scan, or the EXIF block is not
    what its own lengths say;
  - the tag is there in a shape other than one SHORT;
  - the block would pass a segment's 65,535 bytes;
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
  loss each sitting goes: that now holds only for a save that also crops or resizes.
- Nothing is said in the editor itself (question 1).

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
  [Export As, with its settings](../../../unassigned/seeds/export-as-with-its-settings.md).
- The tag route for a WebP or a PNG.
- Setting the XMP packet's orientation.
- Any change to the contract, the pane or the host.

## Acceptance / completion checklist

- [ ] Tests, the values, in the ordinary run: each of the eight to an orientation and back;
      every pair laid one on the other gives the value that moves a small grid of numbers the
      same way; a turn right of a file at 6 is 3.
- [ ] Tests, the bytes, in the ordinary run, each on a small file made for it:
  - the tag there, in each byte order: two bytes differ, and the length is the same;
  - no EXIF block, with and without a JFIF `APP0`: the block is where the spec says, and
    every other byte is the source's;
  - an EXIF block without the tag: the old entries are all still read at their old offsets,
    and the tag is read;
  - each refusal answers `null`;
  - the bytes from the scan's start to the file's end are the source's, in every case.
- [ ] Tests, in the browser run, on the four-quarter JPEG: for each of the eight orientations
      the editor can reach, the saved bytes decode to the expected corners, and are not an
      encode (the scan is the source's); a file that begins at 6 and is turned right decodes
      upside down; a turn with a crop is an encode with no tag; four turns are nothing to
      save.
- [ ] The README's table is the package's table, and its section on what a save does says the
      above.
- [ ] By hand, on the built host in Chromium and Firefox, with a photo that carries a
      camera's EXIF (date, position) and a thumbnail:
  - turned and saved: the Preview shows it turned; the file grew by nothing, or by the few
    bytes of a new block; `exiv2` still lists the date and position, and the tag's new value;
  - the same photo turned and cropped: saved as an encode, the date and position gone, as
    the README says;
  - a JPEG with no EXIF block, flipped and saved, then opened again in each browser: flipped;
  - the saved files opened in one program outside the browsers (the desktop's image viewer),
    and what it shows written in the PR.
- [ ] `npm run check` passes, and the package's browser run passes.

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

## Open questions

For Jamie:

1. **Does the editor say which way a save will go?**
   - **No, the README alone says it** (lean). Save is Save; the person need not know there
     are two routes.
   - **A line in the editor** when the save would keep the file's own bytes ("Only turned:
     this save keeps the picture exactly, with what the camera wrote in it."). It tells a
     person the position is still in the file, which a crop would have dropped.
2. **A JPEG that has an EXIF block but no orientation tag in it.**
   - **Add the tag, by a new directory at the block's end** (lean). Lossless for these files
     too. It is the largest piece of byte work here, about as much again as the rest, and it
     is tested on made files.
   - **Encode, as a crop does.** Less code to own. Such a file, turned, is then saved with
     loss and without its metadata, where a file from a camera, which has the tag, is not.
