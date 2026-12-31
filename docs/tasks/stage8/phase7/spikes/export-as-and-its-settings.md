---
column: done
pr: 306
created: 2026-12-20T00:01:00-07:00
tags: [formats, image, spike]
---

# Export As and its settings

A spike, from the seed [Export As, with its settings](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/export-as-with-its-settings.md).
It wrote no product code: a scratch page, run in Chromium 159 and Firefox 159 by a Playwright
driver, and every file the page wrote was read again by exiv2 and Pillow, which are not the
browser. Safari was not tried.

## Question

The image editor saves a picture in the format it opened, a JPEG at one quality, and drops what a
camera wrote beside it. Jamie placed three things in a later "Export As" (2026-12-03): the export
controls themselves, a "retain metadata" setting, and colour beyond sRGB. So:

1. Which settings do the browsers' own encoders honour?
2. Can the metadata be kept, and what does keeping it cost?
3. Can colour beyond sRGB be kept, in both browsers?
4. What would an encoder of our own give, and what would it cost?
5. Where does the dialog live?
6. Do sound and film want the same dialog?

## The short answer

- **The browsers honour two settings: the type and one quality number.** PNG, JPEG and WebP are
  written by both. Nothing else is honoured, and no option makes a progressive JPEG.
- **Metadata can be kept with about 170 lines of our own code and no dependency.** EXIF, XMP, the
  colour profile and the DPI were carried from JPEG, PNG and WebP sources into all three types, in
  both browsers, and read back by exiv2 and Pillow. Dropping the position needs care: unlinking it
  leaves its bytes in the file.
- **A colour profile can be kept in both browsers** by never converting the picture: decode it
  with `colorSpaceConversion: 'none'` and put the source's profile back in the written file. It
  holds only while every edit is geometry, and it changes how the editor holds the picture.
- **An encoder of our own is not worth it yet.** MozJPEG's files at quality 80 were 11 to 28%
  smaller, at twenty to forty times the time. AVIF is the one real gain, a format neither browser
  writes, at 3.4 MB of WebAssembly. Both need the page policy of both hosts changed: WebAssembly
  is refused today.
- **Export As fits inside today's contract.** The editor owns the settings, says the copy's ending
  by `saves-change`, and the host's "Save a copy" dialog and write are used as they are.

## Findings

Every size below is of one made-up test picture, 1200×800 or 4000×3000, that is hard on an
encoder; a camera's photo would give other sizes. The comparisons between encoders are what to
read, not the sizes themselves. "Closeness" is PSNR against the source, in dB, colour channels
alone.

### 1. What the browsers' encoders write

| Asked for                                  | Chromium 159   | Firefox 159    |
| ------------------------------------------ | -------------- | -------------- |
| `image/png`                                | PNG, 8-bit     | PNG, 8-bit     |
| `image/jpeg`                               | JPEG, baseline | JPEG, baseline |
| `image/webp`                               | WebP           | WebP           |
| `image/bmp`                                | a PNG          | BMP            |
| `image/avif`, `gif`, `tiff`, `jxl`, `heic` | a PNG          | a PNG          |

- **Only `type` and `quality` are honoured.** A JPEG asked for with `progressive: true`,
  `chromaSubsampling: '4:4:4'` and `colorSpace: 'display-p3'` came back the same as one asked for
  without them, in both.
- **PNG ignores the quality.** The same bytes at every value.
- **WebP at quality 1 is lossless** (a `VP8L` chunk) in both, and lossy (`VP8`) below it.
- **The same call twice gives the same bytes**, for all three types, in both.
- **With no quality given, Chromium's two calls differ.** `convertToBlob` wrote the JPEG at
  quality 1 and the WebP lossless; `toBlob` wrote the JPEG at 0.92 and the WebP at 0.8. Firefox
  wrote 0.92 for both from both calls. The editor already passes a quality every time
  (`packages/formats/image/src/editor/kinds.ts`).
- **Neither browser has an `ImageEncoder`.** Both have `ImageDecoder`, and both decode AVIF and
  JPEG XL; neither decodes HEIC or TIFF.
- **What each writes beside the pixels:** Chromium puts an sRGB profile in its JPEG and its WebP,
  and none in its PNG. Firefox puts no profile in any, and adds a small private chunk (`deBG`) to
  its PNG.

### 2. The JPEG quality is not one smooth scale

A JPEG keeps its colour at full resolution (4:4:4) or at half (4:2:0). Each browser switches at a
different quality, and the size steps there:

| Quality | Chromium, bytes   | Firefox, bytes    |
| ------- | ----------------- | ----------------- |
| 0.80    | 204,567 (4:2:0)   | 213,694 (4:2:0)   |
| 0.89    | 322,266 (4:2:0)   | 332,964 (4:2:0)   |
| 0.90    | 346,220 (4:2:0)   | 476,152 (4:4:4)   |
| 0.92    | 390,519 (4:2:0)   | 534,123 (4:4:4)   |
| 0.99    | 764,218 (4:2:0)   | 1,169,363 (4:4:4) |
| 1       | 1,315,228 (4:4:4) | 1,455,473 (4:4:4) |

Chromium keeps half resolution at every quality below 1. Firefox moves to full at 0.90, and its
file grows 43% in that one step. At 0.92, today's quality, Firefox's file is 37% larger than
Chromium's and much closer to the source (36.1 dB against 27.9 on this picture, whose colour is
noisy). So one slider gives two different files, and a dialog that shows the size it will write is
worth more than one that shows the number alone.

### 3. Time, at 12 megapixels

A 4000×3000 picture, encoded from an `OffscreenCanvas`, in milliseconds:

| Type and quality | Chromium | Firefox |
| ---------------- | -------- | ------- |
| JPEG 0.80        | 96       | 61      |
| JPEG 0.92        | 120      | 96      |
| JPEG 1           | 252      | 138     |
| PNG              | 483      | 591     |
| WebP 0.92        | 1,441    | 1,310   |
| WebP lossless    | 2,050    | 6,957   |

A JPEG is fast enough to encode again on every move of a slider, to show its size. A WebP is not:
its size is shown when the slider is let go.

### 4. Keeping the metadata

The page read the source's EXIF, XMP, colour profile and DPI from its bytes, encoded the picture
from a canvas as today, and put those four back into the encoded file. Sources: a JPEG (EXIF with
a camera, a date, a position; XMP with a title and a rating; an sRGB profile of 22,944 bytes; 300
DPI), a PNG (`eXIf`, `iCCP`, `pHYs`) and a WebP (`EXIF`, `XMP `, `ICCP`). Each was written as all
three types, with and without the position: 18 files in each browser.

| Into | Where it goes                                                        |
| ---- | -------------------------------------------------------------------- |
| JPEG | `APP1` (EXIF), a second `APP1` (XMP), `APP2` (the profile, in parts) |
| PNG  | `iCCP`, `pHYs`, `eXIf`, and `iTXt` named `XML:com.adobe.xmp`         |
| WebP | a `VP8X` header with its flags, then `ICCP`, `EXIF`, `XMP `          |

- **All 36 files decode** in the browser that wrote them and in Pillow. exiv2 read the camera, the
  date, the title and the rating from each one whose source had them, and the position where it
  was kept. Pillow read the profile from each, and 300 DPI from the JPEGs.
- **The cost is the metadata's own size**: 25,381 bytes on the JPEG, most of it the profile. No
  time worth measuring. The scratch code that reads and writes the three containers is 173 lines.
- **The EXIF block is carried whole**, so the offsets inside it (a camera's own notes among them)
  stay right. One value in it is changed: the orientation tag is set to 1, since the pixels are
  written upright.
- **Dropping the position by unlinking it is not enough.** With the pointer to the position
  replaced, exiv2 and Pillow report none, and the latitude and longitude are still in the file's
  bytes. Writing zeros over the position's directory and the values it points at (102 bytes
  here) removes them: exiv2 then reads the other ten values with no warning, and Pillow opens the
  file. A build does the second.

Reasoned from the formats, not run:

- **The embedded thumbnail must go when metadata is kept.** A camera's EXIF holds a small copy of
  the picture as it was taken. Carried across a crop, it shows what was cropped out.
- **The EXIF's own width and height go stale** after a crop or a resize, and want rewriting.
- **XMP can hold the position too**, and its own copy of the orientation. "Without the position"
  has to edit the XMP packet, or drop it.
- **A PNG made from a JPEG gets no `pHYs`** unless the build writes one from the EXIF's
  resolution: Pillow read no DPI from those files, though the EXIF inside them still says 300.
- **IPTC was not carried.** The JPEG source had an IPTC block (`APP13`), and the page did not read
  it. A build names what it keeps, and anything else is dropped as today.

### 5. Colour beyond sRGB

Three routes, tried with a Display P3 picture (as a PNG and as a JPEG) and an Adobe RGB JPEG. Each
has a patch whose stored value is (200, 100, 50), and patches of pure red and pure green.

| Route                                                       | Chromium                         | Firefox                          |
| ----------------------------------------------------------- | -------------------------------- | -------------------------------- |
| a. The default canvas, as today                             | sRGB: (215, 93, 31), no way back | the same                         |
| b. Decode with no conversion, put the source's profile back | values and profile as the source | values and profile as the source |
| c. A canvas made for Display P3                             | kept, and it writes the profile  | an sRGB canvas, as route a       |

- **Route b works in both.** `createImageBitmap(blob, { colorSpaceConversion: 'none' })` gave the
  stored values in both browsers. Drawn, encoded, and written with the source's own profile put
  back (the same code as finding 4), the files read in Pillow with the source's values and the
  source's profile: exact as PNG, within one level as JPEG at quality 1. Both the Display P3 and
  the Adobe RGB picture.
- **Route c is Chromium's alone**, and it is right only for Display P3. The Adobe RGB picture was
  converted into Display P3, and its pure green, which Display P3 cannot hold, was clipped (its
  red came back 0).
  Firefox gave an sRGB canvas with no error.
- **Route b's cost is in the editor, not the encoder.** A canvas holding unconverted values is
  shown as if it were sRGB, so a wide-gamut picture would look duller on screen while it is
  edited. The editor would hold two decodes: the converted one to show, the unconverted one to
  save, with each edit played on both. That holds while every edit is geometry (turn, flip, crop,
  resize). An edit that draws or changes colour would break it.
- **16-bit is Chromium's alone.** A 16-bit PNG came back 8-bit from the default canvas in both. A
  Chromium canvas asked for `colorType: 'float16'` wrote a 16-bit PNG; Firefox ignored the
  setting. `colorSpace: 'rec2020'` is refused by both.

### 6. An encoder of our own

The jSquash packages (the encoders of Squoosh, as WebAssembly; Apache-2.0 by their
`package.json`) were installed in scratch and run in the page, on one thread.

| Encoder             | WebAssembly, kB (gzip) | 1200×800, ms | 4000×3000, ms  | Against the browser's                                       |
| ------------------- | ---------------------- | ------------ | -------------- | ----------------------------------------------------------- |
| MozJPEG, quality 92 | 246 (57)               | 394 to 450   | 4,032 to 4,209 | progressive; 19 to 26% smaller than Firefox's, 2 dB further |
| MozJPEG, quality 80 | the same               | 225 to 233   | 1,840 to 2,152 | 11 to 28% smaller, and about 1 dB closer                    |
| libwebp, quality 92 | 275 (111)              | 180 to 196   | 1,735 to 1,876 | the same size: the browsers use it already                  |
| AVIF, quality 50    | 3,404 (1,090)          | 650 to 667   | 3,085 to 3,189 | at 1200×800, a JPEG's closeness at 0.8 in 29% of its bytes  |
| JPEG XL, default    | 1,332 (502)            | 712 to 750   | not run        | both browsers here decode it                                |
| OxiPNG, level 2     | 160 (74)               | 797 to 932   | 8,330 to 9,004 | the same pixels, 12 to 30% smaller                          |

The browsers' own JPEG takes 5 to 11 ms and 66 to 124 ms for the same two pictures.

- **WebAssembly is refused by the page policy today**, in both browsers. Under the local host's
  `script-src 'self'` the encoder failed with a `CompileError`; with `'wasm-unsafe-eval'` added it
  ran. That source allows WebAssembly to compile and does not allow `eval`. The PDF preview
  already lives inside this rule (`packages/formats/pdf/src/worker/fallbacks.ts`: "neither host's
  policy lets the worker compile it"). So any encoder of our own is first a policy change in the
  local host and in Context Manager.
- **MozJPEG's gain is small.** It is the only way to a progressive JPEG and to a chosen colour
  resolution. At quality 80 it gives 11 to 28% in bytes, about 1 dB closer; at 92 it sits between
  the two browsers' files. It takes two to four seconds on a 12-megapixel picture, which wants a
  worker and a progress bar.
- **libwebp gives nothing**: its file at 92 was the size of the browser's.
- **AVIF is the real gain**, and the heaviest: a megabyte to fetch, compressed, the first time it
  is used, and three seconds for 12 megapixels.
- **The licences of the encoders inside the packages were not read here.** A build reads them
  first.

### 7. Where the dialog lives

Today (`packages/hosts/local/src/client/pane.ts`, `saveCopy`): the host's "Save a copy" button
asks the editor for the copy's ending (`getSaves().copy`), asks for a path with that ending in the
explorer's dialog, then writes what `getBytes('copy')` answers as a new file. The editor chooses
the type: the source's own (`kinds.ts`).

The contract already has what Export As needs. `saves-change` tells the host that
`getSaves()` now answers otherwise. So:

- **The settings live in the editor.** A group in its bar, or a panel it opens: the type, the
  quality where the type has one, the size the file will be, and the ticks for metadata. These
  are the picture format's own, and a second host would not write them again.
- **Choosing a type changes `getSaves().copy`**, and the editor sends `saves-change`.
- **The host's dialog and write are used as they are.** It asks for the path with the new ending
  and writes what `getBytes('copy')` answers, which the editor encodes with its settings.

No change to `BytesEditorElement`, to the local host's server, or to Context Manager, except the
words on the host's button if it is to read "Export as…". The image editor has no dialog of its
own today (its resize is fields in its bar), so a panel would be its first.

The other way, a dialog the host draws from a description of the settings that the editor gives,
puts a settings schema in the contract and a renderer in every host. Not recommended.

`showSaveFilePicker` is in Chromium and not in Firefox. Nothing here needs it: the host writes.

### 8. Sound and film

Looked at only as far as one question: `VideoEncoder` says it can encode AV1, VP9 and H.264 in
both browsers here, and H.265 in neither. `AudioEncoder` was not asked. An export of sound or film
has settings of another shape (a codec, a bit rate, a size, a frame rate), takes minutes and not
milliseconds, and needs a file container written, which the browser does not do for an encoder's
output. What they would share with a picture is the flow of finding 7 (the editor owns its
settings, the host asks for the path and writes), not the dialog's fields. That is for their own
spike when they have editors.

## Recommendation

Build Export As in three steps, each its own task, with no dependency in any of them:

1. **Export As with what the browsers do.** In the editor: the type (PNG, JPEG, WebP), a quality
   for JPEG and for lossy WebP, lossless WebP as a tick, and the size the file will be. It opens
   on today's values, so accepting it as it stands writes what "Save a copy" writes now. A type
   the browser answers with a PNG is left out of the list (Safari and WebP, which the editor
   already asks once).
2. **Keep the metadata.** A tick, and under it "without the position". The build zeroes the
   position's bytes, drops the thumbnail, rewrites the stored size, and says in the README what it
   keeps (EXIF, XMP, the profile, the DPI) and what it does not (IPTC).
3. **Keep the colour profile**, by route b of finding 5. Last, since it changes how the editor
   holds a picture, and it is right only while every edit is geometry.

Leave out: an encoder of our own (finding 6), 16-bit, and a Display P3 canvas.

### Questions for Jamie

Each has the answer recommended here. None is ruled.

**Ruled 2026-12-21 (Jamie).** 1: in the image format's editor. 2: one button. 3: off at first.
4: not now, with stb or another C library compiled to WebAssembly in a background worker as
options for a later spike. 5: not in the first pass; other profiles can be seeds of their own.
His words are on the pool's seed,
[Export As with its settings](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/export-as-with-its-settings.md), which is
steps one and two; the profile and the encoder are seeds beside it.

1. **Where the settings live.** Recommended: in the editor, with the host's path dialog and write
   used as they are (finding 7).
2. **One button or two.** Recommended: one. "Save" stays as it is, and "Save a copy" becomes
   "Export as…", opening on today's values. The other way keeps "Save a copy" with no questions
   and adds Export As beside it.
3. **What the metadata tick starts as.** Recommended: off, as a save drops it today; and when it
   is on, the position starts off too.
4. **An encoder of our own.** Recommended: not now. If one is wanted later, AVIF first, and it
   starts with the policy change in both hosts.
5. **Colour beyond sRGB.** Recommended: step 3 above, after the first two have been used, and
   only if the two decodes are worth their cost to him.

## What was not tried

- **Safari.** Nothing here ran in it. The README says it writes no WebP. Whether it honours
  `colorSpaceConversion: 'none'`, where its JPEG changes colour resolution, and whether its canvas
  holds Display P3 are all for a Mac. The scratch page is one static folder and can be served for
  that.
- **Playwright's WebKit build**: not on this box at the version this Playwright wants, and not
  fetched. It is not Safari either.
- **A camera's own files.** The samples were made with tools. A camera's notes, an embedded
  thumbnail, XMP too long for one block, and IPTC were not carried or not present.
- **A JPEG with a gain map** (an HDR photo from a phone), a CMYK JPEG, a moving picture.
- **WebP in route b**, though finding 4 wrote a profile into WebP files.
- **AVIF by way of `VideoEncoder`**, with the file's container written by hand.
- **WebAssembly on more than one thread**, which needs the page isolated from other origins.
- **Context Manager's policy** was not read here; the PDF preview's note is the source for it.
- **`AudioEncoder`**, and any export of sound or film.

## References

- The seed: [Export As, with its settings](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/export-as-with-its-settings.md).
- The first spike: [the image editor in the page](../../../stage7/phase1/spikes/the-image-editor-in-the-page.md),
  its findings 2 (the encoders) and 4 (colour).
- The brief: [basic media editors](../../../stage7/phase1/briefs/basic_media_editors.md), its fourth
  question.
- `packages/formats/image/README.md`, "What a save does to a picture".
- `packages/formats/image/src/editor/kinds.ts`: the types and qualities written today.
- `packages/common/src/contracts.ts`: `BytesEditorElement`, `BytesSaves`, `saves-change`.
- `packages/hosts/local/src/client/pane.ts`: `saveCopy`. `packages/hosts/local/src/server/page.ts`:
  the page policy.
- The scratch page, its runner and every written file are on the agent's box under
  `~/.cache/claude-scratch/export-spike`, not in the repository.
