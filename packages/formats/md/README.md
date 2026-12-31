# @stillpointlab/md-format

A [ProseMirror](https://prosemirror.net/)-based **markdown editor web component**
(`<md-editor>`) plus an isomorphic **markdown renderer**. Written in TypeScript,
shipped as ESM + CJS with type declarations, and usable from plain JavaScript or
TypeScript with no build-time CSS imports (styles are injected into the
component's shadow root at runtime).

- **`<md-editor>`** — a WYSIWYG markdown editor custom element (toolbar, lists,
  tables, code blocks, a raw-markdown toggle), with ProseMirror loaded lazily.
- **`@stillpointlab/md-format/markdown`** — a DOM-free `createMarkdownIt` /
  `renderMarkdown` (CommonMark + GFM strikethrough + tables) for Node SSR or the
  browser.
- **`@stillpointlab/md-format/document`** — the editor's schema, markdown parser
  and serializer, for markdown to a ProseMirror document and back.
- **Plugin interface** — host-specific syntax (e.g. citations) plugs in without
  forking the editor.

## Install

```sh
npm install @stillpointlab/md-format
```

Peer runtime deps (`markdown-it`, `prosemirror-*`) are declared as regular
dependencies and installed automatically.

## Usage

### The editor component

```ts
import '@stillpointlab/md-format/editor'; // registers <md-editor>

const editor = document.querySelector('md-editor');
editor.setContent('# Hello\n\nSome **markdown**.');

editor.addEventListener('content-change', (e) => {
  console.log(e.detail.content); // current document serialized to markdown
});
```

Or in HTML:

```html
<md-editor></md-editor>
<script type="module">
  import '@stillpointlab/md-format/editor';
</script>
```

**Element API**

| Member                          | Description                                       |
| ------------------------------- | ------------------------------------------------- |
| `setContent(markdown: string)`  | Replace the document with parsed markdown.        |
| `getContent(): string`          | The markdown; see "What a save keeps".            |
| `readonly` attribute (`"true"`) | Render the editor read-only.                      |
| `content-change` event          | Fired on edits; `detail.content` is the markdown. |
| `link-follow` event             | A link was Ctrl-clicked; see "Following a link".  |
| `image-resolve` event           | Where is this picture? See "A picture's address". |
| `refreshImages()`               | Ask again for every picture in the rich view.     |

The editor fills the height its host gives it. The raw view is at least 400px tall; a host whose box is
shorter sets `--md-editor-raw-min-height`, so that the end of the text is not cut off.

A file dropped on the editor does nothing: no text is typed in, and the browser does not open the
file. While files are dragged over it, the drag is told no drop can be made there (`dropEffect` is
`none`). The drag's events still bubble to the host, cancelled. A drag of text, from inside the
editor or from elsewhere, still moves or puts in its text.

### A preview in a small space

`<md-preview compact>` is for a card or a list row: headings at the size of the text, tight blocks, short
pictures and no copy buttons. It takes its text size and colour from around it. `clamp` cuts it after
three lines, or `--md-preview-clamp-lines`. `hasPreviewRenderer()` (`./preview`) says whether a host has
put its own renderer in with `setPreviewRenderer`: an element that shows text it does not trust asks
first, since the default renderer does not sanitize.

### Following a link

In the rich view a click puts the caret in a link. **Ctrl-click follows it**, or ⌘-click on a Mac.
Resting the pointer on a link shows its title if it has one, its address, and "Ctrl-click to
follow". A read-only editor follows links the same way.

The editor does not know where `plan.md` leads: that is the host's. So it asks first, with a
`link-follow` event on the element. The event bubbles, crosses shadow roots and can be cancelled,
and `detail.href` is the address as the Markdown writes it.

```ts
editor.addEventListener('link-follow', (event) => {
  const page = myPageFor(event.detail.href); // the host's own reading of the address
  if (page === null) return; // leave it to the editor
  event.preventDefault();
  location.assign(page);
});
```

Left alone, the editor opens an `http:`, `https:` or `mailto:` address in a tab of its own, with
no opener and no referrer. Any other address does nothing: one beside the note, a fragment alone,
or another scheme (`javascript:`, `data:`, `file:`).

Ctrl-click on anything but a link is ProseMirror's own, which selects the block. The raw view is
plain text and follows nothing. There is no way to follow a link from the keyboard yet.

### A picture's address

Markdown names an image by an address, and one beside the note (`![](pic.png)`) means nothing to
the page the editor is on: the browser would ask the page's own folder for it. The host knows
where the note is. So before the rich view draws a picture it asks, with an `image-resolve` event
on the element. The event bubbles and crosses shadow roots. `detail.src` is the address as the
Markdown writes it, and `detail.use(address)` gives one the browser can load.

```ts
editor.addEventListener('image-resolve', (event) => {
  const address = myAddressFor(event.detail.src); // the host's own reading of the address
  if (address !== null) event.detail.use(address);
});
```

Left alone, the picture is drawn from the address as written, as before. `use` counts while the
event is being heard and not after, so the answer cannot wait on a request.

The note never changes: its address is what `getContent()` returns and what is copied. The view
keeps it on the `<img>` it draws, as `data-md-src`, beside the host's `src`.

Call `refreshImages()` when the answer would be another one, as when the note has moved to
another folder. It asks again for every picture and builds nothing. The raw view is plain text
and shows no picture.

### Markdown typed in the rich view

Some markdown becomes what it spells as it is typed in the rich view:

| Typed                                   | Becomes                                             |
| --------------------------------------- | --------------------------------------------------- |
| `* ` or `- ` at the start of a line     | a bullet list                                       |
| `1. ` (any number) at the start         | a numbered list that starts at that number          |
| `# ` to `###### ` at the start          | a heading of that level, keeping the line's text    |
| `` `text` ``                            | `text` as a code span, at the closing backtick      |
| ` ``` ` or ` ```ts `, alone, then Enter | an empty code block, in the language named (if any) |

Backspace straight after one of the first four puts the typed characters back as text. A single
backtick, an empty pair and a pair around spaces alone stay as typed. The fence waits for Enter so
that a language can be typed first; where a code block cannot stand (the first line of a list
item), Enter does what it did before.

### What a save keeps

`getContent()` returns the text exactly as it was set until the user edits in the rich view. After
an edit, each top-level block that did not change (a paragraph, a heading, a whole list, a whole
table) is written back as the text it was set with: its line wrapping, its bullet characters, its
blank lines. Only the blocks that changed are written by the serializer, and the text keeps its
line endings and its final newline. So a file saved after one edit differs from the file on disk
by that edit.

The unit is the top-level block. An edit inside a list or a table rewrites that list or table,
and a changed paragraph is written on one line.

A block that is written anew keeps what it held, though the editor shows or edits none of it:

- a table's column alignment (`:---`, `---:`, `:---:`), which the editor shows;
- a table row's cells past its header's columns, which no reader shows (a table at the top
  level of the document; inside a quote or a list they are not kept);
- a picture in a table cell, and the whole of a picture's description;
- the words after the language on a code fence's first line (` ```js title="x" `);
- the number a list starts at, 0 too;
- the spaces at the two ends of a code span.

Its spelling is the serializer's: `|:--|` is written `| :--- |`, and a description's `*marks*`
are not written.

If the kept text would read differently beside its new neighbours (two lists that become
adjacent join into one), nothing is kept and the whole document is written by the serializer, as
it was before this rule.

### A code block's copy button, in the preview

`<md-preview>` gives each code block (`<pre><code>`, fenced or indented) a button over its top
right corner that copies the block's code: the text alone, without its fences and without the
line break the renderer ends a block with. The button shows while the pointer is over the block
or the focus is on it, always on a screen with no pointer to hover, and never in print. After a
press it shows a tick and "Copied" for two seconds, or "Could not copy", and says the same in a
live region for a screen reader.

The element adds the buttons itself, after the renderer's markup is placed, so a host's sanitizer
never sees one. Each block is wrapped in a `div.md-code-block`, which is there by the time
`md-preview-rendered` is sent: a host that looks for `.md-preview-body > pre` finds the wrapper in
its place. The copy uses the clipboard API, and where a page has none (it is not a secure context)
the older `document.execCommand('copy')`.

The editor's rich view has no such button yet.

### Rendering markdown (no DOM required)

```ts
import { renderMarkdown } from '@stillpointlab/md-format/markdown';

const html = await renderMarkdown('# Title\n\n- a\n- b');
// NOTE: output is NOT sanitized — sanitize before inserting into the DOM.
```

For a reusable, configured instance:

```ts
import { createMarkdownIt } from '@stillpointlab/md-format/markdown';

const md = createMarkdownIt({
  plugins: [/* markdown-it plugins */],
});
const html = md.render('**hi**');
```

A line break inside a paragraph is rendered as a space, as CommonMark has it and as GitHub
renders a Markdown file: a paragraph wrapped by hand reads as one paragraph, and a break the
writer asked for (two trailing spaces, or a backslash, before the line break) is still a break.
Pass `breaks: true` for text that is typed line by line, such as a chat message.

> ⚠️ **Sanitization is the caller's responsibility.** `renderMarkdown` returns
> raw HTML. Run it through a sanitizer (e.g. DOMPurify) before inserting it into
> the page.

## Extending: the plugin interface

Host-specific features are added through a `MarkdownEditorPlugin`, registered
**before** the first `<md-editor>` connects (the editor builds its schema then) and
before any call to `./document`. A plugin can contribute a markdown-it plugin,
ProseMirror schema nodes, a markdown-it-token → node parse mapping, a
node → markdown serializer, and an `onReady` hook.

```ts
import { registerEditorPlugin, type MarkdownEditorPlugin } from '@stillpointlab/md-format/editor';

const highlightPlugin: MarkdownEditorPlugin = {
  name: 'highlight',
  markdownItPlugin: (md) => {
    /* register an inline rule + renderer for ==highlight== */
  },
  schemaNodes: {/* highlight: { ... NodeSpec ... } */},
  parserTokens: {/* highlight: { node: 'highlight' } */},
  serializerNodes: {/* highlight: (state, node) => state.write('==' + node.textContent + '==') */},
  onReady: (view) => {
    /* e.g. register any custom elements the nodes render to */
  },
};

registerEditorPlugin(highlightPlugin); // before the first <md-editor> connects
```

`./editor` and `./document` share one registry, so `./document`'s parser and serializer read the
plugins too. `src/build.test.ts` builds the package and holds this.

### Error / log injection

By default the editor logs via `console`. Override the handlers:

```ts
import { setErrorHandler, setReporter } from '@stillpointlab/md-format';

setErrorHandler((message, err) => myLogger.error(message, err));
setReporter((message, context) => myLogger.info(message, context));
```

## Exports

From `@stillpointlab/md-format`, the root: it registers no element and loads no engine.

- `setErrorHandler`, `setReporter`
- types: `ProseMirrorEditor` (the element's class), `MarkdownEditorPlugin`,
  `MarkdownNodeSerializer`

`src/index.test.ts` keeps it so.

From `@stillpointlab/md-format/editor`: registers `<md-editor>`.

- `ProseMirrorEditor`, the element class
- `registerEditorPlugin`, `getEditorPlugins`, `buildTableNode`
- `setErrorHandler`, `setReporter`
- types: `MarkdownEditorPlugin`, `MarkdownNodeSerializer`

It exports nothing from the engine. ProseMirror, the parser and the serializer load on the
editor's first connect; `src/editor/entry.test.ts` keeps this entry from loading them sooner.

From `@stillpointlab/md-format/document`: `createSchema`, `getSchema`, `getMarkdownParser`,
`getMarkdownSerializer`. It defines no element, and it loads ProseMirror and markdown-it.

From `@stillpointlab/md-format/markdown`:

- `createMarkdownIt`, `getMarkdownIt`, `renderMarkdown`, `selectedMarkdownSource`
- types: `MarkdownIt`, `MarkdownItPlugin`, `CreateMarkdownItOptions`,
  `MarkdownSourceSelectionOptions`

## The format descriptor

`@stillpointlab/md-format/format` exports `mdFormat`, which a host registers (see
`@stillpointlab/common-format/format`): it opens `.md` and `.markdown`, needs the file's text, and
`apply` calls `setContent`. Register it before `code`, which opens the same extensions. Importing it
defines no element and loads no engine; `load()` resolves to the package's own `./preview` or
`./editor` module, so an element is never defined twice. The build splits so that it can:
`format.js` imports `preview.js` and `editor.js` themselves, and shared code goes to `dist/chunks/`,
which `sideEffects` lists. `src/entries.test.ts` keeps the entry light, and `src/format.test.ts`
runs `describeFormatDescriptor` over it.

## Development

Use Node.js 24.15+ on the 24.x line for development. Node.js 22.22.2+ on the
22.x line and 26+ also satisfy the build and test requirements.

```sh
npm install
npm run dev        # standalone Vite playground (dev/)
npm test           # vitest
npm run typecheck
npm run lint
npm run build      # tsup → dist/ (ESM + CJS + .d.ts)
```

The editor's SCSS is compiled to a CSS string (`npm run gen:styles`, run
automatically by build/dev/test) and injected into the shadow root, so consumers
never import CSS.

## License

[MIT](./LICENSE)
