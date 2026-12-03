---
created: 2026-12-03T14:00:00-07:00
tags: [formats, image, code]
---

# The image editor works off the page's main thread

The first image editor shows its edits on a small copy and works the full picture once, at Save,
in the page. While it does, the page is frozen: a turn of 90° took 0.26 s at 24 megapixels and
1.2 s at 100, and Firefox's decode at opening adds 0.1 s and 0.5 s (the
[spike](../../stage7/phase1/spikes/the-image-editor-in-the-page.md), finding 6). Jamie,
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
