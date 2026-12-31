---
column: done
pr: 314
created: 2026-12-20T01:23:00-07:00
tags: [formats, image, code]
---

# Spec: the image editor saves off the page's main thread

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19. A slice of the seed
[the image editor works off the page's main thread](../../../../../packages/formats/image/docs/tasks/unassigned/seeds/the-image-editor-works-off-the-main-thread.md):
the save. The decode as a picture is opened stays in the page._

## High-level goal

A save of an edited picture decodes it at full size, cuts, resizes and turns it, and encodes it.
The image editor did that in the page, which froze for as long as the work took: 0.2 s at 24
megapixels and 0.8 s at 100 in Chromium, 0.3 s and 1.4 s in Firefox. The work moves to a worker,
so the page stays live while a picture is saved.

## Related context

- The work: `render` and `encode` in `packages/formats/image/src/editor/picture.ts`, called from
  `bytesOf` in `image-editor.ts`.
- The rule for a format's worker: "Workers" in the root README. The PDF preview is the first to
  follow it; this is the second, and the first worker that is the package's own code.
- The stage 7 spike, finding 6:
  [the image editor in the page](../../../stage7/phase1/spikes/the-image-editor-in-the-page.md).

## Technical requirement

- **The package ships a worker** (`./worker`, `src/worker/worker.ts`), started by
  `src/worker/start.ts`, named `image-worker`. A host adds no line for it.
- **A save's full-size work is done in it**, by the same code as in the page. One worker for
  each save, ended when it has answered.
- **`getBytes` does not change:** the same bytes, and the same words where it rejects.
- **A page that cannot start the worker saves in the page**, as before. A worker that started
  and then failed leaves that one save to the page.
- **The worker decodes with `ImageDecoder` where that is safe**, since Firefox decodes
  `createImageBitmap` on the main thread whoever asks. Safe is: a frame of the size the editor
  read, RGB with no alpha channel. Anything else is decoded as the page decodes it.

## Calls made in the build, for Jamie to confirm or change

- **One worker for each save**, not one kept for the page. A kept worker spares each
  save the worker's start (not measured apart from the save) and holds its memory; one a save
  lets a 100 megapixel picture's memory go at once, and a worker that dies takes one save with
  it.
- **`ImageDecoder` is used in Chromium too**, where `createImageBitmap` in a worker is already
  off the main thread and nothing is gained. There is no way to ask a browser which thread it
  decodes on, short of naming the browser. The cost is a second decode route in Chromium, held
  to the first by the browser tests.
- **Only an RGB frame with no alpha is taken from `ImageDecoder`**, in either browser. A frame
  with alpha is left because Chromium's gives other colours for a lossy WebP with a clear part
  (off by up to 4 in 255); a YUV frame because Chromium's JPEG frames, where it hands them over
  as YUV, are off by 1 (below). The rule is by the frame's format and not by the file's kind,
  so it also leaves Firefox's GIFs out. Those saves still stall Firefox's page for the decode.
- **`profile.jpg` is 22 kB**, where every other test picture is under 2 kB: 21 kB of it is the
  Adobe RGB profile, as this machine has it. A profile of a few hundred bytes would do as
  well, and was not looked for.

## Out of scope, and waiting

- **The decode as a picture is opened**, which stalls Firefox's page for 0.1 s and 0.5 s (the
  spike's numbers). The page needs the decoded picture itself, to show it. Left on the seed.
- **Context Manager.** Its build follows the worker's address as it does the PDF preview's, by
  the root README's rule; not built or tried here.
- **A save that can be stopped.** A save cannot be cancelled now, and that is unchanged.

## Tried

- Unit tests of the hand-over (`work.test.ts`, 8): the worker is asked once and ended; its
  rejection is the save's; no worker, a worker whose file does not load, one that fails at its
  work, one that cannot be asked.
- Unit tests of the rule for a frame, with a fake decoder (`decode.test.ts`, 21): RGB taken;
  alpha, YUV, an unknown format, another size, an unread type and each failure left to the
  page's decode, with the frame and the decoder let go.
- Browser tests in Chromium 159 (`work.browser.test.ts`, 48): the real worker answers a save;
  each frame the worker takes of 19 test pictures (each kind, each orientation tag, 16 bits,
  colour sampled at half size, progressive, a colour profile, the first frame of each moving
  kind) is the page's, pixel for pixel; a picture with a clear part is left to the page's
  decode; a save worked in the worker is the save worked in the page for all 21; a worker's
  missing file leaves the save to the page.
- By script on the built local host, Chromium 159 and Firefox 159:
  - 39 pictures saved through the editor, once with the worker and once with it refused. The
    36 the editor edits gave the same picture, pixel for pixel, the same type and the same
    length, in both browsers. The other three move, and the editor offers nothing for them.
  - The longest the page went without a turn during a save, a resize to nine tenths:

    | Picture        | Chromium, page | Chromium, worker | Firefox, page | Firefox, worker |
    | -------------- | -------------- | ---------------- | ------------- | --------------- |
    | 24 megapixels  | 205 ms         | 4 ms             | 337 ms        | 11 ms           |
    | 100 megapixels | 829 ms         | 5 ms             | 1,377 ms      | 43 ms           |

    Before `ImageDecoder`, Firefox's worker rows were 147 ms and 580 ms.

  - One Save through the page's own button: the worker started, the file on disk was the size
    asked, and the page logged no error and no refusal by its policy.
- Headless, and Chromium with no real GPU. Safari not tried: it has no `ImageDecoder`, so its
  worker decodes with `createImageBitmap`, and whether that stalls its page is not known.

## What CI found

The first push took YUV frames too, since on the machine it was written on Chromium hands every
JPEG over as RGB and all 39 pictures matched. On the CI machine the same Chromium hands JPEGs
over as YUV: three test JPEGs came out off by 1 in one channel, and the one with orientation
tag 6 came back unturned (and so was already left to the page's decode, by its size). The rule
was narrowed to RGB frames, and the test of a frame now holds whichever frames a machine gives.
The figures above were measured before the rule was narrowed and not again: the pictures measured
gave RGB frames in both browsers here, which the narrower rule takes as before.

## Seen, and left

- **Firefox writes a chunk of random text into every PNG a canvas makes** (`deBG`, 16
  characters), in the page as in a worker. So two saves of one PNG in Firefox are not the same
  bytes, though they are the same picture. Seen in the Firefox 159 that Playwright ships;
  whether a released Firefox does it was not tried. Not from this change.
