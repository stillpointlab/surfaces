# @stillpointlab/common-format

What every surface shares. No elements of its own.

- **Logging.** `setErrorHandler`, `setReporter`, `reportError`, `report`: injectable, console by
  default. One module instance serves every format, so a host configures it once; each format also
  re-exports the setters for callers that configure through the format they load.
- **Contracts.** `PreviewElement`, `EditorElement`, `UrlPreviewElement` (a preview given a URL;
  `ImagePreviewElement` is its older name), `BytesEditorElement` (an editor given a URL, below),
  `DiffElement` and the
  keymap-mode types: the structural interfaces a host drives a surface through. All extend
  `ReadyElement`: `whenReady()` resolves once the element is hydrated and its latest content is in
  the DOM, mirrored by a `ready` attribute and event.
- **The bytes editor.** `BytesEditorElement` is the editor of a format that is given a URL: a
  `UrlPreviewElement` that reads its source by `setSource(url, name)` and answers the file's bytes
  for the host to save. The version the file is saved against is the host's to keep; the element
  never sees it.
  - `getSaves()` answers `BytesSaves`: `over`, whether its bytes may replace the file, and `copy`,
    the ending (`.png`) of the file a copy would be, or `null` when it can make none. Until the
    source has loaded it is `{ over: false, copy: null }`. Some files are shown and cannot be
    saved over (a GIF, a 16-bit PNG), and which they are is partly in the file's content, so the
    element says, and the host draws Save and "Save a copy" from it.
  - `getBytes('over' | 'copy')` answers `{ bytes: Blob, edit }`: the file as it would be saved now
    and the count of edits it includes. It rejects, with an `Error` whose message a host may show,
    for a save `getSaves()` does not offer or one it cannot make, and changes nothing when it does.
  - `markSaved(edit)`: the host saved over the file what `getBytes('over')` answered with `edit`,
    so the file now holds that state. It is for a save over the file alone; a copy is another
    file.
  - Two events, neither bubbling. `dirty-change` (`{ dirty }`, `DirtyChangeDetail`) is sent when
    what the editor holds stops or starts being its clean state, what it was last given or what
    `markSaved` last said the file holds: on an edit, on its own undo back to that state, on
    `markSaved`, and on a new source after edits; never twice running with the same value.
    `saves-change` (a `BytesSaves`) is sent when `getSaves()` would answer otherwise than it last
    did: once the source has loaded, and on an edit that changes what can be saved.
  - **The count.** `edit` counts every change to what the editor holds, its own undo among them,
    and only grows while one source is held, so a count names one state of what it holds.
    `markSaved(edit)` makes the state `getBytes('over')` answered with that count the clean one,
    whatever has been edited or undone since, and the editor says by `dirty-change` whether what
    it holds now differs from it. So an edit made while a save is on its way stays unsaved, and so
    does an undo back to what the editor was given, since the file holds the edit; an undo back to
    the saved state later is clean. A count the editor never answered from `getBytes('over')` for
    the source it holds now (one from before a new source, one answered for a copy alone, a number
    it never gave) changes nothing. To keep this, the editor keeps the state it answered for each
    count until a new source; it may keep the latest few alone, since a host waits for one save
    before the next, and a count it let go changes nothing and leaves it unsaved. A save takes
    time, and comparing two pictures is a read of both, so the count stands where the text pane
    compares strings.
  - **One read for each source.** The editor reads its address once for each source it is given,
    and `getBytes` answers from what it read: it never asks for that address again while it holds
    the source. A host may leave it on an address whose file has since been renamed, changed or
    saved over, which may then answer another file, or none; only a new source is a new read.
  - A new source drops the edits and the editor's own history and is never an edit; the empty one
    lets the file go. A saved file is not a step to undo: the editor keeps its own history across
    saves while the file is open. `readonly="true"` disables editing; `getBytes` still answers.
  - **What a host does, in order:** listen for `dirty-change` and `saves-change`, then set the
    source; on Save, `getBytes('over')`, write the bytes over the file at the version the host
    holds for it (the one it learned just before it gave the source, or its last save's), and
    when the write lands `markSaved(edit)` with the count that call answered; on "Save a copy",
    `getBytes('copy')` and write a new file with that ending, with no `markSaved`.
- **Ready gate.** `createReadyGate(host)` implements that for an element: `begin()` returns a cycle
  token before asynchronous work, `settle(token)` marks the element ready when that cycle lands
  (ignored if a newer cycle began), `settle()` with no token is for synchronous work, and `begin()`
  on disconnect makes the element pending until it is connected and rendered again.
- **Media.** For a preview over an `<audio>` or a `<video>`. `mediaFailureOf(media)`, after its
  `error` event: `'load'` when the file did not arrive, `'decode'` when it arrived and the browser
  has no decoder for it. `MediaError.code` decides it when it can; for
  `MEDIA_ERR_SRC_NOT_SUPPORTED`, which Chromium and Firefox give a 404 and a file of noise alike,
  it asks the address once (`fetch`, the body let go, no cache), and an address that gives no
  answer within 30 s is `'load'`. The limit is generous on purpose: a slow disk or a far server
  is not called a failure early, and it is there only so that `ready` settles at all.
  `explainMediaFailure(media)` is the same question with how it was told
  (`MediaFailureReport`): `failure`, `cause` in words for the host's error handler (the
  player's own error code, the server's status when it refused, a network error with no answer,
  no answer in time, or that the file arrived and the player cannot read it), and `timedOut`. `releaseMedia(media)` lets a
  media element go: paused, its `src` taken away, then `load()`, so it stops sounding and its
  download ends.
- **The format descriptor** (`@stillpointlab/common-format/format`), a light entry that touches no
  DOM, for hosts and for each format's own `./format` entry:
  - `FormatDescriptor`: which paths a format opens (`opens`, lower-case extensions with the dot),
    whether it needs a file's `text` or a `url`, its `preview` and optional `editor` (each a `tag`
    and a `load()` that resolves to the package's `./preview` or `./editor` module, so an element
    is never defined twice), and `apply(element, file)`, which hands a mounted element a
    `FormatFile` (`path` with `text` or `url`) through the format's own setter and attributes. The
    host creates, places, listens to and reads back the element through the contracts above. A
    format whose elements take attributes from the path may also have `applyPath(element, path)`,
    which sets those and leaves the content alone, for a host that renames an open file with
    edits in it.
  - **What an element is given.** An `editor` entry may have its own `needs`, where it is not what
    the descriptor's says; a `preview` entry's is always the descriptor's. `needsOf(format, role)`
    answers it: the editor entry's `needs` where it has one, the descriptor's otherwise. A host
    mounts an editor by what it needs: given a URL, it answers to `BytesEditorElement`; given
    text, to `EditorElement`. `apply` is then called with a file that carries `url` or `text`
    accordingly, and tells the two by which is there. So a format that needs a URL may name an
    editor of its bytes, or one of its text (`needs: 'text'` on the entry).
  - **One editor per descriptor.** Two files of one format that want different editors are two
    descriptors, the narrower registered first, since the registry's first match wins. An SVG is
    an image and text: its descriptor is the host's to compose, opening `.svg` alone, from the
    image format's preview (given a URL) and the code format's editor (given text), and is
    registered before `image`:

    ```ts
    const svgFormat: FormatDescriptor = {
      id: 'svg',
      opens: ['.svg'],
      needs: 'url',
      preview: imageFormat.preview,
      editor: { ...codeFormat.editor!, needs: 'text' },
      apply(element, file) {
        if (file.url !== undefined) return imageFormat.apply(element, file);
        codeFormat.apply(element, file);
        // The code format knows no `.svg`; its source is XML.
        element.setAttribute('language', 'XML');
      },
    };
    ```

  - `createFormatRegistry(formats, { fallback })`: `find(path)` answers the first registered
    format whose `opens` has the path's extension, without regard to case, or `null`. The
    extension is the file name's last dot onwards (`types.d.ts` matches `.ts`; a dotfile such as
    `.md` matches `.md`), as `extensionOf(path)` gives it; `fileNameOf(path)` is the last segment.
    `find` never reads a file: whether an unmatched file is text is the host's question, and a host
    that decides it is uses `fallback`. The registry holds no other policy, such as size limits.
  - **A format told by a file's bytes.** An ending can mean two things (`.ts` is TypeScript's and
    an MPEG-TS segment's), and a file can have the wrong ending or none. A descriptor may say how
    it knows its own files:
    - `knows(head)`: whether the file is one of its own, by its first bytes, at most `HEAD_BYTES`
      (512) of them. A best effort that never throws and answers no to text. A format of text has
      none.
    - `mayOpen`: endings another format opens by name, which this one opens where `knows` says
      so. `find` never answers by them.

    The registry holds the rule of when a host reads the bytes, so two hosts cannot differ on it.
    A host opening `path`:
    1. takes `find(path)`, or `fallback` where that is `null`;
    2. where `asksBytes(path)`, reads the first `HEAD_BYTES` bytes and takes `tell(path, head)`
       where that is not `null`;
    3. where the format it has is given text and the file cannot be read as text (it is not
       text, or is too large to be), reads the head then and takes `tell(path, head)`. Where that
       is `null`, the refusal stands.

    A file that is text therefore costs no read but its own. `asksBytes` is true only where no
    read as text would settle it: what would open the file is given a URL and another format's
    `mayOpen` has the ending, or nothing would open it at all. `tell` answers the first format
    registered whose `mayOpen` or `opens` has the ending and whose `knows` says yes, failing that
    the first of any whose `knows` does, failing that `null`. Creating a registry throws for a
    `mayOpen` with no `knows`, or with an ending of the format's own `opens`.

  - **Register in this order:** `md`, `xmdl`, `sheet`, `image`, `audio`, `video`, `pdf`, `code`,
    with `code` also as the fallback, as the local host does. The order matters where two formats
    open one ending: `code` opens `.md` and `.markdown` too, so markdown must come first, and
    `code` last. Context Manager's classifier tests a path in the same order without `audio`,
    `video` and `pdf`, which it does not register yet. No other format opens their endings, so a
    host that registers them before `code` still classes every other path as Context Manager does.

    ```ts
    import { createFormatRegistry } from '@stillpointlab/common-format/format';
    import { audioFormat } from '@stillpointlab/audio-format/format';
    import { codeFormat } from '@stillpointlab/code-format/format';
    import { imageFormat } from '@stillpointlab/image-format/format';
    import { mdFormat } from '@stillpointlab/md-format/format';
    import { pdfFormat } from '@stillpointlab/pdf-format/format';
    import { sheetFormat } from '@stillpointlab/sheet-format/format';
    import { videoFormat } from '@stillpointlab/video-format/format';
    import { xmdlFormat } from '@stillpointlab/xmdl-format/format';

    const registry = createFormatRegistry(
      [
        mdFormat,
        xmdlFormat,
        sheetFormat,
        imageFormat,
        audioFormat,
        videoFormat,
        pdfFormat,
        codeFormat,
      ],
      { fallback: codeFormat }
    );
    ```

- **The app contract** (`@stillpointlab/common-format/app`), a light entry for apps and the host
  pages that mount them:
  - `Result`, `ok()` and `fail()`: an answer is `{ ok: true, …fields }` or
    `{ ok: false, code, message, details? }`, and nothing throws for a rule.
  - The lifecycle half, `AppLifecycle` over `FolderNode`s: an app's manifest name,
    `validateAndScope` (the paths an instance owns, or a `ManifestFailure` with every error in its
    manifest in `details`; `manifestFailure` builds one) and `describeInstance` (what the host's
    tree shows).
  - The core half, `AppCore` over an `AppSnapshot` (the manifest path, the paths a host sees, the
    files' contents with its drafts laid over, and paths a new file may not use: plain data, no
    callbacks). `project(snapshot, view, facts)` answers the state one view renders, or `null` when
    its subject is gone; `facts` are what only the host knows, never its ids. `apply(snapshot, op)`
    answers the `FileChange`s an op makes (`write`, `create`, or `move` with the new content) or a
    refusal. `seed(input)` answers a new instance's files, and `placeNewFiles(files, { taken,
reusable })` whether they fit among a host's paths.
  - The module, `AppModule`: everything a host needs to run an app without knowing which it is.
    It names the app (`id`), its lifecycle and core, which element ops are the core's
    (`coreOps`) and which the host answers itself (`hostOps`), how an element op becomes a core
    op (`toCoreOp`, adding what only the host knows, such as the time), the element's `reply` to
    a core op from the instance after its changes, and `refusalClass(code, op)`: `not-found`,
    `conflict` or `invalid`, which a host maps onto its own answers. The harness answers both
    apps through their modules with one in-memory host (`tooling/harness/memory-host.ts`): the
    runner below over the memory port.
  - The element half, `AppElement<State>`: the host calls `setState`, and the element asks for ops
    with `requestOp(element, op)`, a cancelable `app-op` event the host claims and answers through
    `respond`. Nothing claiming it resolves to `OP_UNHANDLED`, and a host that throws to
    `OP_FAILED`. `answerOps(element, handler)` is the host's side. Ops carry paths, never a host's
    ids.
  - It also re-exports `createReadyGate` and the logging functions, so an app element needs nothing
    else from `common`.
- **Markup that escapes by default** (`@stillpointlab/common-format/html`), a light entry every
  component, format and app element builds its markup with:
  - `html`, a tagged template returning a `SafeHtml`. A `SafeHtml` value goes in as it is, an array
    item by item, `null`/`undefined`/`false` add nothing, and anything else is converted with
    `String()` and escaped (`&`, `<`, `>`, `"`, `'`). Only `html` makes a `SafeHtml`: there is no way
    to mark a string as safe, so markup that must not be escaped is written in the literal parts.
  - `render(target, content)`, the one place markup is set; it refuses anything but a `SafeHtml`.
    ESLint holds components, formats, app elements and a host's page to it. One line is let
    through by name: `<md-preview>` sets the markup its renderer returns, which is the host's.
  - `escapeHtml(text)` for a string outside a template (works in Node), and `isSafeHtml(value)`.
  - Escaping does not make data safe as an attribute name or an unquoted attribute value, inside
    `<script>` or `<style>` (set a stylesheet as `textContent`), or as a URL: it does not stop
    `javascript:`, so an `href` comes from code that builds the URL, never from a data string.
- **Conformance suites** (`@stillpointlab/common-format/testing`). `describePreviewContract`,
  `describeEditorContract`, `describeUrlPreviewContract` (and `describeImagePreviewContract`, the
  same suite with image's hooks), `describeDiffContract`, and for the raw
  view `describeRawViewContract` and `describeKeymapModeContract`, and for app elements
  `describeAppElementContract`: vitest suites a format or app runs for each element it ships, asserting what the contracts promise and nothing more.
  They import `vitest`, so they live in their own entry and never reach a runtime bundle.
  - **A save keeps the file.** `describeSaveKeepsFile(tag, options)` is no contract's suite: it
    reads what a host would save. Each of `files` comes back from `getContent()` as it was set,
    with no edit. Each of `edits` is a file, one edit a person would make, and `kept`, the file
    with that edit and nothing else. An edit the editor writes otherwise today is marked `known`
    with the card that tracks it, and gives `written`, the text it writes: the case passes while
    that is what is written and fails when anything else is, so a fix takes the mark off. `open`
    gives the element a file's text when that is not `setContent`, and `kind` names the kind of
    file when a tag runs the suite for more than one.
  - **Bytes editors.** `describeBytesEditorContract(tag, options)` runs `describeUrlPreviewContract`
    first, with the same options, and then the bytes editor's own cases: no `dirty-change` for
    `setSource`; `getSaves()` before the load and `saves-change` after it; one `dirty-change` for
    an edit; an undo back to what was given or saved; `getBytes`'s count; `markSaved` with the
    count, after an edit made since, after an undo made since, and with a count never answered;
    the refusals; a new source after an edit; one read of each source, a second refused, with an
    edit, `getBytes` and `markSaved` still working; `readonly="true"`; and `focus()`. Its own
    options: `edit(el)`, one edit a person would make; `undo(el)`, optional, the editor's own undo
    (without it the undo cases are skipped, and their names say so); `saves`, what `getSaves()`
    answers once `src` has loaded (the `markSaved` cases need `over`); `readBytes(blob)`,
    optional, asserting on each `Blob` the suite reads; `reads()`, optional, how many times the
    element has asked for a source so far (without it the case of one read is skipped, and its
    name says so); and `readonly`, default true.
  - **The sample bytes editor.** `defineSampleBytesEditor(tag, { fetch?, saves? })` defines the
    least element that keeps that contract, for tests (`common` runs the suite over it; a host's
    tests of its Save mount it): it fetches its source, shows the file's size, and has
    `button[name="append"]`, which appends a byte, and `button[name="undo"]`, which takes the last
    edit back. It saves over any file, and its copy keeps the file's ending. jsdom has no server,
    so a test gives it a `fetch` and answers each request when it chooses (with a `Response` over
    a `Uint8Array`, or any `{ ok, status, arrayBuffer() }`); `saves(bytes, name)` replaces what it
    can save, so a host's test can see Save or "Save a copy" go away. No page ships it.
  - **Format descriptors.** `describeFormatDescriptor(format, samples, { load })`, which each
    format runs in a test file that imports only its `./format` entry: importing the entry defines
    none of the format's tags, `preview.load()` (and `editor.load()`) defines its tag, and for each
    sample `apply` on a connected element then `whenReady()` settles, with `getContent()` reading
    back the text for an editor given text. Each entry is given what it needs itself (`needsOf`):
    the sample's text, or its URL. A format with `applyPath` is given another sample's path and
    its own again: the content stays and the attributes are back to what `apply` set. Samples are
    `FormatFile`s, at least one per family of extensions, with `text` where an entry needs text
    and `url` where one needs a URL (both for an SVG's shape: a preview given a URL, an editor
    given the text). `load` finishes what jsdom never loads (an image) before the wait. A
    descriptor with `knows` gives `heads` too, the first bytes of files of the format, one per
    mark it tells them by: `knows` says yes to each, no to an empty head, to 512 bytes of text and
    to 512 zero bytes, and throws on no length of head. `knowsProblems(format, heads)` is that
    check on its own, answering what is wrong in words.
  - **Hostile states.** `hostile(state, { except })` returns a deep copy with `HOSTILE_PAYLOAD`
    appended to every string (object keys and the `except`ed property names, such as a `mode` the
    element switches on, stay as they are). The payload breaks out of a quoted attribute and opens
    an `<img data-hostile>`. `expectNoHostileMarkup(root)` throws if any of it became markup in
    `root` or the open shadow roots inside it:

    ```ts
    element.setState(hostile(fixture, { except: ['mode', 'type'] }));
    await element.whenReady();
    expectNoHostileMarkup(element);
    ```
- **App core suite** (`@stillpointlab/common-format/testing/app`). `describeAppCore`: a vitest
  suite an app core runs over fixture folders. Every fixture mounts, and each change re-parses and
  keeps comment lines, CRLF line breaks and the final newline (or its absence), the parts of a
  byte-preserving rewrite that can be checked without knowing the format. A core that implements
  `AppCore` gives a `core` hook: each op is applied to a fixture, its changes written, and a view
  projected before and after (the round trip). An op whose core reads host facts beyond the files
  (a pending move, say) lays them on through its `snapshot`. A core that does not yet gives `rewrites`, each a
  `text → text` function. An optional `lifecycle` hook checks the core's `AppLifecycle` over the
  same fixtures. A rewrite that always ends with a line break (an append at
  the end of the file) sets the `addsFinalNewline` gap, recorded in the follow-ups. A separate entry, so it never loads the element suites.
- **YAML helpers** (`@stillpointlab/common-format/yaml`). `formatYamlScalar`: a scalar written plain
  when YAML reads it back as the same value, otherwise JSON-quoted. DOM-free, for the app cores.
- **The host contract** (`@stillpointlab/common-format/host`), DOM-free and Node-free (its test
  fails the built entry if it names anything from either):
  - `StoragePort`: what a host's storage answers. `list()` the folder's `FolderNode`s, `get(path)` a
    text file with an opaque `version` (the local host's is a SHA-256 of the bytes), `put(changes)`
    all or none, and `status()` per path (`FileStatus`: `changed`, `new`, `moved`, `deleted`).
  - `PortChange`: an app's `FileChange` with an optional `base`, the version the writer read (a
    mismatch refuses the whole `put`), plus a `delete`, and a `move` without `content` that keeps the
    file's bytes. A `write` or a `create` may carry `bytes: Blob` in place of `content`
    (`BytesChange`), exactly one of the two: a picture, a recording, any file that is not text. A
    string in `content` is always written as that text, base64 or not. `HostRefusalCode` names the
    `HOST_` codes a port refuses with.
  - **Two kinds of version**, both opaque strings: the one `get` answers for a text, and the one
    `put` answers for a bytes change (the local host's is its raw route's validator, size and
    time, which it also sends as the file's `ETag`). A `base` may be either kind on any change, and
    the port checks it as the kind it is, so a `delete` or a `move` of a picture names the version
    its reader holds. A file written as bytes whose bytes are text is read by `get` as any text.
    No method reads bytes: a bytes read is the host's URL for the file.
  - What a host's server sends a page: `HostEvent` (`changed` with paths, or `listed`),
    `HostListing` and `HostRoot`. The local host's routes are in
    [`packages/hosts/local`](../hosts/local/README.md).
  - `HostChange`: one file that differs from the last commit, with its old path (`from`) when it
    moved and its text then (`base`) when the host can read it.
  - **The runner**, one for every host, over a `StoragePort` and a `RunnerHost` (`port`, `now()`,
    and `know(module, loaded)`: the module's facts and the snapshot's host parts, which the runner
    lays over the files and never looks inside). `loadInstance` lists the port, reads the
    manifest, asks the lifecycle for the scope and reads it, answering a `LoadedInstance` with the
    version of each file and one `revision` for them all. `runOp` runs an op in seven steps: a
    core op (`APP_OP_UNKNOWN`), inside the module's bounds, loaded with what the host knows,
    applied, every change the instance's (`APP_PATH_OUT_OF_SCOPE`), written in one `put` at the
    versions read (a path named twice is `APP_CHANGES_INVALID`), and replied from the instance
    loaded again, with its revision. `projectView` reads a view, `createInstance` seeds, places
    and creates an instance. `hostRefusalClass(code)` classes the runner's and the port's codes
    (a file that moved on under an op is a `conflict`); any other code is the module's.
  - **The memory port**, `createMemoryPort(files, { committed? })`: a `StoragePort` over a map of
    paths to text with the local host's rules for `put` and its refusal codes, and `changes()`,
    `commit(paths?)` and `files()` beside them. The harness runs its apps on it. It takes a bytes
    change: its version is `"<size>-<digest>"` in quotes, never a text's bare hex; `bytes(path)`
    answers any file's bytes, `files()` the text files alone, and `changes()` lists a file that is
    not text without its `base`.
- **Storage port suite** (`@stillpointlab/common-format/testing/host`).
  `describeStoragePort(name, make, { status?, bytes? })`: the port's rules as vitest tests, which the
  memory port runs here and the local host's port runs over a temporary repository, so the two
  cannot drift apart. Given `bytes(port, path)`, a way to read a file's bytes, it runs the bytes
  change's cases too: a create and a write of a `Blob`, and a `base` of either kind on every
  change. A separate entry, so it never loads the element suites.
- **URL route suite** (the same entry). `describeUrlRoute(name, make)`: what a host's server owes
  a format that is given a URL and no more (`FormatFile.url`), as vitest tests a host runs over its
  own route. The suite hands `make` 4,096 bytes; `make` stores them where the route serves a file
  and answers `{ type, ask(headers), change?(bytes) }`. It then asks what a player and pdf.js ask:
  the whole file (its type, `Accept-Ranges: bytes`, an `ETag`); six ranges (`206`, the
  `Content-Range` that matches the bytes sent); a range past the end (`416`); `If-None-Match` and
  `If-Range` with the file's validator and with another; a range asked for with
  `Accept-Encoding: gzip`, which must not come back compressed; and, with `change`, the file after
  a save. `ask` should go through whatever compresses the host's answers, if anything does. It
  uses `Response` and vitest alone, so it runs wherever the host's server tests run. The local
  host runs it at its handler and over HTTP. Its own test (`url-route.test.ts`) shows each check
  failing on a sample route that breaks the one rule it holds.
- **Tokens.** `src/styles/_tokens.scss`: the `--spl-*` color custom properties with defaults, plus
  spacing and radius scales. Formats pull them in with `@use 'common/src/styles/tokens' as *;`
  (the style generator adds `packages/` to the Sass load path).
