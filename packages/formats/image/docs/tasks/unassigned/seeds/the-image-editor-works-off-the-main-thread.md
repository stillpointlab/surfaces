---
created: 2026-12-03T14:00:00-07:00
tags: [formats, image, code]
---

# The image editor works off the page's main thread

The first image editor shows its edits on a small copy and works the full picture once, at Save,
in the page. While it does, the page is frozen: a turn of 90° took 0.26 s at 24 megapixels and
1.2 s at 100, and Firefox's decode at opening adds 0.1 s and 0.5 s (the
[spike](../../../../../../../docs/tasks/stage7/phase1/spikes/the-image-editor-in-the-page.md), finding 6). Jamie,
2026-12-03: "is a bg worker an eventuality? is it something to prove out before audio/video? I'm
fine to defer until later".

What the spike already ran, in both browsers under the local host's page policy:

- The same decode, turn, resize and encode in a worker with `OffscreenCanvas`. In Chromium the
  page did not freeze at all.
- In Firefox `createImageBitmap` decodes on the main thread even when a worker asks.
  `ImageDecoder` in the worker avoids it (run at 24 and 100 megapixels only).
- The worker must be a file the host serves: one made from a `blob:` or `data:` address is
  refused by the policy. The PDF preview already ships such a file through its package's build.

`getBytes()` is asynchronous, so moving the work does not change the editor's contract. Sound and
film are likely to need a worker of their own; what this one shows them is the build and the
policy, not their decoding.

**Built in part on 2026-12-20**, the card
[the image editor saves off the main thread](../../../../../../../docs/tasks/stage8/phase7/specs/the-image-editor-saves-off-the-main-thread.md):
a save's work on the full-size picture is done in a worker the package ships, which decodes with
`ImageDecoder` where that is safe. The page's longest stall during a save went from 0.2 s and
0.8 s to 5 ms in Chromium, and from 0.3 s and 1.4 s to 11 and 43 ms in Firefox (24 and 100
megapixels). What is left of this seed: Firefox's decode as a picture is opened (0.1 s and
0.5 s, in the page), and its decode at a save of a picture with a clear part or of a GIF, which
the worker leaves to `createImageBitmap` because Chromium's `ImageDecoder` gives a lossy WebP
with a clear part other colours.
