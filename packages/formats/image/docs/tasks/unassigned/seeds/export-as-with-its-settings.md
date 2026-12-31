---
created: 2026-12-03T12:00:00-07:00
tags: [formats, feature]
---

# Export As, with its settings

The first image editor saves a JPEG at one fixed quality, and saves a picture in the format it
opened. Jamie, 2026-12-03, on the [media editors brief](../../../../../../../docs/tasks/stage7/phase1/briefs/basic_media_editors.md)'s
fourth question: "a single JPEG profile is fine for now, but let's add a spike to give some export
controls at a later date (e.g. instead of Save we could have Export As that triggers a config
dialog)".

So this is a spike, not yet a build. What it would ask, in the claude agent's reading and not a
design Jamie has agreed:

- **Which settings each browser's own encoders honour:** a quality for JPEG and WebP, and anything
  else. The [spike on the image editor in the page](../../../../../../../docs/tasks/stage7/phase1/spikes/the-image-editor-in-the-page.md)
  (its finding 2) lists what it saw, as this one's starting point.
- **Which settings need an encoder of our own** (a format the browser cannot write, a JPEG kept
  progressive, what a camera wrote kept beside the picture), and what such an encoder costs.
- **Where the dialog lives.** "Save a copy" already writes beside the file; Export As may be that
  with a format and its settings chosen first.
- **Whether sound and film want the same dialog** when they have editors.

From the image spike's rulings (Jamie, 2026-12-03), two settings he placed here:

- **Keep the metadata.** The first editor drops what a camera wrote beside the picture, its GPS
  position among it. "dropped is fine, perhaps that can go into Export As as a configurable
  'retain metadata' or whatever". The spike did not try copying EXIF or XMP into a saved file.
- **Colour beyond sRGB.** The first editor saves sRGB in both browsers. "sRGB is fine, again
  outside of that feels like Export As territory". Chromium can keep Display P3 on a canvas made
  for it; Firefox cannot (the spike's finding 4).

And on dependencies, from the brief's constraint: "ideally no dependencies, the place I would let
this slide is if it gains import/export options, although we might just defer that kind of support
for later". So an encoder of our own for a format no browser writes is weighed here, not in the
first editor.

## Spiked (2026-12-20)

The spike is [Export As and its settings](../../../../../../../docs/tasks/stage8/phase7/spikes/export-as-and-its-settings.md).
It answers the four questions above, tried the two settings Jamie placed here, and ends with a
build in three steps and five questions for him. This seed stays in the pool as the build's, until
he rules on them.

## Jamie's rulings (2026-12-21)

On the spike's five questions:

1. **Where the settings live: in the editor.** "yes, would be in the image format editor". The
   host's path dialog and its write are used as they are.
2. **One button.** "Save a copy" becomes "Export as…", opening on today's values, so accepting
   it as it stands writes what "Save a copy" writes now.
3. **The metadata tick starts off.** "default off is fine". When it is on, the position starts
   off too.
4. **An encoder of our own: not now**, with candidates named for a later spike. Its own seed:
   [an image encoder of our own](an-image-encoder-of-our-own.md).
5. **Colour beyond sRGB: not in the first pass.** "other profiles could be seeds of their own".
   Its own seed: [a picture's colour profile, kept](a-pictures-colour-profile-kept.md).

No rank was asked for: "let's just leave on existing seed, or if breaking out into other seeds
make sense keep them together in order".

## What this seed is now

The spike's first two steps, each its own task, with no dependency in either:

1. **Export As with what the browsers do.** In the editor: the type (PNG, JPEG, WebP), a quality
   for JPEG and for lossy WebP, lossless WebP as a tick, and the size the file will be. A type
   the browser answers with a PNG is left out of the list.
2. **Keep the metadata.** A tick, off at first, and under it "without the position". The build
   zeroes the position's bytes, drops the thumbnail, rewrites the stored size, and says in the
   README what it keeps (EXIF, XMP, the profile, the DPI) and what it does not (IPTC).

Not tried by the spike: Safari, a camera's own files, a phone's HDR photo, a CMYK JPEG.
