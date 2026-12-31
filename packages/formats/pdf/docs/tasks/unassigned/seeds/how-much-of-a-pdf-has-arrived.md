---
created: 2026-12-02T14:30:00-07:00
tags: [formats, feature]
---

# How much of a PDF has arrived

While a PDF loads, the preview shows its loading words and nothing of how far along it is. A
large file over a slow connection looks the same at its first byte as at its last. pdf.js can
report how many bytes have arrived and how many there are, so the cover could show a fraction.

Jamie asked on 2026-11-28 whether the preview could show progress, when ruling on a PDF that
took seconds to open; this was offered as a seed then. 2026-12-02: "seed is fine". Low.

What follows is the claude agent's reading, not a design Jamie has agreed.

## What it would ask

- The preview reads a PDF in ranges, so the first page can show before the whole file is here.
  A fraction of the whole file is then the wrong number for most of the wait; what a reader
  waits for is the first page. Whether there is anything honest to show between "asked" and
  "first page drawn" is the first question.
- A file whose length the server does not say has no fraction.
- The words and the look of the cover are shared with the other previews (`common`'s status).
