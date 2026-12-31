---
created: 2026-12-21T17:40:00-07:00
tags: [formats, image, feature]
---

# A picture's colour profile, kept

From the spike [Export As and its settings](../../../../../../../docs/tasks/stage8/phase7/spikes/export-as-and-its-settings.md), its third step, and Jamie's answer on 2026-12-21: colour beyond sRGB
"doesn't have to be first pass, other profiles could be seeds of their own". This is that seed.
It comes after [Export As with its settings](export-as-with-its-settings.md), which is steps one
and two.

## What the spike found

- A save today converts a picture to sRGB and drops its profile.
- A profile can be kept in both browsers by never converting the picture: decode it with
  `colorSpaceConversion: 'none'` and put the source's profile back in the written file (the
  spike's finding 5, route b).
- It holds only while every edit is geometry: a crop, a turn, a resize. An edit that changes
  colours would be working on numbers whose meaning it does not know.
- It changes how the editor holds a picture, so it is not a setting added to a dialog.
- Chromium can keep Display P3 on a canvas made for it; Firefox cannot.

## Open

- Whether it is one seed or one for each profile a person meets (Display P3, Adobe RGB, a
  camera's own): Jamie's "other profiles could be seeds of their own" leaves room for either.
- Safari: not tried, and whether it honours `colorSpaceConversion: 'none'` is for a Mac.
