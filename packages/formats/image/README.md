# @stillpointlab/image-format

Preview-only image web components for Stillpoint Lab editor surfaces.

## Components

- `<image-preview>` displays an image URL in a read-only, fit-to-pane view. A change of `src` or
  `alt` draws a new image, and only the image it shows is heard: a load or a failure that
  arrives late from the one before is about a source no longer shown, so a failure is reported
  once, for the source on screen.
- An SVG with no fixed `width` and `height` fills the frame; one with both keeps its own size.
  The two are read from the root tag in the file's text. The file is not parsed as a document
  for it: Chromium compiles a root's `onload` at such a parse, and a page's content security
  policy reports that, though nothing runs.

```ts
import '@stillpointlab/image-format/preview';

const preview = document.createElement('image-preview');
preview.setSource('/image.png', 'Screenshot');
```

## Entry points

- `.`: `ImagePreview`, the element's type, and `setErrorHandler`. It registers no element.
- `./preview`: `<image-preview>`.
- `./format`: `imageFormat`; see "The format descriptor".

## The format descriptor

`@stillpointlab/image-format/format` exports `imageFormat`, which a host registers (see
`@stillpointlab/common-format/format`): it opens `.jpg`, `.jpeg`, `.png`, `.gif`, `.webp`, `.avif`,
`.bmp` and `.svg` (Context Manager's image extensions), needs a URL the host gives it, not the
file's text, and `apply` calls `setSource(url, <file name>)`. It has no editor. Importing it defines
no element and loads no engine; `load()` resolves to the package's own `./preview` module, so an
element is never defined twice. The build splits so that it can: `format.js` imports `preview.js`
itself, and shared code goes to `dist/chunks/`, which `sideEffects` lists. `src/entries.test.ts`
keeps the entry light, and `src/format.test.ts` runs `describeFormatDescriptor` over it.

## Development

Use Node.js 24.15+ on the 24.x line for development. Node.js 22.22.2+ on the
22.x line and 26+ also satisfy the build and test requirements.

Run `npm ci` to install dependencies, then `npm run build` to generate ESM,
CommonJS, and type declarations with tsup 9.
