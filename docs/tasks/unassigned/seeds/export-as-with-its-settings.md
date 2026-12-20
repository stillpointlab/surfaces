---
created: 2026-12-03T12:00:00-07:00
tags: [formats, feature]
---

# Export As, with its settings

The first image editor saves a JPEG at one fixed quality, and saves a picture in the format it
opened. Jamie, 2026-12-03, on the [media editors brief](../../stage7/phase1/briefs/basic_media_editors.md)'s
fourth question: "a single JPEG profile is fine for now, but let's add a spike to give some export
controls at a later date (e.g. instead of Save we could have Export As that triggers a config
dialog)".

So this is a spike, not yet a build. What it would ask, in the claude agent's reading and not a
design Jamie has agreed:

- **Which settings each browser's own encoders honour:** a quality for JPEG and WebP, and anything
  else. The [spike on the image editor in the page](../../stage7/phase1/spikes/the-image-editor-in-the-page.md)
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

The spike is [Export As and its settings](../../stage8/phase7/spikes/export-as-and-its-settings.md).
It answers the four questions above, tried the two settings Jamie placed here, and ends with a
build in three steps and five questions for him. This seed stays in the pool as the build's, until
he rules on them.
