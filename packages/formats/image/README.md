# @stillpointlab/image-format

A format given a URL, not text: a read-only `<image-preview>` (`./preview`) that shows a picture,
an `<image-editor>` (`./editor`) that crops, turns, flips and resizes it and answers its bytes, and
the descriptor (`./format`). No dependency but `common`: the browser's own decoders and encoders,
through a canvas.

```ts
import '@stillpointlab/image-format/preview';

const preview = document.createElement('image-preview');
preview.setSource('/image.png', 'Screenshot');
```

## Entry points

- `.`: `ImagePreview` and `ImageEditor`, the elements' types, and `setErrorHandler`. It registers
  no element.
- `./preview`: `<image-preview>`.
- `./editor`: `<image-editor>`.
- `./format`: `imageFormat`; see "The format descriptor".

## The preview

- `<image-preview>` displays an image URL in a read-only, fit-to-pane view. A change of `src` or
  `alt` draws a new image, and only the image it shows is heard: a load or a failure that arrives
  late from the one before is about a source no longer shown, so a failure is reported once, for
  the source on screen.
- An SVG with no fixed `width` and `height` fills the frame; one with both keeps its own size. The
  two are read from the root tag in the file's text. The file is not parsed as a document for it:
  Chromium compiles a root's `onload` at such a parse, and a page's content security policy
  reports that, though nothing runs.
- **A picture past the bound is not shown.** Before it makes an image for a source, the preview
  reads the file's first bytes for its size with the editor's header reader: up to 64 KiB, in one
  request it ends once they give the size. A header that gives a size past the editor's bound (100
  megapixels, or a side over 65,535 pixels; for a GIF, the larger of its screen and how far its
  first frame reaches) is refused in words, in place of the picture, and nothing is decoded. The
  element is pending while the check runs, and settled once the picture has loaded or failed or
  been refused; a refusal is not reported as an error.
- **The check is skipped where the first bytes cannot be read or do not say,** and the picture is
  shown as it was before there was a check: a request that throws (one to another origin without
  CORS), an answer that is not OK or has no body, bytes that name no kind known here, a kind whose
  size comes past the first 64 KiB (a JPEG's frame header after a large EXIF block, a GIF's first
  frame after long extensions), and an SVG. An SVG named by its URL (an ending of `.svg`, or a
  `data:image/svg+xml` URL) is not read for it at all. A `data:` or `blob:` URL is read as any
  other, and where a page's policy forbids the request, the check is skipped. So each picture costs
  one more small request. A header that says less than a browser decodes is shown: the editor's
  check of the decoded picture needs a decode the preview does not make.

## The editor

`<image-editor>` is an editor of a file's bytes: it keeps `BytesEditorElement`, the contract in
`common` (`setSource(url, name)`, `getSaves()`, `getBytes('over' | 'copy')`, `markSaved(edit)`,
`dirty-change` and `saves-change`), so a host saves it as it saves any editor of bytes.

- **It reads the file** by the URL it is given, in one request, says what the file is from its
  first bytes (see "What can be saved"), and only then decodes it. The decoded picture is the
  picture as the browser shows it: a JPEG's orientation tag is applied.
- **A file past the bound is not read whole.** Beside its 100 megapixels, the bound has a length:
  512 MiB. A file whose `Content-Length` is past it is not read at all, and one with no length is
  ended once it passes it, each refused in words that give the file's size and the limit. A file whose first bytes (up to 64 KiB) name no kind known here, or give a size past
  the pixel bound, is not read past them, and is refused as the whole file would be. Where the
  first bytes name a kind but its size comes later (a JPEG's frame header past a large EXIF
  block or colour profile, a GIF's first frame past long extensions), the file is read to its end
  and judged then.
- **It shows the picture fitted to its space,** never larger than the picture itself, on a canvas
  no larger than the screen needs, drawn from a copy no longer than 4,096 pixels a side (or the
  screen's own size, where that is less). The full-size picture is worked only by `getBytes`, so
  an edit shows at once and the wait is at a save.
- **The tools,** in a toolbar with one tab stop and arrow keys between its buttons:
  - **Crop** shows a box over the picture, dragged by its corners and sides or moved whole, and
    four fields beside it: left, top, width and height, in the picture's pixels as it is now.
    Nothing changes until **Apply** (or Enter in a field); **Cancel**, or Escape, puts the box
    away.
  - **Turn left** and **Turn right**, a quarter turn each. **Flip across** (left to right) and
    **Flip down** (top to bottom).
  - **Resize** shows the width and height in pixels, with the proportions kept unless **Keep
    proportions** is unchecked, and **Apply** and **Cancel**. It may make a picture larger as well
    as smaller, up to the bound: 100 megapixels, and no side longer than the type it is written as
    allows, 16,383 pixels for a WebP, 65,500 for a JPEG and 65,535 for a PNG (the table below).
    Chromium's encoders cut a WebP or a JPEG past that with no error. A size past it is refused in
    the fields' own line, in words that name the type and its side, and so is a field that holds
    no whole number of 1 or more, each in its own words. A JPEG may open with a side of up to
    65,535: turned or flipped alone it keeps its own bytes, and any other save of it past 65,500
    is refused by the check below.
  - **Undo** and **Redo**, and the keys Ctrl+Z and Ctrl+Shift+Z (Cmd on a Mac; Ctrl+Y too where
    Ctrl is the key) while the focus is in the editor. A number field keeps the keys for its own
    text. While Crop or Resize is open, the other tools wait for its Apply or Cancel.
  - The picture's size now, beside them.
- **The history** lasts while the source is held, across saves: a save is not a step. Each crop
  or resize applied, each turn and each flip is one step.
- **A save is of the transform `getBytes('over')` read.** The editor keeps it by the count it
  answered (the latest few, until a new source), and `markSaved` with that count makes it the
  saved one, whatever has been done since: an undo made while the save was on its way is unsaved,
  since the file holds the edit. A copy keeps nothing: it is another file.
- **The edits are one net transform:** a crop box in the source's pixels, the quarter turns and
  flips, and the size. Each edit folds into it whatever the order it was made in. So a save works
  the picture from the decoded source once: one crop, at most one resample (the browsers'
  `createImageBitmap` at `resizeQuality: 'high'`, the one resize good in both), one turn, which is
  an exact move of pixels, and one encode. A second save in the same sitting starts from the source
  again. Edits that come back to what was last given or saved (four turns, two flips, an undo) are
  nothing to save, and `dirty-change` says so.
- **`getBytes`** answers the file's own bytes, with no loss, where nothing is done to a file whose
  kind is kept, and a JPEG's own bytes with its orientation tag set where it is only turned or
  flipped (see "What a save does to a picture"). Otherwise it checks that the browser can make a
  canvas of the result's size before drawing on it, and checks what the encoder answers. Nothing,
  no bytes, a type other than the one asked for (a browser that cannot write a type answers PNG,
  silently), and a file whose first bytes give another size than the one asked for (an encoder
  may cut a picture and say nothing) each reject with words a host may show, and change nothing.
- **`readonly="true"`** disables every tool. A file that cannot be read or decoded, and one that
  offers nothing, say why in place of the picture, with no tool.
- **There is no worker yet,** so a save of a large picture holds the page while it is worked.

```ts
import '@stillpointlab/image-format/editor';

const editor = document.createElement('image-editor');
editor.setSource('/api/raw/photo.jpg', 'photo.jpg');
editor.addEventListener('dirty-change', (event) => console.log(event.detail.dirty));
const { bytes, edit } = await editor.getBytes('over');
```

## What can be saved

The kind is read from the file's bytes, not its ending: the signature, then the size from the
header (a PNG's first chunk, a JPEG's frame header, a BMP's header, a WebP's first chunk, an
AVIF's `ispe` box, and for a GIF the larger of its screen and how far its first frame reaches,
since the browsers decode a frame larger than the screen at more than the screen), a PNG's bit
depth and a WebP's `VP8L` chunk. The size is checked against the bound before the picture is
decoded, and the decoded picture's size after, so a header that says less than a browser decodes
is refused all the same, the decoded picture let go at once. Whether a GIF, a PNG or a WebP moves
is counted from its bytes after the first check (a GIF's image descriptors, a PNG's `acTL` chunk,
a WebP's `ANMF` chunks), so a browser with no `ImageDecoder` (Safari) is told too; where the bytes
say it is still, `ImageDecoder` is asked as well. The table is `src/editor/kinds.ts`, which the editor reads;
`src/readme.test.ts` holds this one to it.

| The file is                                                 | `getSaves()`                         | Written as                                                                                             |
| ----------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| a JPEG                                                      | over, and a copy with its own ending | JPEG at 0.92, no side over 65,500; turned or flipped alone, its own bytes with the orientation tag set |
| a PNG of 8 bits a channel, or fewer                         | over, and a copy with its own ending | PNG, no side over 65,535                                                                               |
| a WebP, lossless (a `VP8L` chunk)                           | over, and a copy with its own ending | WebP at 1, which is lossless; no side over 16,383                                                      |
| a WebP, lossy                                               | over, and a copy with its own ending | WebP at 0.92, no side over 16,383                                                                      |
| a PNG of 16 bits a channel                                  | a copy alone, `.png`                 | PNG of 8 bits, no side over 65,535                                                                     |
| a GIF, an AVIF, a BMP                                       | a copy alone, `.png`                 | PNG, no side over 65,535                                                                               |
| a JPEG or a WebP, in a browser that cannot write it         | a copy alone, `.png`                 | PNG, no side over 65,535                                                                               |
| moving (more than one frame), any kind                      | nothing                              | not edited: the editor says why                                                                        |
| over 512 MiB, or over 100 megapixels, or a side over 65,535 | nothing                              | not opened: the editor says why                                                                        |
| an SVG                                                      | nothing                              | not edited here: see below                                                                             |
| not a kind named here, or cut short                         | nothing                              | not opened: the editor says why                                                                        |

- **A copy's ending** is the file's own as written (`.JPG`, `.jpeg`) where the kind is kept. A
  file whose ending is not its kind (a `.jpg` that is a PNG) is written as what it is, and its copy
  keeps its name's ending.
- **An SVG** reaches this editor only in a host that has not given it a descriptor of its own (the
  local host has: an SVG's Edit view is its source, in the code editor). The editor then says an
  SVG is edited as its source, and offers no tool.
- **An AVIF image sequence** (its brand `avis`) moves, by its header.

### A copy alone

- **a PNG of 16 bits a channel**: the browser reads it as 8 bits a channel, so a save over it would
  drop half of each sample.
- **a GIF, an AVIF, a BMP**: the browsers cannot write it (Chromium writes no GIF, AVIF or BMP, and
  a save must not depend on the browser).
- **a JPEG or a WebP, in a browser that cannot write it**: the browser it is open in cannot write
  it (Safari writes no WebP, and answers a PNG where one is asked for), which the editor asks once
  it has read the file, so the save is not refused after the edits are made.

### Nothing

- **moving (more than one frame), any kind**: a canvas holds its first frame alone, so a save would
  write that frame as a still.
- **over 512 MiB, or over 100 megapixels, or a side over 65,535**: it is past the bound: its
  length is counted as it is read, and its size checked from its header before it is decoded and
  from the decoded picture after.
- **an SVG**: an SVG is shapes and text, and is edited as its source.
- **not a kind named here, or cut short**: its header gives no kind known here, or no size.

### What a save does to a picture

- **A JPEG that is only turned or flipped is not encoded.** Its own bytes are written back with the
  orientation tag set (`src/editor/jpeg-tag.ts`), so every pixel is as it was, and what the camera
  wrote stays: its settings, the date and the position (GPS), the XMP, the DPI and the colour
  profile. The embedded thumbnail is turned by the same tag. The size stored in the file's header
  is still the unturned one, and a program that does not read the tag shows the picture unturned.
  A JPEG with no EXIF block gains one of 36 bytes that holds the tag alone. The XMP's own copy of
  the orientation is left as it was: the browsers do not read it.
- **Some JPEGs are encoded even when only turned or flipped.** A JPEG whose EXIF block has no
  orientation tag is encoded when it is turned. So is one with two EXIF blocks, or with another
  `APP1` segment (an XMP packet) before its EXIF block, since Firefox reads the first `APP1` alone,
  and one whose headers are not what their own lengths say, or whose tag is not one SHORT. Such a
  save is a crop's: it loses what an encode loses, and drops the metadata.
- **Any other save encodes the picture again.** A JPEG at 0.92, the browsers' own default, loses
  most in its first save and little in later ones; a file made at a higher quality loses more.
  Chromium writes a JPEG's colour at half resolution (4:2:0), Firefox at full (4:4:4).
- **A save that encodes drops the camera's settings, the date and the position (GPS), the XMP and
  the DPI.** It drops the orientation tag too: the turned pixels are written instead, and look the
  same in any viewer.
- **Colours outside sRGB are clipped:** the canvas is sRGB in both browsers, so the brightest
  colours of a wide-gamut (Display P3) photo come back duller.
- **Half-clear colours may shift slightly:** the canvas holds colour multiplied by alpha. A pixel
  nearly clear may change much; one nearly solid, by a level or two.
- **A JPEG turned and also cropped or resized, whose sides are not multiples of 16, saved again
  and again across sittings, adds loss each time:** the turn moves the encoder's blocks against the
  picture. Within one sitting it does not, since each save starts from the source. A turn alone
  adds none: it is the tag.

## The format descriptor

`@stillpointlab/image-format/format` exports `imageFormat`, which a host registers (see
`@stillpointlab/common-format/format`): it opens `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, `.avif`,
`.bmp` and `.svg` (Context Manager's image extensions), needs a URL the host gives it, not the
file's text, and `apply` calls `setSource(url, <file name>)` on either element. Its editor entry,
`{ tag: 'image-editor' }`, has no `needs` of its own: it is given the URL too. Importing it defines
no element and loads no engine; each `load()` resolves to the package's own `./preview` or
`./editor` module, so an element is never defined twice, and the preview loads nothing of the
editor. The build splits so that it can: `format.js` imports `preview.js` and `editor.js` itself,
and shared code goes to `dist/chunks/`, which `sideEffects` lists. `src/entries.test.ts` and
`src/build.test.ts` keep the entries light, and `src/format.test.ts` runs
`describeFormatDescriptor` over it.

## Tests

`npm test` runs what is a function of bytes or numbers (the kinds, the headers, the net transform,
the orientation tag's values and its bytes in a JPEG) and the elements in jsdom.
`npm run test:browser` runs what needs a canvas, in headless Chromium: the bytes editor contract
over a PNG and a GIF, the editor's crop, turns, flips, resize and writes on the four-quarter
picture, a JPEG turned by its tag, and the preview's size check with the browser's own fetch and
decoders. CI runs the browser tests on a pull request that changes this
package.

The test pictures are in `dev/media/`, each under 2 kB. Made with ImageMagick 7 and ffmpeg
(libaom), in that folder:

```sh
# The four-quarter picture, 120×80: red, green / blue, white; no metadata chunks.
Q='-size 60x40 xc:red xc:lime +append ( -size 60x40 xc:blue xc:white +append ) -append -strip'
X='-define png:exclude-chunks=date,time,gAMA,cHRM,bKGD,tEXt,zTXt,vpAg'
magick $Q $X PNG24:quarters.png
magick $Q $X PNG48:quarters-16.png
magick $Q -quality 92 -sampling-factor 4:2:0 quarters.jpg
magick $Q -define webp:lossless=true quarters-lossless.webp
magick $Q -quality 92 quarters.webp
magick $Q quarters.gif
ffmpeg -i quarters.png -c:v libaom-av1 -still-picture 1 -pix_fmt yuv444p -crf 10 quarters.avif
# The same at 12×8 as a BMP, 24 bits a pixel, so it is small.
magick -size 6x4 xc:red xc:lime +append \( -size 6x4 xc:blue xc:white +append \) -append BMP3:quarters.bmp
# A lossy WebP with alpha: a VP8X file, its picture in a VP8 chunk after an ALPH one.
magick $Q -alpha set -channel A -evaluate set 50% +channel -quality 80 -define webp:alpha-quality=100 alpha.webp
# Three frames, red, green and blue, 300 ms each, as a GIF, a PNG (APNG) and a WebP.
magick -delay 30 -size 120x80 xc:red xc:lime xc:blue -loop 0 moving.gif
magick -delay 30 -size 120x80 xc:red xc:lime xc:blue -loop 0 APNG:moving.png
magick -delay 30 -size 120x80 xc:red xc:lime xc:blue -loop 0 -define webp:lossless=true moving.webp
printf '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80"><rect width="60" height="40" fill="red"/></svg>\n' > square.svg
```

The other JPEGs are `quarters.jpg` with segments written in by hand, byte by byte, by a short
script, with nothing decoded, so each scan is that file's:

- `quarters-bare.jpg`: its JFIF `APP0` taken out, so it has no `APP0` and no EXIF block.
- `quarters-at-1-mm.jpg` and `quarters-at-1-ii.jpg`: an EXIF block after the `APP0`, big-endian
  and little-endian, whose first directory holds a make, the orientation tag at 1, a date and a
  pointer to an Exif directory with the date taken.
- `quarters-at-3.jpg`, `quarters-at-5.jpg` and `quarters-at-6.jpg`: the same with the tag at 3, 5
  and 6 (the one at 5 with no `APP0`).
- The files the tag's route refuses, one thing each: `refuse-no-tag.jpg` (an EXIF block whose
  first directory has no orientation tag), `refuse-tag-long.jpg` (the tag as a LONG),
  `refuse-two-exif.jpg` (two EXIF blocks), `refuse-ifd-outside.jpg` (a first directory that says
  it has 40 entries), `refuse-xmp-first.jpg` (an XMP packet's `APP1` before the EXIF block) and
  `refuse-cut-short.jpg` (cut off before its scan).

## Development

Use Node.js 24.15+ on the 24.x line for development. Node.js 22.22.2+ on the 22.x line and 26+ also
satisfy the build and test requirements.

Run `npm ci` to install dependencies, then `npm run build` to generate ESM, CommonJS, and type
declarations with tsup 9.
