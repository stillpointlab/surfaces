# Stillpoint Lab surfaces

The human surfaces over [Context Manager](https://stillpointlab.com): **formats**, each a preview
and optionally an editor over one good, **apps**, each a manifest-mounted scope of goods, and the
few **components** they share. Formats and apps
are stateless clients of the same host contract (`get` / `list` / `put`, where `put` is a proposal),
so they share one toolchain, one `common` package and, in time, one scaffold.

| Package                       | npm name                           | Ships                                                                  |
| ----------------------------- | ---------------------------------- | ---------------------------------------------------------------------- |
| `packages/common`             | `@stillpointlab/common-format`     | logging, contracts, ready gate, tokens, conformance suites             |
| `packages/formats/md`         | `@stillpointlab/md-format`         | core + `<md-preview>` + `<md-editor>`                                  |
| `packages/formats/code`       | `@stillpointlab/code-format`       | core + `<code-preview>` + `<code-editor>`, `<code-diff>`               |
| `packages/formats/sheet`      | `@stillpointlab/sheet-format`      | core + `<sheet-preview>` + `<sheet-editor>`, `<sheet-grid>`            |
| `packages/formats/xmdl`       | `@stillpointlab/xmdl-format`       | core + `<xmdl-preview>` + `<xmdl-editor>`                              |
| `packages/formats/image`      | `@stillpointlab/image-format`      | `<image-preview>` + `<image-editor>`, an editor of the file's bytes    |
| `packages/formats/audio`      | `@stillpointlab/audio-format`      | `<audio-preview>` only                                                 |
| `packages/formats/video`      | `@stillpointlab/video-format`      | `<video-preview>` only                                                 |
| `packages/formats/pdf`        | `@stillpointlab/pdf-format`        | `<pdf-preview>` only, and pdf.js's worker                              |
| `packages/apps/`              |                                    | tasks and inventory arrive with the apps breakout                      |
| `packages/components/`        | `@stillpointlab/<name>-component`  | shared UI elements: `<modal-dialog>`, `<spl-icon>`, `<checkin-review>` |
| `tooling/template/format`     | `@stillpointlab/sample-format`     | the text template: core + `<sample-preview>` + `<sample-editor>`       |
| `tooling/template/url-format` | `@stillpointlab/sample-url-format` | the URL template: `<sample-url-preview>` only                          |

Every format opens in the one harness (`npm run dev`, <http://localhost:5180>); see
[the harness](#the-harness) below.

A **format** always ships a core (parser, document model, theme) and a preview (the read-only
element, friendly to a no-JS fallback), and optionally an editor (the interactive element). Image,
video, audio, PDF, 3D objects and materials all start as preview-only formats and gain editors when
there is something to edit. See [the format convention](#the-format-convention) below. An **app** owns a folder: see [`packages/apps/README.md`](packages/apps/README.md)
for the placement test between the two.

Each package's README documents its own API. The formats were imported from the former
`md-editor`, `code-editor`, `sheet-editor`, `xmdl-editor` and `image-editor` repositories with their
history rewritten under `packages/formats/<name>/`.

## Layout

```
package.json         one npm workspace, one lockfile, every dev dependency hoisted here
tsconfig.base.json   compiler options every package extends
eslint.config.ts     one lint config; packages add none of their own
.prettierrc          one format config
vitest.config.ts     runs every package as a vitest project
vitest.browser.config.ts  runs the packages' browser tests (see Testing)
tooling/
  gen-styles.ts      SCSS -> `*.styles.ts` string modules for shadow roots (all packages, or one)
  gen-pdfjs.ts       pdf.js's files copied into the package that depends on it (gen-styles runs it)
  check-tokens.ts    fails `npm run lint` on a hardcoded colour in a stylesheet
  tsup.ts            the shared build: ESM + CJS + d.ts per entry
  vitest.ts          the shared test preset
  new-format.ts      scaffolds packages/formats/<name> from a template (`--url` for the URL one)
  browser-projects.ts  which packages' browser tests a CI run starts
  template/format/   a complete text format with an editor: what a new one starts from
  template/url-format/ a complete preview given a URL, no editor: what `--url` starts from
  harness/           the one playground: mounts any format from its dev/fixtures.ts
docs/
  tasks/             this repository's own task boards (tasks.yaml + templates)
packages/
  common/            what every surface shares: logging, element contracts, SCSS tokens
  formats/<name>/    one good; core + preview + optional editor
  apps/<name>/       a scope; manifest mount
  components/<name>/ one shared UI element, with no good and no mount
    package.json     name, entries, runtime dependencies, and five one-line scripts
    tsconfig.json    extends the base; overrides only what the package needs
    tsup.config.ts   entries and externals through `formatPackage()`
    vitest.config.ts `formatTest()` with any override
    src/, README.md
    dev/fixtures.ts  this format in the harness: elements by role, fixtures, controls
```

Everything here is TypeScript, the tooling's scripts and the lint config among them. Node runs a
script as it is (`node tooling/gen-styles.ts`) by taking its types out, with no build, so a script
keeps to syntax that can be taken out (no `enum`, no parameter properties) and imports another by
its `.ts` name. `npm run typecheck` reads them (`tooling/tsconfig.json` holds them to both). The
one JavaScript file is `packages/hosts/local/bin/surfaces.js`, the command npm links: Node takes no
types out of a file under `node_modules`, which is where an installed package's command lies.

## Working on it

```sh
npm install        # once, at the root
npm run check      # lint, format, typecheck, test, build: what CI runs
npm run build      # every package
npm test           # every package
npm run test:browser  # the browser tests, in headless Chromium; not part of check
npm run dev        # the harness, every format, at http://localhost:5180

cd packages/formats/sheet   # or any package
npm run dev                 # the harness opened on this package
npm test                    # that package only

npm run new-format -- notes        # a text format with an editor, from tooling/template/format
npm run new-format -- clips --url  # a preview given a URL, from tooling/template/url-format
                                   # then npm install, and add its row above
```

## Testing

A package has two kinds of test file:

- **`src/**/*.test.ts`** run in jsdom (in Node for `common`, the apps and the local host), in
  `npm test` and so in `npm run check`. Nearly everything is tested here: a format's descriptor,
  its entries, its states and its words, and the conformance suites.
- **`src/**/*.browser.test.ts`** run in headless Chromium through vitest's browser mode, and only
  in `npm run test:browser`. They hold what jsdom cannot do and nothing else: a clip that plays or
  seeks, a page that draws, a file the browser really loads or really fails. A package that has
  them keeps a `vitest.browser.config.ts` (`browserTest()` from `tooling/vitest.ts`) beside its
  `vitest.config.ts`, and the root's `vitest.browser.config.ts` collects them. The URL template
  has one, so a format made with `new-format --url` starts with it.

What does not go in a browser test: anything jsdom can show, a screenshot as an assertion, and a
wait for a time (a test waits for an event, or the element's ready signal). One package's browser
tests take under 30 seconds on a laptop; a pull request that adds some says how long the CI job
took, and if one package's job passes two minutes, the answer is fewer tests.

Media for a test lives in the package's `dev/media/`, each file under 50 kB and made by a command,
with the `ffmpeg` line that made it in the package's README. A test reaches it by URL
(`new URL('../../dev/media/clip.webm', import.meta.url)`), and media plays there without a gesture
(Chromium's autoplay switch, in `browserTest()`).

The browser is Playwright's Chromium, at the version the root's `playwright` names. Install it once:

```sh
npx playwright install chromium               # into ~/.cache/ms-playwright
npx playwright install --with-deps chromium   # on Linux, with its system packages (sudo)
```

`npm test` and `npm run check` need no browser installed. Without one, `npm run test:browser`
stops at once and names the command above.

```sh
npm run test:browser                                                  # every package's
npm run test:browser -- --project @stillpointlab/sample-url-format    # one package's
cd tooling/template/url-format && npm run test:browser                # the same, from the package
```

When they run:

| When                           | What runs                                                                                                                                                                                                                                                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A pull request                 | The browser tests of each package it changes, in CI's `browser` job beside `check` (`tooling/browser-projects.ts` chooses them). One that changes no such package runs none: a change only to `common`, the tooling or `package-lock.json` (a new hls.js, pdf.js, Playwright or vitest) is tested in no browser here. |
| A push to `main`               | None. For a pull request that changed a package with browser tests, it ran them; for one that changed only `common`, the tooling or `package-lock.json`, nothing has, until the run by hand.                                                                                                                          |
| By hand                        | All of them: Actions → CI → Run workflow, or `gh workflow run CI --ref main`.                                                                                                                                                                                                                                         |
| A release, and a stage's close | All of them, by hand: a gate of each, since a change beside the three elements runs none before it. At a stage's close it is beside the release walk ([milestones](docs/devlogs/README.md#milestones)).                                                                                                               |
| An agent building a spec       | Its own package's, locally, before it reports.                                                                                                                                                                                                                                                                        |

## The harness

`tooling/harness/` is the one playground. It finds every `dev/fixtures.ts` under
`packages/formats/*`, `packages/components/*`, `packages/apps/*`, `packages/hosts/*` and
`tooling/template/*` (each template under its package's name, `sample` or `sample-url`), mounts
the chosen one's elements by role (editor beside preview, extras below), applies a fixture,
mirrors edits into the preview, reads the source back, and shows each element's `ready` state and
events. Read-only, narrow panes and light/dark (with the shared `--spl-*` tokens) are common
controls; Dark starts as the system's colour scheme has it. `?format=sheet&fixture=Ragged%20rows`
deep-links a state.

A package's `dev/fixtures.ts` default-exports a `HarnessFormat` (`tooling/harness/types.ts`):

- `format`: the format's descriptor, from its `./format` entry. The harness takes the editor and
  preview tags from it, loads them through it, and applies a fixture with its `apply`, as a host
  does. Every format and both templates mount this way.
- `elements` (`editor`, `preview`, `extra` tags): what to mount without a descriptor, for which the
  module imports its own entries so the elements register. Components and apps name theirs
  here. With `format`, only `extra` is read (`<code-diff>`).
- `fixtures`: name → content, or `{ content, path, apply }`. `path` is the file the content stands
  for, which a descriptor reads attributes from (the code language, a `.sheet` document); `apply`
  drives a setter beyond the contract.
- an optional module-level `apply`, `controls` (toggles and selects beside the common ones), and
  `mirror: false` when a plain `setContent` mirror would lose something.

The harness drives elements only through the contracts in `common` and a format's descriptor;
whatever a package wants beyond them, it does in `apply` or a control. Each template ships a
minimal one, so a new format appears in the harness with no edits beyond its name.

## The format convention

Every format exposes the same entry points, so the host and the scaffold can rely on the shape
instead of reading each package:

| Entry       | Ships                                                                                  |
| ----------- | -------------------------------------------------------------------------------------- |
| `.`         | the core: parser, document model, theme, anything isomorphic                           |
| `./preview` | the read-only element, implementing `PreviewElement` (`UrlPreviewElement` given a URL) |
| `./editor`  | the interactive element, implementing `EditorElement`; only if it has one              |
| `./format`  | the descriptor: which paths the format opens, and how a host loads and fills it        |
| `./worker`  | the web worker, `dist/worker.js`; only if it has one (see [Workers](#workers))         |

`./format` is light: importing it defines no element and loads no editor. Its `load()` functions
import `./preview` and `./editor`, which the build keeps as files of their own. A host gives the
descriptors to `createFormatRegistry` (`@stillpointlab/common-format/format`; see
[`packages/common/README.md`](packages/common/README.md)). Every format and both templates ship
one, so a host registers a new format with one import of its `./format` and one entry in its
list.

A format given a URL (one whose preview loads the file itself, such as an image, a video or a PDF)
has a descriptor that `needs: 'url'`, and a preview. It may name an editor too: an editor of the
file's bytes (`BytesEditorElement` in `common`, which the image format's `<image-editor>` keeps),
or an editor of its text where the entry says so. The preview's element answers to
`UrlPreviewElement`, the role's contract in `common` (`setSource(src, name)` and the ready signal),
and keeps its own tag and its own exported
type extending that contract (`VideoPreviewElement`), to which it adds what is its alone once a host
asks for it. `ImagePreviewElement` is the same contract under image's name. The URL template
(`npm run new-format -- <name> --url`) starts one: `<name>PreviewElement`, the empty, loading,
loaded and failed states, and `describeUrlPreviewContract` with hooks for its media.

**What a host's URL owes such a format.** The element is given a URL and no more: the browser's
player, or pdf.js, asks that address for what it needs. So seeking and reading in part are the
host's server's to give, and no method of the element's:

- the file's bytes with its content type;
- an answer to a `Range` request (`Accept-Ranges: bytes`, `206` with `Content-Range`, `416` past
  the end). Without it a player cannot seek to what it has not been sent, and a large file is
  sent whole;
- a validator (`ETag`, honoured in `If-Range` and `If-None-Match`), so a browser keeps what it
  has and a range of one version is never laid beside another's.

The local host's raw route does all three ([its README](packages/hosts/local/README.md)). A host
holds its own route to them with `describeUrlRoute`, from
`@stillpointlab/common-format/testing/host` ([`common`'s README](packages/common/README.md)). An
image needs the first alone. An editor of text is given text, not a URL. An editor of bytes is given the
URL its preview is given, reads the file itself, and hands the host the bytes to save
([the contracts](packages/common/README.md)); the local host writes them by `PUT` to the raw
route.

Formats may add subpaths of their own (`md` has `./markdown` and `./document`, `code` has
`./diff`, `sheet` has several).

**The root (`.`) registers no element,** in every format. It holds the format's core, when it has
one, its elements' types, and the logging setters. An element's class is exported from the root as
a type only; the class itself is its entry's. So a host that wants an element imports that
element's entry, and importing a root loads no editor, no engine and nothing a bundler must keep:
no root is in a package's `sideEffects`. In every format and both templates, `src/index.test.ts`
holds this, so a format made with `new-format` starts with it.

`packages/common` (`@stillpointlab/common-format`) holds what every surface shares and nothing
else: the injectable logging (`setErrorHandler`, `setReporter`; one instance for all formats, which
each format also re-exports), the element contracts the host drives (`PreviewElement`,
`EditorElement`, `UrlPreviewElement` with its image name `ImagePreviewElement`, `DiffElement`),
the ready gate behind them, the `--spl-*` SCSS tokens (see "Theming"), and the contract
conformance suites (`@stillpointlab/common-format/testing`).

### Ready

Every element answers `whenReady(): Promise<void>` with _settled_ semantics: it resolves once the
element is hydrated (its lazy engine, if any, loaded and its view built) and the most recent
content it was given has reached its DOM. A later `setContent` starts a new cycle, so
`await el.whenReady()` right after a set resolves once that set is visible. The state is reflected
as a boolean `ready` attribute (so `md-editor[ready]` selects settled elements) and announced by a
non-bubbling `ready` event each time the element settles; disconnecting makes the element pending
again. Elements implement it with `createReadyGate(this)` from `common`. A host must never wait for
readiness before its first `setContent`: content set early is buffered and shows as soon as the
element can. Readiness is for what needs the engine, such as `focus()`, keymap modes, reading back
normalised content, and tests.

Cycles carry tokens: `begin()` returns one, `settle(token)` is ignored once a newer cycle has
begun, and `isCurrent(token)` tells an asynchronous continuation whether its cycle is still the
live one. An element that loads an engine checks `isCurrent` after every `await` and stops if a
newer connection has taken over (a DOM move is a disconnect and a reconnect in one tick), and it
settles the live cycle on every path: success, a failed load, and nothing left to do.

### Registration and attributes

Elements register with `defineElement(tag, constructor)` from `common`, which leaves a tag that is
already registered alone (and warns if a different copy of the package registered it), so loading
an element module twice never throws.

Attributes follow one of two rules. Contract attributes compare to an explicit value:
`readonly="true"` makes an editor read-only, and a bare `readonly` does not. Display options are on
when present and not `"false"`, so `<code-diff wrap>` and `wrap="true"` wrap and `wrap="false"`
does not; an option that defaults on is off only with `"false"`. `booleanAttribute(el, name,
{ defaultOn })` from `common` reads the second kind. The raw view's `view` attribute is an enumerated
contract attribute: `"raw"` asks for the raw view, and absent or any other value means the rich one.

### Raw view

A surface over a text format can show its source as text: its _raw view_, beside its rendered
_rich view_. It is an optional capability of the contracts, like the keymap modes. An element that
supports it observes a `view` attribute (`"rich"` or `"raw"`), reflects its current view there, and
dispatches a non-bubbling `view-change` event with `{ view, reason }`. The reason is `user` (the
element's switch), `host` (the host set `view`) or `fallback` (the element switched by itself).
There is no `view` property.

The rules, which `describeRawViewContract` proves:

- **Switching never changes the text.** `getContent()` is byte-identical before and after a switch
  with no edit in between.
- **Raw is the text.** In raw, `getContent()` returns the raw text verbatim. Each raw edit emits
  `content-change` with `{ content }`, and leaving raw emits nothing more. `setContent` replaces the
  text and stays in raw.
- **Leaving raw re-parses.** If the text does not parse, the element stays in raw and announces the
  current errors in its notice. A host that set `view="rich"` sees the attribute reflected back.
- **Fallback.** Content the rich view cannot show (it does not parse, its engine failed to load, or
  a format's limit) opens in raw with a notice saying why, with reason `fallback`. In an editor,
  fixing the text does not switch back by itself; a preview returns to the rich view when valid
  content arrives, since nobody can fix the text there.
- **Read-only never changes the view.** Both views are uneditable, and the switch still works.
- **Line endings are kept.** Text with CRLF (or CR) line endings reads back as set, and a raw edit
  writes the whole text with the line break the text was set with: `<code-editor>` and the
  textarea both report LF otherwise. Text with mixed line endings is returned as set until an
  edit, and with its first line break throughout after one. `lineBreakOf` and `withLineBreak` are
  the helpers.

Editors put a "Raw Text" switch (`createSwitch` with `RAW_VIEW_LABEL`, checked in raw) last in their
toolbar. Previews have no switch; the host decides whether to offer one. The pieces in `common`:

- `createViewState(el)` keeps the current view in step with the attribute: `commit(view, reason)`
  reflects it and dispatches `view-change` when it changed, `reflect()` writes it back after a
  refused request, and `reflecting` lets `attributeChangedCallback` ignore the element's own writes.
- `createRawSource({ value, language, readonly, label, onInput })` is the editable raw surface: a
  `<code-editor>` when the host registered one, else a `<textarea>`. `createRawView({ value,
language, label })` is the read-only one: a `<code-preview>` or a `<pre>`. Both are marked
  `data-spl-raw` and styled by `@use 'common/src/styles/raw';`.
- `createNotice({ tone, title, items, announce })` is the banner that says why, styled by
  `@use 'common/src/styles/notice';`. `announce: 'assertive'` makes it an alert, for errors the user
  just caused.

An editor with a raw view also implements the contract's keymap-mode methods for its raw text,
through `createKeymapState(el)`: the `keymap-mode` attribute (reflected), `keymap-mode-change`, and
`getSupportedKeymapModes` / `getKeymapMode` / `setKeymapMode` (Normal, plus Vim while `<code-editor>`
is defined and the element is editable). The mode is recorded while the rich view shows and the raw
view opens in it; a choice made on the embedded `<code-editor>`'s toolbar comes back as the
element's own event, so a host stores one preference for every editor. The rich view's keys never
change. Read-only raw text runs in Normal without changing the recorded mode, and without an
event. `describeKeymapModeContract` proves it, in a test file of its own since it defines a
`<code-editor>` stand-in.

The text template's sample editor and preview implement all of it, so a new format starts with a
raw view. The harness has a Raw control, logs `view-change`, and registers `<code-editor>` and
`<code-preview>` (`?raw=plain` leaves them out).

### Lazy engines

An element that loads a heavy engine on demand (ProseMirror in `md-editor`, CodeMirror in the code
elements) composes three functions from `common` instead of hand-writing the lifecycle:

- `createLazyLoader(load)` wraps the element's dynamic imports, defined once at module level, so
  every instance shares one import; a failed import is retried by the next connection.
- `hydrate(gate, { load, build, fail })`, called from `connectedCallback` after rendering the
  loading state, begins a ready cycle, loads, and calls `build` only while that connection is the
  live one. It settles when `build` (which may be async) finishes, and calls `fail` and settles if
  the load or the build throws. A connection superseded by a move or reconnect does nothing.
- `createStatus(kind, message)` renders the `loading`, `empty` or `error` placeholder, styled by
  `@use 'common/src/styles/status';`, with the standard texts in `STATUS_MESSAGES`.

The element keeps everything else: its fields, `render()`, the code that builds its view, and its
teardown in `disconnectedCallback`. There is deliberately no base class.

### Workers

A format whose library works in a web worker (pdf.js), or whose own work would freeze the page
(the image editor's save), ships the worker as a file of its own, which each host loads from its
own origin: neither host's policy lets a worker be a `blob:` URL, and
neither needs a line of its own for a format's worker. Where it is named (its `name`, a log line),
it is `<format>-worker`.

| Part    | Entry      | Source                 | Built file       |
| ------- | ---------- | ---------------------- | ---------------- |
| Worker  | `./worker` | `src/worker/worker.ts` | `dist/worker.js` |
| Starter |            | `src/worker/start.ts`  | in the entry     |

- The package's `tsup.config.ts` adds `worker: 'src/worker/worker.ts'` to its entries, and its
  `package.json` exports `"./worker": { "import": "./dist/worker.js" }`.
- One module beside it starts it, by this expression and no other: a host's Vite build follows
  only `new Worker(new URL('<literal>', import.meta.url), <static options>)`.

  ```ts
  // src/worker/start.ts
  export function startWorker(): Worker {
    return new Worker(new URL('./worker.js', import.meta.url), {
      type: 'module',
      name: '<format>-worker',
    });
  }
  ```

  The package's build leaves the address as it is, beside `dist/worker.js`; a host's Vite build
  (Context Manager's, the local host's) follows it to the file and emits the worker as one of its
  own assets; the local host, which reads a package's source in its build and in development mode,
  finds `src/worker/worker.ts` as the `worker.js` beside `start.ts`. Named any other way
  (`src/worker/index.ts`, a starter in another folder), the local host does not find it.

- The starter is one entry's alone, imported statically: the preview's element imports
  `startWorker`. Imported by two entries, or loaded with `import()`, it is built into
  `dist/chunks/`, where `./worker.js` names nothing, and `splitPackage` fails the ESM build. A
  library loaded on demand is handed the started worker (pdf.js: as the `port` of a `PDFWorker`,
  one worker for each document, ended by the element as it lets the document go, since a worker
  busy with a page cannot be interrupted).
- jsdom has no `Worker`: an element that starts one on connect keeps the throw from escaping, or
  its tests mock `startWorker`.
- The rule holds for the ESM build alone. The CJS build parses, but the worker's address there
  resolves against `dist/chunks/`, and the build does not fail. Both hosts load the ESM build:
  the CJS build of the PDF preview is not a supported way to load its worker, or the files it
  fetches by name.

No worker is a way too: where a library runs without its worker, the format ships without one and
says so in its README (hls.js does).

### Files fetched by name

A library may fetch files of its own by a folder's address and a name while it runs (pdf.js's
character maps and standard fonts). A host's build gives every file a name of its own, so no such
folder exists unless the host copies one, and neither host has a line for a format's files. So:

- **They are copied into the package,** from the installed library, beside the module that names
  them, by a generating step that runs where `gen:styles` does (`tooling/gen-pdfjs.ts` for pdf.js,
  which `gen-styles.ts` runs for a package that depends on `pdfjs-dist`). The copies are ignored
  by git, lint and prettier, as generated styles are, and the step writes nothing when they are
  current. The package's build copies them into `dist/` at the same places, so a host that builds
  from `dist/` emits them.
- **They are named by `new URL()`,** relative to the module beside them, in an entry's own file, as
  the worker's starter is: one `new URL('<literal>', import.meta.url)` a file, or one template
  (``new URL(`./pdfjs/cmaps/${name}.bcmap`, import.meta.url)``) for a folder, its ending fixed so
  a host emits those files and not what lies beside them. A host's Vite build emits each as a file
  of its own; in `dist/chunks/` the address would name nothing, and the build fails. The CJS
  build is not a supported way to load them (see the worker's last point above).
- **They are handed to the library through a function** that maps a kind and a name to an
  address and fetches it (pdf.js: its `BinaryDataFactory`), so only what a document needs is
  fetched.
- **A `data:` address is read without a fetch.** Context Manager's build writes a file under 4 kB
  into the code as one, and its `connect-src 'self'` refuses to fetch it.

What the library imports by a folder's address and has no function for (pdf.js's decoders'
fallbacks) has no way in as published. The PDF format writes a copy of pdf.js's worker with that
one line changed, and its README says why; that is pdf.js's alone, not this convention.

### Toolbars

Each format builds its own toolbar and owns its commands. `common` supplies only behaviour and
states every toolbar must share, as functions the format calls and mixins it includes:

- `moveToolbarFocus(event, items)` and `setToolbarTabStop(items, preferred)`: the toolbar is one
  tab stop, and ArrowLeft, ArrowRight (wrapping), Home and End move between its enabled controls.
- `dismissOnOutside(inside, { isOpen, close, escape })`: closes a popover or menu on a pointer
  outside it, or on Escape, across shadow roots; returns a dispose function.
- `isReadonly(el)` and `reflectReadonly(el, target, readonly?)`: the contract's `readonly="true"`,
  and `aria-readonly` on the editing root.
- `createSwitch({ label, checked, disabled, onToggle })`: the on/off switch (`role="switch"`),
  styled by `@use 'common/src/styles/switch';`. `onToggle` may return false to refuse the change.
- `@use 'common/src/styles/toolbar';` provides `toolbar.focus-ring` and `toolbar.disabled`, the
  keyboard focus and disabled states, included in each format's own button classes. Sizes and
  layout stay with the format.

Every toolbar carries `role="toolbar"` and an `aria-label`, icon-only buttons have an accessible
name, and popover triggers expose `aria-haspopup` and `aria-expanded`. There is deliberately no
toolbar component or command schema in `common`.

### Theming

Every colour an element draws comes from a `--spl-*` custom property, defined once in
`packages/common/src/styles/_tokens.scss` with a light default. A host themes every surface by
setting the properties on `:root` or any ancestor, and provides dark values the same way (the
harness does it in `tooling/harness/harness.css`, Context Manager in its base stylesheet). Elements
ship light defaults only and carry no `prefers-color-scheme` rules of their own.

| Property                     | Light default              | Colours                                  |
| ---------------------------- | -------------------------- | ---------------------------------------- |
| `--spl-background-primary`   | `#ffffff`                  | element surfaces, editing areas          |
| `--spl-background-secondary` | `#f5f5f5`                  | toolbars, gutters, secondary panels      |
| `--spl-background-muted`     | `#f8f8f8`                  | quiet panels (frontmatter, chips)        |
| `--spl-background-hover`     | `#e8e8e8`                  | hovered controls and menu items          |
| `--spl-hover-gray`           | `#d9f0e3`                  | the board's hovered drop targets         |
| `--spl-pool-surface`         | `#e7e4da`                  | the task board's Unassigned pool         |
| `--spl-surface-overlay`      | `#ffffff`                  | popovers and menus                       |
| `--spl-header-bg`            | `#f6f8fa`                  | table headers, sheet toolbar and notices |
| `--spl-code-bg`              | `#f0f0f0`                  | inline code and code blocks              |
| `--spl-text-primary`         | `#000`                     | body text                                |
| `--spl-text-secondary`       | `#333`                     | secondary text, labels                   |
| `--spl-text-color`           | `#444`                     | toolbar icons and controls               |
| `--spl-text-muted`           | `#666`                     | hints, metadata, line numbers            |
| `--spl-text-faint`           | `#888`                     | quiet notes (the pool order warning)     |
| `--spl-border-color`         | `#eee`                     | element frames and dividers              |
| `--spl-border-light`         | `#ddd`                     | light rules, table borders               |
| `--spl-border-dark`          | `#ccc`                     | inputs, menu outlines                    |
| `--spl-border-strong`        | `#b0b0b0`                  | table cell borders                       |
| `--spl-primary-color`        | `#33312a`                  | the board's drag and kind accents        |
| `--spl-primary-blue`         | `#0066cc`                  | accent: links, active states, selection  |
| `--spl-primary-blue-hover`   | `#0052a3`                  | accent on hover                          |
| `--spl-focus-ring`           | `#0969da`                  | focus outlines                           |
| `--spl-button-bg`            | `#2f6b5b`                  | filled buttons and active toggles        |
| `--spl-button-text`          | `#ffffff`                  | text on filled buttons and accents       |
| `--spl-error-color`          | `#dc3545`                  | error text and danger actions            |
| `--spl-error-bg`             | `#fff1f1`                  | error panels                             |
| `--spl-error-bg-subtle`      | `rgba(220, 53, 69, 0.08)`  | error line highlights                    |
| `--spl-error-border`         | `#f2a7a7`                  | error panel borders                      |
| `--spl-warning-color`        | `#5f4400`                  | warning text, incomplete status          |
| `--spl-warning-bg`           | `#fff8e6`                  | warning panels and badges                |
| `--spl-warning-border`       | `#f0c36a`                  | warning panel borders                    |
| `--spl-success-color`        | `#166534`                  | success text, complete status            |
| `--spl-success-bg`           | `#dcfce7`                  | success badges, conditional markers      |
| `--spl-info-color`           | `#1d4ed8`                  | informational text, template slots       |
| `--spl-info-bg`              | `#dbeafe`                  | informational badges, template slots     |
| `--spl-alert-color`          | `#d9662b`                  | check-in chips, inventory warning frames |
| `--spl-alert-bg`             | `#f9e7d8`                  | the inventory's check-in bar and notices |
| `--spl-alert-text`           | `#8a4516`                  | text on alert backgrounds                |
| `--spl-gold-color`           | `#b98a24`                  | the board's selected card                |
| `--spl-chip-hover-bg`        | `rgba(139, 92, 246, 0.1)`  | hovered outlined chips                   |
| `--spl-code-active-line-bg`  | `rgba(88, 166, 255, 0.12)` | CodeMirror's active line                 |
| `--spl-code-selection-bg`    | `rgba(88, 166, 255, 0.38)` | CodeMirror's selection                   |
| `--spl-code-meta`            | `#404740`                  | code: a directive, a tag's punctuation   |
| `--spl-code-keyword`         | `#708`                     | code: a keyword                          |
| `--spl-code-atom`            | `#219`                     | code: an atom, a boolean, a label        |
| `--spl-code-literal`         | `#164`                     | code: a number, a patch's added line     |
| `--spl-code-string`          | `#a11`                     | code: a string, a patch's removed line   |
| `--spl-code-regexp`          | `#e40`                     | code: a regular expression, an escape    |
| `--spl-code-definition`      | `#00f`                     | code: a variable where it is defined     |
| `--spl-code-local`           | `#30a`                     | code: a local variable                   |
| `--spl-code-type`            | `#085`                     | code: a type, a namespace                |
| `--spl-code-class`           | `#167`                     | code: a class                            |
| `--spl-code-macro`           | `#256`                     | code: a macro                            |
| `--spl-code-property`        | `#00c`                     | code: a property where it is defined     |
| `--spl-code-comment`         | `#940`                     | code: a comment                          |
| `--spl-code-invalid`         | `#f00`                     | code: what does not parse                |
| `--spl-media-backdrop`       | `#0d1117`                  | the ground under a video, dark in both   |
| `--spl-shadow-color`         | `rgba(0, 0, 0, 0.18)`      | popover and menu shadows                 |
| `--spl-overlay-scrim`        | `rgba(0, 0, 0, 0.5)`       | the backdrop behind a modal dialog       |
| `--spl-drag-shadow`          | one soft black layer       | a dragged card's ghost                   |
| `--spl-popover-shadow`       | one soft black layer       | the board's tracked-file preview         |
| `--spl-overlay-shadow`       | two soft black layers      | a modal dialog's whole `box-shadow`      |

A format stylesheet starts with `@use 'common/src/styles/tokens' as *;` and uses the variables
(`$text-primary`, `$error-bg`, …) for every colour. A format may add properties of its own
(`--spl-sheet-*`, `--spl-xmdl-*`) as long as each falls back to a token, never to a literal.
`npm run lint` runs `tooling/check-tokens.ts`, which fails on a hardcoded colour in any format
stylesheet.

### Conformance

`@stillpointlab/common-format/testing` exports `describePreviewContract`, `describeEditorContract`,
`describeUrlPreviewContract` (and `describeImagePreviewContract`, the same with image's hooks) and
`describeDiffContract`: vitest `describe` blocks a format runs in `src/contract.test.ts` for each
element it ships. They prove readiness, set and read back, `content-change` on user edits and never
on `setContent`, `readonly`, keymap modes and focus, settling after a DOM move and after a
reconnect, a URL preview letting its source go for the empty one in the page and out of it, and
take hooks for what only the format knows (how to tell content reached the DOM, how
to perform one edit, how its media is told it loaded or failed). They use no fake timers, private fields or jsdom-specific stubs, so they run
unchanged under vitest browser mode. What needs a real browser (a clip that plays, a page that is
drawn) is a package's `*.browser.test.ts`, run by `browserTest()` and not by `npm test`: see
[Testing](#testing).

Styles: write SCSS next to the component. `gen:styles` compiles every non-partial
`src/**/<name>.scss` into a sibling `<name>.styles.ts` exporting `<name>Styles`; the generated files
are ignored by git, lint and prettier, and every build, test and typecheck script regenerates them
first.

Build order: packages resolve each other through their built `dist/`. The formats depend on
`common`, and the inventory app also on `sheet-format`, so the root `typecheck` and `test` scripts
build those two first (`npm run build:deps`). Inside one package, run that once from the root before
`npm test` or `npm run typecheck` there. A package that starts depending on another workspace adds
it to `build:deps`.

Dependencies: there is one `package-lock.json`. Refresh with `npm outdated` → update → `npm run
check`. The `minimatch` override and the `eslint-plugin-import-x/rules/order` import mirror
Context Manager's dependency policy. Revisit each when its upstream dependencies change.

## Process

Work on this repository is tracked on its own boards under [`docs/tasks/`](docs/tasks/README.md),
in the same stage / phase / task shape Context Manager uses. The migration out of the five editor
repositories and into Context Manager is tracked in Context Manager's own tasks until it completes.

## Consumers

Context Manager mounts this repository as a git submodule and lists its packages in its npm
workspace, so the application's lockfile governs these packages when they are installed there.
