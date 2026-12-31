---
column: done
pr: 229
completed: 2026-12-03
created: 2026-12-03T11:00:00-07:00
tags: [formats, image, spike]
---

> Tech-spike working notes: capture the question, what you find, and where it points — enough that a
> brief can be distilled from it later. Keep it honest about uncertainty; link sources. The
> `column:` frontmatter above drives this file's card on the task board (absent for pooled spikes).

# Spike: the image editor in the page

## Question

The [brief for stage 7](../briefs/basic_media_editors.md) puts a very basic image editor first:
open a picture, crop it, resize it, turn or flip it, save it. The
[spike on writing bytes](../../../stage6/phase6/spikes/writing-bytes-through-the-storage-port.md)
settled how the host writes the file and what the editor answers to (`setSource(url, name)`,
`getBytes(): Promise<{ bytes: Blob, edit }>`, `markSaved`, `dirty-change`). This spike asks what
the editor itself can do in the page with a canvas and the browser's own decoders and encoders, in
Chromium and in Firefox: what it can read, what it can write back, what a save loses, how large a
picture it can hold, and how long the work takes.

Its findings inform the brief's open questions 3 to 5. Jamie ruled on those questions on
2026-12-03, while the spike ran:

- Save writes over the file, and "Save a copy" writes beside it.
- The first version saves a small, easy set of formats. A kept table says, for each format, what is
  shown and what can be saved. Adding a format later must stay possible. No moving pictures this
  stage.
- One fixed JPEG quality. Export settings ("Export As" with a dialog) are a later spike.
- SVG gets a source view only. Full editing waits.
- This stage is the local host alone.

So this card gives that table, a quality, and the browsers' limits. It does not reopen those
rulings.

## Findings

Run on 2026-12-03 on this machine: Linux (Fedora 44), an Intel i9-9900K (8 cores, 16 threads),
46 GB of memory, the trial files on btrfs. Browsers from Playwright 1.65's install, headless:
**Chromium 158.0.8127.18** (the full build, `channel: 'chromium'`; its WebGL reports SwiftShader,
so it had no real GPU) and **Firefox 159.0** (Playwright's build). Playwright's Firefox profile
turns colour management off (`gfx.color_management.mode` 0, in its `playwright.cfg`). The runs put
back Firefox's own default, 2, except where a finding says so. Safari: not run.

Each finding says **run** (what, where), **read** (which file) or **reasoned** (neither). Every
number is one run unless it says otherwise. Where two browsers differ by less than a factor of two,
take it as noise.

The rig is outside the repository, in `~/.cache/claude-scratch/image-spike-trial/`:

- **A trial server** (`server.mjs`, `node:http`). It serves a page, a script, a worker and the test
  pictures. Every response carries the local host's `PAGE_POLICY` from
  `packages/hosts/local/src/server/page.ts`, copied, plus `frame-ancestors 'none'`, as its
  `content-security-policy` header. It also takes the files the page writes, so they can be checked
  on disk. Two more local servers count requests: plain HTTP on another port, and HTTPS with a
  self-signed certificate.
- **A trial page** (`site/tests.js`, `site/worker.js`). It listens for `securitypolicyviolation`
  events. The driver (`run.mjs`) launches each browser through Playwright, calls one test, and
  saves the result as JSON. It also samples the browser's memory: the resident memory (RSS) of all
  the browser's processes, every 25 ms.
- **Test pictures** made with ImageMagick 7.1.2, ffmpeg (libaom for AVIF), exiv2 0.28.9 and
  Pillow 12.3 (`gen/`). `exiftool`, `jpegtran`, `cwebp` and `avifenc` are not installed, so
  metadata was read with exiv2 and Pillow. A Display P3 colour profile was made by changing the
  primaries in colord's `sRGB.icc`. Pillow converts with it as expected: P3 (200,100,50) becomes
  sRGB (215,93,31).

### 1. Reading

**Run.** Each test picture is 120×80, in four solid quarters: red, green, blue and white. Each was
read four ways. `createImageBitmap` was given the fetched `Blob`. An `<img>` was loaded from the
URL, and another from a `blob:` URL; each was drawn to a canvas. `createImageBitmap` was also given
the `<img>`.

- **JPEG, PNG, GIF, WebP, AVIF and BMP:** all four ways give the right pixels at the right size,
  in both browsers. Nothing was refused, and no canvas was tainted (made unreadable).
- **SVG:** `createImageBitmap` refuses an SVG `Blob` in both browsers ("could not be decoded").
  Only an `<img>` reads it. See finding 10.
- **Moving pictures** (a GIF, a WebP and a PNG, each with three frames: red, green, blue, 300 ms
  each). Every canvas route gives the **first frame only**, in both browsers. That holds for
  `createImageBitmap` of the `Blob` or of the `<img>`, and for drawing the `<img>` at 0, 450 and
  750 ms. That matches the HTML standard's rule for drawing a moving picture, as far as I know (not
  re-read for this card).
  - **`ImageDecoder`** (WebCodecs) exists in both browsers. It gave `frameCount: 3` and each
    frame's colour for all three files.
  - For still pictures it gave `frameCount: 1` in both. Chromium reports `animated: true` for any
    GIF, still or not; Firefox reports `false` for a still GIF. So `frameCount > 1` is the test
    that works in both.
  - **A moving PNG and a moving WebP have the same endings as still ones,** so only the content can
    tell them apart.
- **A 16-bit PNG** (grey; for each step, high byte `i` and low byte 255) comes back with 8 bits per
  channel. Chromium keeps the high byte, so `i`. Firefox rounds, so `i` or `i + 1`. Chromium 158
  also has `getImageData(…, { pixelFormat: 'rgba-float16' })` and a canvas made with
  `colorType: 'float16'`. A float16 canvas writes a 16-bit PNG, but the picture has already lost
  its low byte when decoded: 100 came back as 25,696 out of 65,535, against 25,855 in the file.
  Firefox has neither.

### 2. Writing

**Run.** A 256×256 canvas holding a photo-like picture was written with `canvas.toBlob` and
`OffscreenCanvas.convertToBlob`. Each type was asked for, with no quality and with 0.1, 0.5, 0.92
and 1. For each answer the card records its type, its size and its first bytes.

| Asked for                 | Chromium 158                                       | Firefox 159                                                          |
| ------------------------- | -------------------------------------------------- | -------------------------------------------------------------------- |
| `image/png`               | PNG; quality ignored                               | PNG; quality ignored                                                 |
| `image/jpeg`              | JPEG; quality honoured; default 0.92               | JPEG; quality honoured; default 0.92                                 |
| `image/webp`              | WebP; lossy below 1, **lossless at 1**             | WebP; lossy below 1, **lossless at 1**                               |
| `image/bmp`               | **PNG**                                            | **BMP** (24-bit); quality ignored                                    |
| `image/avif`, `image/gif` | **PNG**                                            | **PNG**                                                              |
| `image/heic`, `image/jxl` | **PNG**                                            | **PNG**                                                              |
| What it adds to the file  | an sRGB colour profile in JPEG and WebP; no others | nothing in JPEG and WebP; a `deBG` chunk, not a standard one, in PNG |
| JPEG colour (at 0.92)     | 4:2:0 (colour at half resolution)                  | 4:4:4 (colour at full resolution)                                    |

- **A type the browser cannot write comes back as PNG, silently.** Only the `Blob`'s `type` (or
  its first bytes) says so. Both APIs behave alike.
- **One difference between the APIs.** Chromium's `convertToBlob` with no quality wrote a JPEG and
  a WebP the size of quality 1 (97,417 and 108,980 bytes). `toBlob` with no quality wrote them at
  its defaults (21,907 bytes, which is 0.92's size; and 10,404 bytes for WebP). So pass the quality
  every time.
- **The same canvas written twice gives the same bytes**, in PNG, JPEG and WebP, in both browsers.
- **What each encoder honours,** as input for the later export spike: the quality, for JPEG and
  WebP only. WebP at 1 is lossless. The two calls take a type and a quality and nothing more, so
  chroma subsampling, progressive JPEG, PNG compression, bit depth and metadata cannot be set. Beyond that, Chromium's `display-p3` canvas tags
  its output with a P3 profile, and its float16 canvas writes a 16-bit PNG (finding 4 and finding 1).

### 3. Orientation

**Run.** The pixels of the four-quarter picture were stored landscape in three JPEGs, with EXIF
orientation 1, 5 (a mirror across the diagonal) and 6 (a turn of 90° clockwise).

- **Every route applies the tag, in both browsers.** That covers `createImageBitmap` with no
  option, with `imageOrientation: 'from-image'`, and with `'none'`; `<img>`; `createImageBitmap`
  of the `<img>`; and `ImageDecoder` (see finding 6). For tag 6 each gives 80×120, laid out as
  blue, red / white, green.
- **`'none'` behaves as `'from-image'`** in both. `'flipY'` flips the picture top to bottom after
  the tag is applied.
- **An `<img>` styled `image-orientation: none`** lays out unturned (120×80), but drawn to a canvas
  it is still turned, in both.
- **What a save writes** (run, then read with exiv2 and Pillow): the turned pixels (80×120) and
  **no orientation tag**. So the written file looks the same as the one opened, in any viewer.
  Every route gives the editor the picture as the person sees it, and a turn the editor makes is on
  top of that. Nothing in the browser can fight the editor's own turn.
- **A lossless turn by the tag alone** (run). The page rewrote the orientation value of a JPEG
  from 1 to 6, about 30 lines of byte work and nothing decoded. Both browsers then showed the file
  turned, in every route. The bytes of the picture are untouched, and so is everything else in the
  file. The eight values of the tag cover every turn and flip. It needs an EXIF block to hold the
  tag. A file without one would need a block written in (reasoned, not tried). A viewer that ignores
  the tag would show the file unturned (reasoned). The browsers tried do not.

### 4. What a round trip drops

**Run.** `meta.jpg`, `meta.png` and `meta.webp` carry what a camera writes: EXIF (camera make and
model, date taken, GPS position), XMP (a title, a rating), an sRGB ICC profile (the colour
profile), and 300 DPI. The PNG also has text chunks. Each was decoded, drawn to a canvas, written
back in its own type at 0.92, and read with exiv2 and Pillow.

- **Everything is dropped, in both browsers.** EXIF (camera, date and **GPS** among it), XMP, PNG
  text chunks and DPI all go. The JPEG's density goes back to "no unit". The only thing written is
  a colour profile, by Chromium alone: sRGB into JPEG and WebP; P3 into PNG, JPEG and WebP from a
  `display-p3` canvas. Firefox writes no profile.
- **Wide gamut** (a P3-tagged PNG and JPEG with four patches in P3 values: pure red, pure green,
  (200,100,50) and grey):
  - **On an sRGB canvas** (the default in both) the colours are converted to sRGB: (200,100,50)
    becomes (215,93,31), as Pillow converts it. The written file says sRGB, or carries no profile,
    which is read as sRGB. So a colour inside sRGB stays within a level of what it was. **A colour
    outside sRGB is clipped:** P3's pure red is saved as sRGB's pure red, a duller red on a
    wide-gamut screen.
  - **Chromium's `display-p3` canvas** keeps the P3 values (200,100,50) and tags the written file
    "Display P3". Read back, it gives the same colours as the original.
  - **Firefox has no `display-p3` canvas.** It answers `colorSpace: 'srgb'` when asked for one.
  - With Playwright's own setting (colour management off), Firefox did not convert at all. It drew
    the P3 values (200,100,50) as if they were sRGB. That is a test setting, not what a person's
    Firefox does. The second Firefox run, with mode 2, converted as above.

### 5. Loss

**Run.** A photo-like 1200×800 picture (fractal noise, film-grain noise, lines and text; detail a
JPEG finds hard) was saved by ImageMagick as a JPEG at 92 (4:2:0) with the camera metadata. In the
page it was decoded, drawn, encoded at a fixed quality, and the result decoded again, 20 times.
At generations 1, 2, 5, 10 and 20 the decoded pixels were compared with the browser's own decode
of the original.

How it was measured: PSNR over R, G and B of every pixel,
`10·log10(255² / mean squared error)`; higher is closer, and above about 40 dB a difference is
hard to see (a rule of thumb, not measured here). The mean absolute error is in levels of 255.
"Turn" means a 90° turn before every encode, compared after turning back.

| No edit, 1200×800, source at 92 | Chromium: 1 save | 20 saves    | Firefox: 1 save | 20 saves    |
| ------------------------------- | ---------------- | ----------- | --------------- | ----------- |
| quality 0.8                     | 34.4 dB, 123 kB  | 34.1 dB     | 34.4 dB, 128 kB | 34.1 dB     |
| quality 0.92                    | 49.9 dB, 279 kB  | 42.4 dB     | 47.8 dB, 351 kB | 46.8 dB     |
| quality 0.95                    | 44.1 dB, 338 kB  | 39.3 dB     | 44.8 dB, 459 kB | 44.6 dB     |
| quality 1.0                     | 54.7 dB, 861 kB  | 51.9 dB     | 54.7 dB, 977 kB | 51.9 dB     |
| 0.92 with a turn each time      | 45.1 dB          | 40.0 dB     | 44.4 dB         | 42.9 dB     |
| 0.92, turn, **1201×801**        | 38.6 dB          | **27.9 dB** | 39.1 dB         | **28.1 dB** |
| WebP 0.92 (lossy)               | 41.4 dB, 267 kB  | 37.6 dB     | 41.4 dB, 267 kB | 37.6 dB     |
| WebP 1.0 (lossless)             | exact, 1,240 kB  | exact       | exact, 1,153 kB | exact       |

The original is 303 kB.

- **Loss depends on the source's own quality as much as on the setting** (run, two more sources).
  Re-saving at a setting that matches how the file was made loses little. That is why Chromium's
  0.92 (4:2:0, the same tables as the source) beats its 0.95 on this source.
  - A source made at **97** (4:2:2, 655 kB) re-saved once at 0.92 drops to 34.4 dB (Chromium,
    268 kB) or 36.2 dB (Firefox, 424 kB). At 0.95 it gives 35.6 dB or 39.0 dB.
  - A source at **82** (148 kB) re-saved at 0.92 keeps 47.9 dB or 47.3 dB, but grows to 182 kB or
    275 kB.
  - A camera's own tables were not tried.
- **Most of the loss is in the first save; later saves add little,** except for one case. A turn
  of a picture whose sides are not a multiple of 16 moves the 8×8 or 16×16 blocks against the
  picture each time. So loss builds up with every save: 1201×801 fell to about 28 dB after 20 saves
  in both browsers, where 1200×800 stayed at 40 dB or more.
- **A save with no edit can be skipped** (reasoned). The encoder gives the same bytes each time
  (finding 2), but they are not the file's bytes, so writing them changes the file and loses a
  little. The editor's `dirty-change` already says whether anything changed. If the edits are kept
  as one net transform (crop box, size, quarter-turns, flips), four turns or two flips come back to
  "nothing to save".
- **A lossless route for a JPEG.**
  - **Turns and flips:** the orientation tag (finding 3, run). It keeps every byte of the picture
    and all its metadata.
  - **Crop:** a cut on the 8×8 or 16×16 block grid can be lossless, as `jpegtran` does on the coded
    blocks. That is libjpeg-turbo's C tool, under the IJG, BSD and zlib licences (from what I know,
    not read here). I know of no maintained npm package that brings it to the page as WebAssembly.
    I did not search the registry and installed nothing.
  - **Resize:** always re-encodes.

### 6. Size limits and cost

**Largest canvas** (run, a binary search on `<canvas>` and on `OffscreenCanvas`, which agree):

|                         | Chromium 158                                                                                                                                                               | Firefox 159                                                                                                                                            |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Width or height         | 65,535                                                                                                                                                                     | 65,535                                                                                                                                                 |
| Area                    | 268,435,456 px (2²⁸; 16,384 square)                                                                                                                                        | about 536.8 M px (23,168 square)                                                                                                                       |
| Area at 65,535 wide     | × 4,096 high                                                                                                                                                               | × 8,191 high                                                                                                                                           |
| How one size over fails | **silently**: a context, drawing that does nothing, `getImageData` all zeros, `toBlob` gives `null`, `toDataURL` gives `"data:,"`; `convertToBlob` throws `IndexSizeError` | a context, drawing that does nothing, `getImageData` and `convertToBlob` throw `NS_ERROR_FAILURE`, `toBlob` gives `null`, `toDataURL` gives `"data:,"` |

Nothing throws when the canvas is made. An editor must check the size itself.

**Time and memory** (run twice; the second run is given, and the two runs agree within 40%). Each
test was a photo-like JPEG with noise, at 4000×3000, 6000×4000, 8000×6000 and 12000×8334. Each step
was timed:

- **decode:** `createImageBitmap` of the fetched `Blob`;
- **draw:** the bitmap drawn to a canvas;
- **turn:** a 90° turn into a second canvas;
- **half:** a resize to half with `imageSmoothingQuality: 'high'`;
- **JPEG** at 0.92, and **PNG**.

Each step ends with a one-pixel `getImageData` so the drawing is done. In "main" all of it runs in
the page. In "worker" the same code runs with `OffscreenCanvas` in a worker served from the page's
origin.

"Stall" is how late a 10 ms timer on the page's main thread ran, at most: what a person would feel
as a frozen page. "Memory" is the most the browser's processes grew during the run.

| Chromium, ms   | decode | draw | turn  | half | JPEG  | PNG   | stall, main | stall, worker | memory    |
| -------------- | ------ | ---- | ----- | ---- | ----- | ----- | ----------- | ------------- | --------- |
| 12 MP, main    | 54     | 21   | 136   | 71   | 106   | 583   | 130         |               | +142 MB   |
| 12 MP, worker  | 63     | 20   | 133   | 69   | 88    | 463   |             | 0             | +143 MB   |
| 24 MP, main    | 104    | 39   | 262   | 134  | 214   | 1,352 | 261         |               | +268 MB   |
| 24 MP, worker  | 105    | 41   | 268   | 137  | 178   | 934   |             | 0             | +269 MB   |
| 48 MP, main    | 223    | 76   | 553   | 263  | 526   | 3,031 | 554         |               | +521 MB   |
| 48 MP, worker  | 205    | 79   | 573   | 270  | 350   | 1,771 |             | 0             | +522 MB   |
| 100 MP, main   | 449    | 158  | 1,206 | 554  | 1,054 | 7,765 | 1,215       |               | +1,069 MB |
| 100 MP, worker | 420    | 163  | 1,218 | 566  | 730   | 3,708 |             | 0             | +1,069 MB |

| Firefox, ms    | decode | draw | turn  | half | JPEG | PNG   | stall, main | stall, worker | memory    |
| -------------- | ------ | ---- | ----- | ---- | ---- | ----- | ----------- | ------------- | --------- |
| 12 MP, main    | 74     | 21   | 140   | 15   | 111  | 769   | 141         |               | +156 MB   |
| 12 MP, worker  | 76     | 42   | 157   | 19   | 86   | 622   |             | 72            | +150 MB   |
| 24 MP, main    | 119    | 41   | 277   | 29   | 171  | 1,235 | 280         |               | +305 MB   |
| 24 MP, worker  | 123    | 80   | 317   | 37   | 173  | 1,247 |             | 112           | +286 MB   |
| 48 MP, main    | 234    | 82   | 599   | 56   | 338  | 2,291 | 604         |               | +603 MB   |
| 48 MP, worker  | 236    | 162  | 664   | 73   | 403  | 2,348 |             | 222           | +597 MB   |
| 100 MP, main   | 480    | 172  | 1,236 | 117  | 704  | 4,732 | 1,249       |               | +1,217 MB |
| 100 MP, worker | 477    | 334  | 1,450 | 154  | 715  | 4,716 |             | 462           | +1,270 MB |

- **Memory** is about 10 to 13 bytes a pixel at its peak, in both: the decoded picture, the canvas
  and the turned canvas each hold 4 bytes a pixel.
- **The turn is the slowest edit:** about 12 ms a megapixel, in both. In the page it freezes the
  main thread for that long.
- **Chromium decodes off the main thread.** It froze the page while drawing, turning, resizing,
  and for part of `toBlob`. In a worker the page did not stall at all. `toBlob` for PNG on the
  main thread took twice as long as `convertToBlob` in a worker.
- **Firefox decodes `createImageBitmap` on the main thread, even when a worker asks.** In worker
  mode every stall fell inside the worker's decode step: 72, 112, 222 and 462 ms. So the worker
  frees the page in Firefox except for the decode.
  - **`ImageDecoder` in a worker avoids it** (run, 24 MP and 100 MP): the worst stall was 1–2 ms
    in both browsers. The 100 MP decode took 417 ms in Chromium and 465 ms in Firefox.
  - `ImageDecoder` applies the orientation tag (Chromium reports `rotation: 90`; Firefox hands
    back turned pixels) and converts colour to sRGB, in both (run, finding 3's files and the P3
    PNG).
- **Firefox's "half" is fast because it ignores the quality asked for** (finding 7).
- **What these numbers do not cover:** headless runs, and Chromium had no real GPU. In a person's
  browser, drawing may run on the GPU, and the times may differ either way. Not run.

### 7. Resize quality

**Run.** A zone plate (rings that get finer toward the edges, 6000×4000) was shrunk to 800×533,
7.5 times smaller. Each result was compared with ImageMagick's Lanczos resize, which filters
properly. Two measures:

- **PSNR against that reference.**
- **Moiré:** the standard deviation outside 100 px from the centre. There the rings are finer than
  800 px can hold, so a good resize is flat grey and scores near 0; the reference scores 0.6.
  False rings (moiré) raise the number.

| Method                                                | Chromium            | Firefox                |
| ----------------------------------------------------- | ------------------- | ---------------------- |
| `drawImage`, smoothing off                            | 9.3 dB, moiré 89.8  | 11.6 dB, moiré 68.0    |
| `drawImage`, `imageSmoothingQuality: 'low'`           | 11.6 dB, moiré 68.0 | 11.6 dB, moiré 68.0    |
| `drawImage`, `'medium'` or `'high'`                   | 28.3 dB, moiré 8.3  | 11.6 dB, moiré 68.0    |
| `createImageBitmap(bitmap, { resizeQuality: 'low' })` | 11.7 dB, moiré 67.6 | 11.7 dB, moiré 67.6    |
| `createImageBitmap`, `'medium'` or `'high'`           | 28.3 dB, moiré 8.3  | **54.5 dB, moiré 0.6** |
| Halving step by step, `'low'` (Firefox: any quality)  | 24.8 dB, moiré 13.3 | 24.8 dB, moiré 13.3    |

- **Chromium's medium and high** give exactly what halving step by step at `'high'` gives, so they
  look like a halving filter: faint false rings, and a little soft.
- **Firefox's `drawImage` ignores the quality asked for, and even smoothing off.** It aliases
  heavily. Its `createImageBitmap` at medium or high matches Lanczos.
- **So `createImageBitmap` with `resizeQuality: 'high'` is the one call that resizes well in both.**
  It took 8 ms in Chromium and 86 ms in Firefox here. A zone plate is the worst case. A photo shows
  less, but fine patterns (fabric, fences, text) moiré the same way (reasoned).

### 8. Transparency

**Run.**

- **Written as JPEG, a clear pixel becomes black, in both.** A half-clear red (255,0,0 at 128)
  becomes dark red, (126,1,0) in Chromium and (128,0,0) in Firefox. That is the colour laid over
  black. PNG and WebP keep alpha, the clear pixels' hidden colour aside: it becomes 0,0,0.
- **Semi-transparent pixels do not survive bit for bit.** The test PNG holds every alpha with
  varied colours. Read through a canvas and written as PNG, it keeps every alpha value exactly,
  but the colour drifts the more transparent a pixel is. The canvas stores colour multiplied by
  alpha ("premultiplied"). `premultiplyAlpha: 'none'` changes nothing.

  | Colour error after one PNG round trip, levels of 255 | Chromium  | Firefox    |
  | ---------------------------------------------------- | --------- | ---------- |
  | alpha 128–254                                        | at most 1 | at most 2  |
  | alpha 64–127                                         | at most 2 | at most 4  |
  | alpha 16–63                                          | at most 8 | at most 16 |
  | alpha 1–15                                           | up to 127 | up to 254  |

  Chromium gives the same pixels on a second round trip. **Firefox drifts again on each one.**
  Changed pixels with alpha 128–254 rose from 19,055 to 32,158 of 32,512 after a second trip.
  Errors at alpha below 16 are in pixels that are nearly invisible (reasoned).

### 9. Crop, flip, turn

**Run, both browsers.** On the four-quarter PNG, each operation was checked at the four corner
pixels. Every pixel was also checked to be one of the pure colours, with nothing blended:

- a crop by `drawImage`'s source rectangle;
- a horizontal and a vertical flip (`translate` + `scale(-1, 1)`);
- turns of 90°, 180° and 270° (`translate` + `rotate`).

All six gave the expected corners and only pure colours. On a 1201×801 photo, four turns of 90°
and two flips gave back the original bit for bit. These are exact pixel moves, with no blending.

### 10. SVG

**Run, briefly.**

- `createImageBitmap` refuses an SVG `Blob` in both browsers.
- Through `<img>`, an SVG with a size draws at that size, and the canvas stays readable.
- With no size and no `viewBox`, both browsers give 300×150.
- With only a `viewBox`, Chromium gives 225×150. Firefox reports 300×200 but draws 226×150, 37 px
  from the left.
- Chromium taints the canvas for an SVG with `<foreignObject>`; Firefox does not.
- **An image the SVG names is never loaded:** not same-origin, not over HTTP, not over HTTPS. No
  request reached either counting server. Its script did not run.

So a raster edit of an SVG is possible only as a picture made from it, at a size the browser picks,
and its shapes and text are lost. The source view alone, as decided, is right.

### 11. Under the page policy

**Run, both browsers.** None of findings 1 to 10 raised a policy violation or a console error.
Probed on purpose:

| Probe                                                                           | Both browsers                                                       |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `<img>` from `blob:` or `data:`                                                 | loads (`img-src` allows them)                                       |
| `fetch()` of a `blob:` or `data:` URL                                           | **refused** by `connect-src 'self'`, in the page and in the worker  |
| `new Worker('/worker.js')`, classic or module                                   | runs                                                                |
| `new Worker()` from `blob:` or `data:`                                          | **refused** (`worker-src`, which falls back to `script-src 'self'`) |
| In the worker: `fetch`, `createImageBitmap`, `OffscreenCanvas`, `convertToBlob` | all work                                                            |
| A `Blob` sent to the worker by `postMessage`                                    | decodes                                                             |

So the editor hands `Blob`s around, never `blob:` URLs to `fetch`. Its worker, if it has one, is a
file served from the host's origin (the worker's response carried the same policy header here).

## Recommendation

**The formats.** The kept table, from findings 1, 2 and 10:

| Ending          | Shown, Chromium / Firefox        | Written back, Chromium  | Written back, Firefox   | First version                                         |
| --------------- | -------------------------------- | ----------------------- | ----------------------- | ----------------------------------------------------- |
| `.jpg`, `.jpeg` | yes / yes                        | yes                     | yes                     | **Save over**, at 0.92                                |
| `.png`          | yes / yes (16-bit read as 8-bit) | yes                     | yes                     | **Save over** (8-bit); a 16-bit PNG: Save a copy only |
| `.webp`         | yes / yes                        | yes                     | yes                     | **Save over**: lossless stays lossless, lossy at 0.92 |
| `.gif`          | yes / yes (first frame only)     | no (PNG)                | no (PNG)                | Save a copy, as PNG                                   |
| `.avif`         | yes / yes                        | no (PNG)                | no (PNG)                | Save a copy, as PNG                                   |
| `.bmp`          | yes / yes                        | no (PNG)                | yes                     | Save a copy, as PNG                                   |
| `.svg`          | as `<img>` only                  | not a picture of pixels | not a picture of pixels | the source view (decided)                             |
| any, moving     | first frame only                 | as a still              | as a still              | not edited: the Edit view says why                    |

- **The minimal set:** save over JPEG, PNG and WebP, which both browsers write.
  - **BMP is not in it,** though Firefox writes it: a save must not depend on the browser.
  - **GIF, AVIF and BMP** get Save a copy as PNG, named beside the original with `.png`.
  - **WebP:** keep the kind the file has. A lossless file has a `VP8L` chunk; write it at 1 and it
    stays lossless. A lossy file has `VP8 `; write it at 0.92. Checking the chunk is reasoned, not
    built.
- **A moving picture is found by its content, not its ending:** `ImageDecoder`'s
  `frameCount > 1`, after `completed`, in both browsers. Not `animated`, which Chromium sets for any
  GIF. A moving PNG or WebP opened for editing is refused in words, because a save would write its
  first frame as a still.
- **Refuse before reading** (reasoned): a picture over the bound (below). A 16-bit PNG may be
  shown, but saving over it would drop half of each sample, so it gets Save a copy only. Its bit
  depth is one byte of the PNG's first chunk.

**What keeps a later format cheap.** All of this is reasoned.

- Write through one function per format, `encode(canvas, format) → Blob`. It checks that the
  answer's `type` is the one asked for, since a browser silently answers PNG. Then a format the
  browsers learn to write costs a row in the table and a test. AVIF is the likely next one (not
  checked).
- Keep the table as data in the format's descriptor or package, not as branches in the editor. The
  README's table is then made from it, or tested against it.
- Costly by nature:
  - **A format no browser writes** (GIF, AVIF today, HEIC) needs an encoder as WebAssembly: a new
    dependency, its size and its licence, which the brief's "no new dependency" constraint asks a
    spike for.
  - **Moving pictures** need `ImageDecoder` to read every frame, and an encoder for frames.
  - **Keeping metadata** means copying EXIF and XMP between files, per format.

**The route for a JPEG.** Decode, apply the edits once, encode at **0.92**.

- **Why 0.92:**
  - It is both browsers' default.
  - Re-saving a photo made at 82 or 92 keeps about 47–50 dB on the first save
    (finding 5). Twenty saves without a turn lose another 1 dB (Firefox) to 7.5 dB (Chromium).
  - 0.95 costs 20–50% more bytes for little or nothing: in Chromium it scored lower on the 92
    source.
  - 1.0 costs three times the bytes.
- **The cost to say in the README:** a high-quality file (made at 97) loses more in its
  first save (34–36 dB), and every save drops the camera's metadata.
- **Skip the save when nothing changed.** The contract's `dirty-change` does it, if the edits are
  kept as one net transform.
- **If Jamie wants it (below), a JPEG whose only edits are turns and flips** can be saved by
  rewriting its orientation tag: no loss, metadata kept (findings 3 and 5).

**How to resize:** `createImageBitmap(source, { resizeWidth, resizeHeight, resizeQuality: 'high' })`
in both browsers, not `drawImage` (finding 7). Crop, flip and turn: `drawImage` with an integer
`translate` and a `scale` or `rotate` by a quarter turn, which is exact (finding 9).

**Read and draw:** `createImageBitmap` of the fetched `Blob` (or `ImageDecoder` in a worker). Draw
on an sRGB canvas in both browsers (finding 4). Both apply the orientation tag, so the editor starts
from the picture as shown.

**A worker: not needed for a first version, if the edits are shown on a small copy** (reasoned
from finding 6).

- The crop box, turns and flips can be shown on a screen-sized canvas or with CSS. The full-size
  picture is then worked once, at Save, a moment a person expects to wait. Each step freezes the
  page while it runs: the turn alone took 0.26 s at 24 MP and 1.2 s at 100 MP. Firefox's decode at
  opening adds 0.1 s and 0.5 s.
- A worker removes the freeze in Chromium. In Firefox it also needs `ImageDecoder` instead of
  `createImageBitmap`. Under the policy it must be a file the host serves, not a `blob:`.
- `getBytes()` is already asynchronous, so moving the work into a worker later does not change the
  contract.

**Bounds to state:**

- **A largest picture,** checked from the file's header before it is decoded. A canvas over the
  browser's limit fails without an error (finding 6).
  - Chromium's ceiling is 268,435,456 pixels (2²⁸), and no side over 65,535.
  - A turn holds the picture three times over, at about 4 bytes a pixel each: about 1.1–1.3 GB of
    the browser's memory at 100 MP.
  - Lean: **100 megapixels.**
- **Every encode's `Blob` is checked** for `null` and for its `type`.

**For the README** (reasoned from the findings):

- A save re-encodes. It drops the camera's settings, date, position (GPS), the XMP and the DPI.
- It clips colours outside sRGB.
- It may change half-transparent colours slightly.
- A turn of a picture whose sides are not a multiple of 16, saved again and again, adds loss each
  time.

### For Jamie

Choices the findings raise that the rulings above do not settle.

1. **A lossless turn and flip for a JPEG** by its orientation tag. It works in both browsers and
   keeps everything (findings 3 and 5). Once anything else is done, it re-encodes. A file with no
   EXIF block needs one written in. Lean: yes, but after the first version. The first version
   always re-encodes, and the tag route follows as its own spec.
2. **The largest picture the editor opens.** Lean: 100 MP, checked from the header, refused in
   words. It is under Chromium's canvas ceiling of 268 MP, and about 1.2 GB of memory at its peak.
3. **A worker in the first version.** Lean: no. Show edits on a small copy, work the full picture
   once at Save with a busy state, and add the worker (with `ImageDecoder`, for Firefox) when
   pictures over about 24 MP freeze the page too long in use.
4. **Metadata on save:** dropped and said in the README (the brief's lean), or the EXIF and XMP
   copied into the saved JPEG with the orientation reset (not tried; more code per format). Lean:
   dropped in the first version. It also drops the GPS position, which a person sharing the picture
   may want.
5. **Wide gamut:** an sRGB canvas in both browsers, which clips the brightest colours of a
   P3 photo; or Chromium's `display-p3` canvas for a P3-tagged file, which keeps them, so Chromium
   and Firefox would save different files. Lean: sRGB in both, said in the README.
6. **A 16-bit PNG:** Save a copy only, or save over with 8 bits. Lean: Save a copy only, as for a
   format the browser cannot write.
7. **A lossless WebP stays lossless** (written at quality 1, several times larger than lossy).
   Lean: yes; keep the kind the file has.

## Decided

Jamie, 2026-12-03, on the seven questions above. The image editor's spec starts from these and
from the table under "Recommendation".

1. **A lossless turn and flip for a JPEG:** "yes, when possible lossless". Where the only edits
   are turns and flips, the file is saved by its orientation tag. Whether that is in the first
   editor or a spec straight after it is for the editor's spec to say; the card's lean was after.
2. **The largest picture: 100 megapixels.** "max limit looks fine". Checked from the file's
   header and refused in words.
3. **A worker: deferred.** "is a bg worker an eventuality? is it something to prove out before
   audio/video? I'm fine to defer until later". Answered the same day:
   - It is likely to come: sound and film will need work off the page's main thread, and a large
     picture already freezes the page for about a second at Save (finding 6).
   - It does not need proving before them. This spike ran the image work in a worker served from
     the page's own origin, under the page policy, in both browsers (findings 6 and 11), and the
     PDF preview already ships a worker file through a package's build to both hosts.
   - What is left unproven is small: `ImageDecoder` in place of `createImageBitmap` for Firefox,
     which was run here at two sizes only.
   - Kept as the seed
     [the image editor works off the page's main thread](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/the-image-editor-works-off-the-main-thread.md).
4. **Metadata: dropped,** and said in the README. "dropped is fine, perhaps that can go into
   Export As as a configurable 'retain metadata' or whatever". Added to
   [that seed](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/export-as-with-its-settings.md).
5. **Colour: sRGB in both browsers.** "sRGB is fine, again outside of that feels like Export As
   territory". Added to the same seed.
6. **A 16-bit PNG: Save a copy only.** "Save a copy is fine here, perhaps we have a list of
   changes that trigger Save a copy and document them". So the README's table is joined by a list
   of every case where Save over the file is not offered and Save a copy is: a format the browsers
   cannot write, a 16-bit PNG, and whatever the build adds. The editor reads the same list.
7. **A lossless WebP stays lossless:** "yes, retain lossless when possible".

## References

- The [brief](../briefs/basic_media_editors.md), and the seeds for the
  [basic image editor](../seeds/image-editor-basic.md) and
  [very basic media editors](../../../unassigned/seeds/basic-media-editors.md).
- The [spike on writing bytes](../../../stage6/phase6/spikes/writing-bytes-through-the-storage-port.md):
  the editor's contract for bytes and its "Decided".
- `packages/formats/image/README.md`, `src/format.ts` (the endings it opens) and
  `src/preview/image-preview.ts`; `packages/hosts/local/src/server/page.ts` (`PAGE_POLICY`,
  `PAGE_HEADERS`).
- Playwright 1.65's `browsers.json` (the browser builds) and its Firefox `playwright.cfg`
  (`gfx.color_management.mode`).
- The trial, outside the repository in `~/.cache/claude-scratch/image-spike-trial/`:
  - `server.mjs`: the policy server and the two counting servers.
  - `site/`: the page, the worker and the test pictures.
  - `gen/`: the scripts that make the pictures, and the P3 profile.
  - `run.mjs`: the driver.
  - `analyze.py`: reads the written files with exiv2 and Pillow.
  - `out/`: every run's JSON, run 1 of the timings, and the Firefox colour run without colour
    management.
  - `saved/`: every file the browsers wrote.
