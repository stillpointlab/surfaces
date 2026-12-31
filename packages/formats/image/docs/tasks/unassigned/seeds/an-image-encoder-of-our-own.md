---
created: 2026-12-21T17:40:00-07:00
tags: [formats, image, spike]
---

# An image encoder of our own

From the spike [Export As and its settings](../../../../../../../docs/tasks/stage8/phase7/spikes/export-as-and-its-settings.md), its fourth question, and Jamie's answer on 2026-12-21: "not now, but add
stb_image or other C lib that can be compiled to WASM as options with background worker (spike
should determine actual impl when we get there)". Last of the Export As seeds; a spike of its own
comes before any build.

## What the first spike found

- The browsers write PNG, JPEG and WebP, with one quality number. Anything else needs an encoder
  the package brings.
- MozJPEG's files at quality 80 were 11 to 28% smaller than the browser's, at twenty to forty
  times the time.
- AVIF is the one real gain: a format neither browser writes. It was 3.4 MB of WebAssembly.
- Both hosts' page policies refuse WebAssembly today, so any of this starts with a policy change
  in the local host and in Context Manager.

## The candidates for the next spike

- **stb**, Jamie's suggestion: single-file C, small once compiled. Its writer is
  `stb_image_write` (PNG, JPEG, BMP, TGA); `stb_image` itself reads. It adds no format the
  browsers lack, so its case is control over the encode and one behaviour in every browser, not
  a new type.
- **Another C library compiled to WebAssembly**: MozJPEG for smaller JPEGs, libavif for AVIF,
  as the first spike measured.
- **In a background worker**, whichever it is: the first spike's times are too long for the main
  thread. [The image editor works off the main thread](the-image-editor-works-off-the-main-thread.md)
  is the seed for the worker.

## For the spike to settle

Which library, its size and time on real pictures, where the WebAssembly file is served from in
each host, and the policy change.
