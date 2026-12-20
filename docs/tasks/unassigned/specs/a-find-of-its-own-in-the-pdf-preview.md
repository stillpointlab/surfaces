---
column: todo
created: 2026-12-20T03:04:00-07:00
tags: [formats, feature, pdf]
---

# Spec: a find of its own in the PDF preview

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19, where it waits on
his answer: may the preview take Ctrl+F. From the seed
[finding a word anywhere in a PDF](../seeds/finding-a-word-anywhere-in-a-pdf.md).
Not built. It asks Jamie four things, each with the answer it recommends._

_Back in the pool on 2026-12-20 (Jamie): not built in stage 8. Its questions are still open._

## High-level goal

On page 3 of a 200-page PDF, a person looks for a word that is on page 150 and is taken there,
with the word marked and a count of how many there are. Today the browser's find says "not
found", as it does for a word that is nowhere, because the preview holds the text of the pages
near view alone.

## Related context

- The seed's two ways. This spec takes the second, a find of the preview's own. The first,
  every page's text held at once, undoes the bound the preview was built to keep.
- `packages/formats/pdf/src/preview/pages.ts`: a page's text is laid over its canvas by
  pdf.js's `TextLayer` while the page is near view, and given back with the canvas.
- pdf.js gives a page's text without drawing it: `page.getTextContent()`.
- **The preview has no control of its own today**, apart from the password field, and nothing
  in it holds the focus. Its frame takes the focus only when the password form gives way to the
  pages, and gives up its tab stop on blur (`holdFocus` in `pdf-preview.ts`). So while a person
  reads a PDF the focus is outside the preview.
- **One element here already takes Ctrl+F.** `<code-editor>` is built on CodeMirror's basic
  setup, which opens its own search panel on Ctrl+F while the editor has the focus.
- pdf.js's own find is `PDFFindController` in `pdfjs-dist/web/pdf_viewer.mjs`. The preview does
  not load that file. Whether the controller can be used without the rest of pdf.js's viewer was
  not checked; it is read for what it handles.

## What reading a whole PDF's text costs

Measured on 2026-12-20 with pdfjs-dist 6.5.438 in Node 24, with no worker thread and nothing
drawn, on text PDFs made for the purpose (45 lines a page, about 3,860 characters):

| Pages | File    | All the text | A page | Characters |
| ----- | ------- | ------------ | ------ | ---------- |
| 200   | 0.9 MB  | 0.4 s        | 2.0 ms | 0.8 M      |
| 1,000 | 4.5 MB  | 1.7 s        | 1.7 ms | 3.9 M      |
| 5,000 | 22.7 MB | 9.2 s        | 1.8 ms | 19.3 M     |

So a find cannot wait for the whole text of a long PDF before it answers, and need not: the
cost is even, page by page. A browser, with pdf.js in its worker, was not measured. Nor was a
PDF of scanned pages, of heavy fonts, or one still arriving over a slow link.

## Technical requirement

- **A find bar in the preview**: a field, a count ("3 of 17"), previous, next, close. Enter is
  next, Shift+Enter previous, Escape closes it and gives the focus back to where it was.
- **The frame becomes a tab stop**, named as it is now, so that a click or a Tab into the
  preview leaves the focus in it. Without that the key would never reach the preview. It adds
  one stop to the tab order of every page that shows a PDF.
- **The search runs page by page**, from the page in view onwards and round to it again,
  through `getTextContent()`. The first match is shown as soon as its page is read. The count
  grows as pages are read, and says so while it is not final ("3 of 17 so far").
- **A page's text is kept after it is read**, up to a bound on the whole (5 million characters
  is the figure to start from: the 1,000-page file above fits). Past the bound a new search
  reads again.
- **Going to a match** scrolls its page into view. The column draws the page as it does for
  any scroll. When the page's text is laid, the match is marked on it; the current match is
  marked apart from the others.
- **How a match is marked** is the first thing to try when building, in both browsers and under
  both hosts' page policies: the CSS Custom Highlight API over ranges in the text layer, which
  adds no element; and, if that does not hold in a shadow root, rectangles drawn over the page
  from the ranges' boxes.
- **What matches, in the first build**: letters without regard to case, and any run of spaces
  or a line's end as one space, so a phrase broken over two lines is found. Within one page.
- **A PDF with no text** (a scan): the bar says so once every page has been read and none gave
  any.
- **A screen reader** is told the count and the page of the current match, in a live region.
- A new document, or the element taken out, stops the search and drops the kept text.

## Questions for Jamie

1. **May the preview take Ctrl+F?** Recommended: **yes, while the focus is inside the preview,
   and never otherwise.** With the preview's own field focused, a second Ctrl+F is left to the
   browser, so its find is always two presses away. The code editor already takes the key on
   the same terms.
2. **Is there a way in that can be seen?** Recommended: **yes, a Find button in the preview's
   corner.** The key works only once the focus is in the preview, which a person has no reason
   to know. It is the preview's first control, and where it sits is a design call of yours.
3. **How much text is kept?** Recommended: **what is read, up to the bound above.** Kept text
   makes the second search instant; the bound keeps a 5,000-page PDF from holding 19 million
   characters.
4. **What a match is, beyond the first build.** Accents folded, a word hyphenated across a
   line's end, a phrase across two pages. Recommended: **none of them at first**, and a line in
   the README that says so. pdf.js's own viewer does the first two, and its code is there to
   read when one is asked for.

## Non-goals

- The browser's own find reaching every page.
- Find in the PDF editor, and in any other preview.
- Search across files.
- A host's own find (Context Manager's). The preview takes the key only while it has the focus.

## Acceptance / completion checklist

- [ ] Browser tests, in the package's own job: a word on page 150 found from page 3, marked
      once its page is drawn; next and previous wrap; the count is final when every page is
      read; a new document clears it.
- [ ] A phrase broken over two lines is found; a word in another case is found.
- [ ] A PDF with no text says so.
- [ ] Ctrl+F with the focus outside the preview is the browser's, in both browsers.
- [ ] Tab reaches the frame, and the arrow keys and Page Down then scroll the pages.
- [ ] The marks hold under the local host's page policy and Context Manager's, with no policy
      report.
- [ ] The 1,000-page file: time to the first match and to the final count, in a browser, in
      the pull request.
- [ ] The bound: a file past it searches twice with the same answer.
- [ ] Safari: Jamie's.
