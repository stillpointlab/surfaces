---
created: 2026-11-01T15:32:34-07:00
tags: [formats, feature]
---

# Media formats, preview first

Video, audio, PDF, 3D objects and materials, and custom containers like slides and spritesheets,
each as a format that starts preview-only and gains an editor when a generation model makes editing
worth it, the way image began. A spritesheet is a container format (the `.sheet` envelope precedent)
unless the unit of work turns out to be a folder, in which case it is an app.

Image has no raw view yet. SVG is text, so a source view can follow under the raw view convention
(stage 1 follow-ups, phase 5).

Stage 6 took this seed to its board and built three of these as previews:
[audio](../../stage6/phase3/specs/audio-preview.md),
[video](../../stage6/phase3/specs/video-preview.md), with
[HLS streams](../../stage6/phase3/specs/video-plays-hls.md), and
[PDF](../../stage6/phase4/specs/pdf-preview.md). Stage 7 gave an SVG its source view, with
[the pane that edits bytes](../../stage7/phase3/specs/the-pane-edits-bytes.md).

What the seed still holds: 3D objects and materials, and the containers, which are in the pool as
editors with no preview written down: [slides](slide-editor.md) and
[spritesheets](spritesheet-editor.md). Back in the pool on 2026-12-19, both stages closed.
