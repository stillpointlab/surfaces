---
column: done
created: 2026-11-27T18:40:00-07:00
tags: [common, hosts, host-contract, spike]
---

> Tech-spike working notes: capture the question, what you find, and where it points — enough that a
> brief can be distilled from it later. Keep it honest about uncertainty; link sources. The
> `column:` frontmatter above drives this file's card on the task board (absent for pooled spikes).

# Spike: writing bytes through the storage port

## Question

The [media previews brief](../../phase1/briefs/media_previews.md) put this spike in the stage's
close (ruling 7), "so [very basic media editors](../../../unassigned/seeds/basic-media-editors.md)
can start from an answer". The storage port (`packages/common/src/host/index.ts`) reads and writes
text: `get` answers `{ text, version }` and refuses a file that is not UTF-8 or is over 2 MiB;
`put` writes text, or moves and deletes a file whole. What would it take for an editor to read
and save a file that is not text?

The card is written at the opening of phase 5, before the spike is run, to hold what the stage
has already asked of it.

To answer:

1. **The shape of a write.** A change that carries bytes (a `Uint8Array`, a `Blob`, a stream)
   beside the changes that carry text, in the same all-or-none `put`. What a version to write
   against is for a file whose text was never read (the raw route's validator is one answer).
2. **The shape of a read.** A preview is given a URL and asks it for ranges. What an editor is
   given: the same URL, the bytes whole, or a way to read a part. Jamie, 2026-11-27: "we should
   extend the preview and edit interfaces for the range request", and, on the previews, the
   surfaces contracts were what he meant. So an editor of bytes reads in ranges too, and this
   spike says through what.
3. **The editor's contract.** `EditorElement` is text in and text out (`setContent`,
   `getContent`, `content-change`). What an editor of bytes answers to: how it says it is dirty,
   how it hands over what to save, and whether a descriptor that `needs: 'url'` may name an
   editor.
4. **Size.** What bound a write has, in the page's memory and over the wire, and what a large
   file needs (a stream, parts, a file handed over by reference).
5. **Undo.** The local host's journal keeps the text of what it replaces or deletes, and for a
   file that is not text it asks first and cannot undo. What undo is for a saved picture or
   clip: a copy kept, a bound on what is kept, or none and said so.
6. **The local host:** its `put` route, its request check, its token, its limits on a body, and
   what git shows for a changed binary file (status, and the Changes view, which diffs text).
7. **Context Manager:** its goods hold no bytes yet
   ([its spike](https://github.com/stillpointlab/context-manager/pull/1322)). What a port over
   goods would need for bytes is asked there; this spike says what surfaces would ask of it.
8. **The first users, and what each has already asked:**
   - **[A drawn signature on a PDF](../../../../../packages/formats/pdf/docs/tasks/unassigned/seeds/a-drawn-signature-on-a-pdf.md):** a
     body of bytes about 1 kB larger than the original, a version to write against, a new path
     beside the original and never over it, and a way for the element to hand the bytes to the
     host ([the signing spike](../../phase4/spikes/signing-a-pdf.md), finding 5).
   - **The basic image editor:** a whole file replaced, of a few megabytes.
   - **Sound and film:** far larger, and likely the case that sets the shape.

## Findings

Run on 2026-12-02 on this machine (Linux, 16 cores, a CPU without SHA extensions, the home folder
on btrfs) with Node 24.21.0, Chromium 158.0.8127.18 and Firefox 159.0 from Playwright's install.
Each finding says **run** (what, where), **read** (which file) or **reasoned** (neither). Three
rigs, none of them in the repository; they are in the spike's scratch folder outside it:

- **The built host.** The local host built in another checkout, whose `packages/hosts/local` and
  `packages/common/src/host` do not differ from `main` at `1e6bc30` (`git diff`, run), served a
  scratch git repository with a 178-byte PNG, 3,000,000 random bytes and a Markdown file. Driven
  with `curl` and `Authorization: Bearer`.
- **The trial server**, about 120 lines of `node:http`: a page of its own origin, a `PUT /raw` that
  streams the body to a file while hashing it, and a `PUT /json` that reads the body whole, as the
  host's `readBody` does, parses it and decodes a base64 `content`. It reports its time and the
  process's resident memory (RSS) before and at its peak, sampled every 5 ms.
- **The trial page**, run in each browser launched bare (headless, its own profile, no Playwright):
  for each size it makes random bytes, takes their SHA-256 with `crypto.subtle`, and sends them as
  a `Uint8Array` body, a `Blob` body, a `ReadableStream` body with `duplex: 'half'`, and base64 in
  JSON; then it reports back to the server. A first attempt drove the page with Playwright: its
  protocol carries each request's body to the driver, which inflated every upload's time and
  crashed the driver at 200 MiB (`ERR_STRING_TOO_LONG`). Only the bare runs' numbers are given.

Every number is one run. Where two browsers differ by less than a factor of two, take it as noise.

### 1. The shape of a write

**What the port does today** (read, `packages/hosts/local/src/server/port.ts`; run, built host).
`put` checks every change, then writes each one to a temporary file beside its target
(`.<name>.surfaces-tmp-<hex>`, which the listing and the watcher pass over) and renames it into
place, keeping what it replaces under a second temporary name until the call has landed. It
already writes a `Buffer`: the only places that make a change text are `shapeProblem`, which
refuses a `write` or `create` whose `content` is not a string, and
`Buffer.from(change.content, 'utf8')`. So below the shape check the port writes bytes as it is. A
bytes change in the port is a small change. The HTTP route is the larger question.

**Four ways to carry the bytes over HTTP, tried:**

| Way                                                | Seen                                                                                                                                                                                                                                                      |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A `ReadableStream` body, `duplex: 'half'`          | **Chromium refuses it** over HTTP/1.1: `TypeError: Failed to fetch`, and in the console `net::ERR_ALPN_NEGOTIATION_FAILED`. **Firefox sends the text `[object ReadableStream]`**, 23 bytes typed `text/plain;charset=UTF-8`, and answers as if it worked. |
| A `Uint8Array` or a `Blob` body                    | Works in both, to 400 MiB (the largest tried). Both send `Content-Length`. The server's memory does not grow with the size (finding 4).                                                                                                                   |
| Base64 in the JSON `put` takes now                 | Works below a ceiling that depends on the browser: Firefox cannot make the JSON of 200 MiB, Chromium cannot make the base64 of 400 MiB. The server holds several copies at once (finding 4).                                                              |
| `multipart/form-data` (a `FormData` with a `Blob`) | Not sent from a browser. In Node, undici's `Request.formData()`, which the host's `Request` handler would reach for, holds the whole body: one 200 MiB part took 867 ms and RSS grew by 410 MB while the parse was held.                                  |

So a page can send a large body only as a `Blob` (or `Uint8Array`) with a length, not as a stream
it writes as it goes. HTTP/2 would let Chromium stream, but a browser speaks HTTP/2 only over TLS,
and the local host serves `http://127.0.0.1` (reasoned, not tried). A `Blob` is enough for the
first users: what an editor saves is a whole file it has made, from `canvas.toBlob`, pdf.js's
`saveDocument()` or an encoder.

**A trap seen on the way** (run, built host). A base64 string sent as `content` today is written as
text: `pic-copy.png` became the 240 characters of its base64 (`file`: "ASCII text"), and `put`
answered `ok`. A client that means bytes and sends a string gets a silent wrong file. A
`Uint8Array` put through `JSON.stringify` becomes `{"0":1,"1":2,…}` and is refused ("has no
content"). A raw body to `PUT /api/files` is refused ("The body is not JSON."). A text `write`
over a PNG, with no `base` or with the SHA-256 of the PNG's bytes, replaces it with the text (run);
that is today's rule and not new.

**A version to write against.** Two exist, and a bytes file has only one of them cheaply (read,
`port.ts`, `conditional.ts`, `client/host-client.ts`, `client/pane.ts`; run, built host):

- the port's **version**, a SHA-256 of the bytes, which `get` answers and `put` checks a `base`
  against by hashing the whole file (`versionOfFile`). `get` refuses a file that is not text, so
  an editor of bytes never receives one;
- the raw route's **validator**, `"<size>-<mtime in ns>"` as hex (`"b2-18ed88bc49def27c"` for the
  PNG), which `probe` answers from one `stat` and the pane already keeps for every format that
  `needs: 'url'`.

The hash costs time a film would feel: SHA-256 of 1 GiB took 2.0 s in Node, with chunks of 64 KiB
or 1 MiB alike, and 2.07 s with `sha256sum`; a first, colder run took 5.8 s. A `put` with a `base`
hashes the file under the port's write lock, so every other write waits that long. The validator
costs a `stat`. Its weakness (reasoned): a different file of the same size given the same time to
the nanosecond, which a copy that keeps times (`cp -p`, `rsync -t`) can make. The SHA-256 could be
had cheaply too, by hashing the bytes as they arrive (the trial server does) and keeping the hash
by validator for the run; that is more to build.

### 2. The shape of a read

**The URL a preview is given serves an editor as well** (read, `common/src/format.ts`, the root
README's "What a host's URL owes such a format", the local host's raw route; reasoned). It gives
the bytes, a `Range` answered `206`, and a validator honoured in `If-Range` and `If-None-Match`.
A player seeks with it, pdf.js reads a PDF in parts with it (the
[pdf.js spike](../../phase4/spikes/pdfjs-in-a-format-package.md)), and an element's own
`fetch(url, { headers: { range } })` reads any part, carrying the cookie as the page's requests do.
Context Manager's `/file/bytes` does the same three for a repository file (read, finding 7). So
"an editor of bytes reads in ranges too" is already true of the URL; it needs no method of its
own. What the three first users read:

- **The signature** reads the PDF as the preview does, then saves it whole: pdf.js's save waits for
  every byte (the signing spike, finding 4).
- **The image editor** reads the file whole: `createImageBitmap(await (await fetch(url)).blob())`.
- **Sound and film** play by ranges through `<audio>` and `<video>`. An edit that cuts or joins
  would read ranges itself to find frames; that is the editor's own work, not tried here.

Two other shapes were considered and set aside (reasoned). **The bytes whole**, a `setBytes(blob)`
the host calls: simple for an image, but the host reads the file whole into the page before the
element asks, so a film cannot open, and the element cannot hand a player a URL. **A reader**, a
`read(start, end)` the host gives: host-neutral, but `<video>` and pdf.js want a URL, so the
element would have to rebuild one (a service worker, or Media Source Extensions) from it.

**The version the editor writes against is the host's to keep, not the element's,** as it is for
text: the pane keeps `version` and the element sees only content. For a URL format the pane already
keeps the validator from `probe`, and names it in the address it hands the element
(`?rev=<validator>`).

### 3. The editor's contract

Read: `common/src/contracts.ts`, `format.ts`, `client/pane.ts`. `EditorElement` extends
`PreviewElement` (`setContent(string)`), adds `getContent(): string` and `focus()`, and sends
`content-change` with `{ content: string }` on every edit. The pane decides dirty itself by
comparing that content with the text it saved, and Save sends `getContent()` as one `write` whose
`base` is the version. A descriptor's `editor` is a tag the pane mounts in its Edit view, offered
only when the format has one; no format that `needs: 'url'` names one today.

What an editor of bytes cannot do with that contract, and what each needs (reasoned):

- **Its content is not a string,** and making it is asynchronous (`canvas.toBlob`, pdf.js's
  `saveDocument()`). It needs `getBytes(): Promise<Blob>`. A `Blob` rather than a `Uint8Array`,
  since a browser may keep a large one out of the page's heap and `fetch` sends it as it is.
- **The host cannot tell dirty by comparing,** since comparing two films is a read of both. The
  element must say it: an event `{ dirty: boolean }` on each edit, and on an undo that brings it
  back to what it was given.
- **After a save the element must learn that it is clean,** and not if it was edited while the
  save was on its way (the text pane handles this by comparing `getContent()` with what it sent).
  One way: `getBytes()` answers `{ bytes, edit }`, a count of the edits it includes, and the host
  calls `markSaved(edit)` when the write lands.
- **It is given a URL, not text:** `setSource(url, name)`, as `UrlPreviewElement` is.

So **a descriptor that `needs: 'url'` may name an editor**, if the rule is that a URL format's
editor answers to the bytes contract and is mounted with `apply(element, { path, url })`, as its
preview is. The pane would need three changes (read): Save asks `getBytes()` of a URL format's
editor; the listener for dirty hears the new event; and a change on disk under unsaved edits
raises the banner. Today `check()` makes a new element at the new address for any URL format, which
for an editor would drop its edits without asking.

**The signature does not need this contract.** It was decided as a mode of `<pdf-preview>` that a
host turns on, whose result is "an event the host answers" (the signing spike, "Decided"). That is
one event, say `save-copy` with `{ bytes: Blob, name: string }`, and a way for the host to say
where the copy went or why it did not. The mode becomes a `<pdf-editor>` under the bytes contract
later.

One case sits across both contracts: an SVG is an image (a URL format) and text. The
[basic image editor](../../../stage7/phase1/seeds/image-editor-basic.md) asks for a source view for
it. Not settled here.

### 4. Size

**The wire, measured** (run, the trial server and the bare browsers). Client time is from the
`fetch` to its answer; server time is the route's own; RSS is the server's.

| Chromium 158 | SHA-256 in page | `Uint8Array` body     | `Blob` body          | Base64, then `JSON.stringify` | JSON body: client, server, RSS  |
| ------------ | --------------- | --------------------- | -------------------- | ----------------------------- | ------------------------------- |
| 5 MiB        | 24 ms           | 54 ms (34), RSS +4 MB | 29 ms (18), +0       | 3 ms, 7 ms                    | 102 ms, 34 ms, 71 → 98 MB       |
| 50 MiB       | 162 ms          | 359 ms (233), +2      | 207 ms (160), +12    | 26 ms, 79 ms                  | 673 ms, 224 ms, 98 → 391 MB     |
| 200 MiB      | 535 ms          | 1,306 ms (886), +0    | 906 ms (755), +5     | 147 ms, 459 ms                | 2,759 ms, 801 ms, 89 → 1,343 MB |
| 400 MiB      | 1,020 ms        | not run               | 1,510 ms (1,255), +0 | `Invalid string length`       | not sent                        |

| Firefox 159 | SHA-256 in page | `Uint8Array` body | `Blob` body      | Base64, then `JSON.stringify`           | JSON body: client, server |
| ----------- | --------------- | ----------------- | ---------------- | --------------------------------------- | ------------------------- |
| 5 MiB       | 39 ms           | 226 ms (93)       | 256 ms (66)      | 20 ms, 23 ms                            | 592 ms, 42 ms             |
| 50 MiB      | 408 ms          | 748 ms (399)      | 975 ms (623)     | 81 ms, 160 ms                           | 1,343 ms, 288 ms          |
| 200 MiB     | 1,558 ms        | 3,846 ms (2,411)  | 3,363 ms (2,450) | 353 ms, then `allocation size overflow` | not sent                  |
| 400 MiB     | 1,888 ms        | not run           | 4,637 ms (3,987) | 739 ms, then `allocation size overflow` | not sent                  |

The server was not restarted between the two browsers, so Firefox's RSS figures start from what
Chromium's run left (344 MB) and are left out; the raw route's stayed within 1 MB of it at every
size. Both browsers have `Uint8Array.prototype.toBase64` (4 to 17 times faster than `btoa` over
chunks, which took 2.3 s and 2.5 s for 200 MiB). The JSON route's server time at 200 MiB was
226 ms reading, 417 ms parsing, 87 ms decoding and 72 ms writing. Node cannot hold a string over
`0x1fffffe8` characters (seen as the Playwright crash), so base64 of more than about 384 MiB cannot
reach the host as one string whatever the browser does (reasoned from that limit).

**The local host's bound today** (run). `PUT /api/files` refuses a body over 64 MiB with
`HOST_BODY_TOO_LARGE` (413), whether it says its length (refused in 1.5 ms, before reading) or is
sent in chunks (refused while reading). In base64 that is 48 MiB of bytes. `get` refuses text over
2 MiB. The journal keeps 256 MiB of text.

**What a large file needs** (reasoned from the above). A `Blob` body streamed to disk keeps the
server's memory flat at any size tried, so the bound on the wire is the disk and a number the host
chooses, checked against `Content-Length` before reading, and counted while reading. In the page
the bound is the editor's: the whole new file exists as a `Blob` before it is sent. How large a
`Blob` a page can make before the browser spills it to disk or fails was not tried. Parts and
resumable uploads are not needed by any first user and were not tried.

### 5. Undo

**An editor's save is not a step today, for text either** (read, `server/host.ts` `writeFiles`, the
local host's README "Undo and redo"). A `PUT /api/files` with a `write` goes to the port with no
journal. Undo of an edit is the editor's own while the file is open (a text editor's history
survives a save), and git's after a commit. The journal takes back the explorer's creates, renames
and deletes and the apps' ops.

**Where bytes meet the journal** (read; run where said):

- **A delete of a file that is not text** is refused with `HOST_CANNOT_UNDO`, reason `not-text`
  (run: `photo.bin`), and the page asks before sending it again unjournaled. The journal keeps a
  deleted file's text in memory to make it again, and it has no text.
- **A create** is a step whose inverse is a delete; its redo writes the created content again, so
  the step keeps it (counted against the 256 MiB). A signed copy saved as a `create` would be such
  a step, and would keep its bytes for redo (reasoned: the journal has no bytes to keep yet).
- **A rename** keeps the bytes already, as a `move` without content.

**Keeping bytes by reference instead of in memory** (run, 1 GiB file, btrfs). The port's write
already sets the replaced or deleted file aside under a temporary name, so its inode is whole until
the call ends. A journal could keep that inode by a hard link in a folder of its own instead of
reading it:

| Keeping 1 GiB                            | Time                                                                |
| ---------------------------------------- | ------------------------------------------------------------------- |
| a hard link, same file system            | 0 ms                                                                |
| `copyFile` with `COPYFILE_FICLONE_FORCE` | 471 ms                                                              |
| `copyFile`, plain                        | 0 ms on btrfs (shared extents, likely; not checked; ext4 not tried) |
| `git hash-object -w` into a repository   | 26.8 s, and 1.1 GB of objects                                       |
| SHA-256 of it, for comparison            | 2.0 s                                                               |

A link costs nothing where the journal's folder is on the served folder's file system; elsewhere
(another disk) it fails with `EXDEV` and the choice is a copy, or asking as today. Git's object
store is slow for media and writes into the person's repository; set aside. What a kept file costs
is disk until its step is dropped, so such a journal is bounded by bytes on disk as well as by
steps, and empties its folder when the host stops (reasoned).

**So what undo is for a saved picture or clip** is a choice, not a finding. Three answers: none,
as for a saved text, and said so (the editor's own history while open; git after); the save made
a step kept by a link, so Undo in the explorer brings back the file as it was before the save; or
a step only for a save over a file git does not track, where nothing else could bring it back.

### 6. The local host

All run against the built host unless marked.

- **The `put` route** takes JSON alone (finding 1), checks the run's token, the `Host`, an `Origin`
  on every non-`GET` and `Sec-Fetch-Site` before any route (read, `createRequestCheck`), and then
  an app's lock and the journal's routing before the port (read, `host.ts`). A new route for bytes
  under `/api/` is under the same four checks with no work; it would have to call the lock's check
  and the journal's routing itself, or hand them a `PortChange` as `PUT /api/files` does.
- **Body limit:** 64 MiB, `HOST_BODY_TOO_LARGE` (finding 4). The body is read whole into memory and
  turned into a string (read, `respond.ts` `readBody`).
- **The token:** a script sends `Authorization: Bearer`; the page's `fetch` carries the cookie, as
  the raw route's readers do. Nothing about bytes changes that (read).
- **The write itself** holds the whole content as a `Buffer` (`writeFile`), and a `base` is
  checked by hashing the file on disk, both under the write lock (read).
- **git, for a changed PNG:** `git status --porcelain` shows ` M pic.png`; `git diff` says
  `Binary files a/pic.png and b/pic.png differ`; `--numstat` gives `-` for both counts; `--stat`
  gives `Bin 178 -> 178 bytes`. The host's `/api/status` says `changed` and `/api/changes` lists
  it, so the tree's mark and the commit dialog see a changed image as any file. `/api/base` refuses
  it, `HOST_NOT_TEXT` ("in the last commit is not text").
- **The Changes view** is offered only for a changed or moved file in a format that `needs: 'text'`
  (read, `pane.ts` `canDiff`). A changed image offers none. A before-and-after view of an image
  would need the last commit's bytes at an address (git's blob streamed by a route like the raw
  one); not asked by any first user.

### 7. Context Manager

Read only, from `origin/main` at `cc139f30`, in the files named.

- **Its spike** ([#1322](https://github.com/stillpointlab/context-manager/pull/1322),
  `docs/tasks/unassigned/spikes/binary-digital-goods.md`) is a card on its `main`, not run. Its
  first reading: the read side of an image good exists (whole files from a `Buffer`), nothing
  makes one, and its question 8 asks "what Context Manager must have before an editor can save",
  which is this finding.
- **No `StoragePort` there.** Its apps read files through `AppFilesService`
  (`src/services/apps/appFiles.service.ts`): each file draft-first, as
  `{ content: string | null, version }`. A draft is a string kept in Redis
  (`draft.service.ts` `writeDraft`, `cache.setEx`), refused over `DRAFT_MAX_SIZE_BYTES`, 10 MiB by
  default (`src/config/runtimeConfig.ts`).
- **`/file/bytes`** (`src/routers/api/v1/project.routes.ts`, `repoConnection.service.ts`
  `getFileBytes`) serves a repository file at the connection's commit from GitHub, in one range,
  with the blob's SHA as its validator, up to 50 MiB (`MEDIA_PREVIEW_MAX_BYTES`). It reads the
  commit, not a draft: an edited image saved as a draft would not be what it serves.
- **Writing back:** a check-in makes each blob with `createBlob(owner, repo, content: string)`,
  which sends `Buffer.from(content, 'utf8')` as base64 (`src/services/github/githubClient.ts`).
  Bytes would go the same way given a `Buffer`. GitHub's own limits on a blob were not looked up.

**What surfaces would ask of it** (reasoned), for an editor of bytes hosted there:

1. A URL for a file's bytes, **draft-first** (a saved edit is what reopens), with the three things
   a URL owes, and a validator that changes with the bytes. Its blob SHA and a draft's `fileHash`
   are both hashes of content, so its validator need not be the local host's kind.
2. A write of one file's bytes against that validator, refused as stale in a way the pane can map
   to `HOST_FILE_CHANGED`, and a create at a path beside (for a signed copy) refused when the path
   is taken. Where the bytes live (Redis holds strings today; S3 is already in use) is its own.
3. A bound it states, so the pane can say "too large" before an editor makes the bytes.
4. Nothing for undo: its drafts and versions, and discarding a draft, are its history.

### 8. The first users

| User                       | Path                       | Size                      | Needs                                                                                                 |
| -------------------------- | -------------------------- | ------------------------- | ----------------------------------------------------------------------------------------------------- |
| A drawn signature on a PDF | a new path beside          | the PDF plus about 1–5 kB | a bytes `create`; the element's `save-copy` event; a free name chosen by the host; no editor contract |
| The basic image editor     | the file itself            | a few MB                  | a bytes `write` with a base; the editor contract; the pane's Save, dirty and banner for a URL format  |
| Sound and film             | the file itself, or beside | hundreds of MB to GBs     | the same write, streamed to disk, with a bound and a check of free space; the editing itself          |

**The signature's four asks, answered** (the signing spike, finding 5): a body of bytes, yes; a new
path beside, yes, as a `create`, which already refuses a path that is taken (`HOST_PATH_EXISTS`);
a way for the element to hand the bytes over, the event in finding 3. **A version to write
against**: a `create` has no file to check, and the copy is of the bytes the person saw and
signed, so a change to the original since is no reason to refuse it (reasoned). Checking the
original's validator is possible and was asked; lean, not required.

**Film sets the shape of the wire, not of the contract** (reasoned). Every first user hands over a
whole file it has made. What film adds is size: no base64, no body read into memory, no hash of
the old file under the lock. A shape built for film serves the image and the signature unchanged.

## Recommendation

**Write: one file's bytes as the raw body of a `PUT` to the raw route's own address, fed into the
same `put`.** Proposed:

- `PUT /api/raw/<path>`, body the file's bytes (the page sends a `Blob`), with
  `If-Match: <validator>` to replace the file read, or `If-None-Match: *` to create it where
  nothing is. The answer is `put`'s, with the new file's validator,
  `{ ok: true, versions: { [path]: validator } }`, or a refusal with today's codes
  (`HOST_FILE_CHANGED`, `HOST_PATH_EXISTS`, `HOST_FILE_NOT_FOUND`, `HOST_BODY_TOO_LARGE`). The
  token and the request checks apply as to every route.
- The route refuses a declared length over the bound before reading, and a length over the free
  space of the target's file system. It streams the body into a temporary file beside the target
  (the port's own naming, so the listing and the watcher pass over it), outside the write lock,
  counting as it goes.
- Then it builds a `PortChange` and goes where `PUT /api/files` goes: the app's lock, the journal's
  routing, the port. In the port, under the lock, the `base` is compared with the file's validator
  by one `stat`, and the temporary file is renamed into place.
- In `common`, `PortChange`'s `write` and `create` may carry `bytes: Blob` in place of `content`
  (exactly one of the two), with `base` read as the validator for a bytes change. The memory port
  takes it too, with a digest as its validator, so the storage port suite can test it. `get` stays
  text; a bytes read is the URL.
- The client gains `putBytes(path, bytes: Blob, { base } | { create: true })`.

**Set aside:**

- **Base64 in the JSON of `PUT /api/files`.** It works for the signature and a photo with almost
  no new code, but it has a ceiling in each browser and in Node (finding 4), holds about six times
  the file in the server at 50 MiB, and would be a second way to send bytes once film arrives. A
  stopgap at most.
- **One `multipart/form-data` request with several changes.** It keeps all-or-none across a bytes
  change and others, but undici's parser holds the whole body twice (finding 1), so it needs a
  streaming parser of the host's own or a dependency.
- **Uploading first, then a `put` naming the upload.** Also keeps all-or-none and streams, at the
  cost of uploads that are never used and must be cleaned away, and an id to track. It is the
  shape to add if a save of bytes ever needs other files beside it in one step (a film with its
  subtitles); nothing asks that yet.
- **A streamed request body.** Chromium refuses it and Firefox sends the wrong bytes (finding 1).

The lean is the raw `PUT`, as one file per request: it is HTTP's own shape at the address the file
is already read from, and it serves every first user. What would change it: a save that must write
bytes and other files all or none, which points to uploading first.

**Read: the URL, as for a preview.** No method to read a part: the URL owes ranges already, and an
element reads them with `fetch`. The editor never sees a version; the pane keeps the validator.

**Version: the validator.** A bytes change's `base` is the validator the pane got from `probe`, and
the answer's version is the new validator. The SHA-256 stays the version of text. The cost is the
rare same-size, same-time file (finding 1); the gain is no hash of a film under the lock. If that
risk is not acceptable, hash as the bytes arrive and keep the hash by validator for the run.

**The editor's contract,** for `common` (names to be chosen):

```ts
/** An editor of a file's bytes: a URL format's editor. */
export interface BytesEditorElement extends UrlPreviewElement {
  /** The file as it would be saved now, and how many edits that includes. */
  getBytes(): Promise<{ bytes: Blob; edit: number }>;
  /** The host saved what `getBytes` answered with `edit`; clean unless edited since. */
  markSaved(edit: number): void;
  focus(): void;
}
// `dirty-change`: CustomEvent<{ dirty: boolean }>, on a user's edit or undo that changes it,
// never for `setSource`. `readonly="true"` disables editing, as for text.
```

With it, a descriptor that `needs: 'url'` may name an `editor`, mounted with
`apply(element, { path, url })`, and the conformance suite gains a `describeBytesEditorContract`.
For the signature's mode, an event alone: `save-copy` with `{ bytes: Blob, name: string }`, and a
method by which the host says where the copy went or why not.

**Bounds:** a constant for a bytes body, checked against `Content-Length` and the free space before
reading; a number for Jamie (2 GiB would cover the films a basic editor is likely to make, and was
not tried past 400 MiB). Text keeps its 2 MiB `get` and 64 MiB JSON `put`.

**Undo:** an editor's save of bytes is not a step, as a text save is not, and the README says so;
the editor keeps its own history while the file is open. Separately, the journal keeps the bytes of
what a step deletes by a hard link in a folder of its own, bounded by bytes on disk, where the
served folder's file system allows; where it does not, it asks as today. That makes the explorer's
delete of an image undoable, and a signed copy's create keeps its bytes for redo without memory.

**Order:**

1. **The signature.** The bytes write (route, port, client, suite), `save-copy` from the PDF mode,
   and the host's choice of a free name beside. No editor contract. Smallest, and it proves the
   write on a real file.
2. **The basic image editor.** The editor contract, the descriptor rule, and the pane's Save,
   dirty and banner for a URL format. A few MB, so no new bound is tested yet.
3. **Sound and film.** The same write, with the bound and the free-space check exercised at size.
   What the editor does in the page (decoding, cutting, encoding) is its own spike.

A rough size, the agent's guess and not measured: the write in the host, the port, the memory port
and the suite, 500 to 800 lines with tests; the client and pane for an editor of bytes, 300 to 500;
the contract and its suite, 200 to 300. Each first user's own element is on top.

### For Jamie

1. **The write's shape.** A raw `PUT` to `/api/raw/<path>`, one file per request; or uploading
   first, then a `put` that names the upload. Lean: the raw `PUT`.
2. **The version.** The validator (size and time) for a bytes change; or a SHA-256 made as the
   bytes arrive. Lean: the validator.
3. **The read.** The URL, ranges included, and no method of the element's. Lean: yes.
4. **The editor's contract.** `getBytes`, `markSaved`, `dirty-change`, `setSource`; and that a URL
   format's descriptor may name an editor that answers to it. Lean: yes, named in the spec.
5. **The signature's handover.** An event from the PDF mode, `save-copy`, before any editor
   contract. Lean: yes.
6. **The bound.** A number for a bytes body. Lean: 2 GiB, with a free-space check.
7. **Undo of a saved picture.** None, as for text; or a step kept by a link; or a step only for a
   file git does not track. Lean: none, said so.
8. **The journal keeping bytes by link** for its deletes and creates. Lean: yes, at the first
   user's spec or after; it is not needed by the signature.
9. **Base64 as a stopgap** for the signature alone, before the raw `PUT`. Lean: no.
10. **Context Manager:** the four asks of finding 7 go to its binary goods spike as surfaces'
    input. Lean: yes, as a comment there, not a design.

## Decided

Jamie, 2026-12-02, on the ten questions above. Nothing here is built by this card; it is what the
first editor's spec starts from.

1. **The write's shape: the raw `PUT`.** "raw PUT is fine for now, maybe we have a stream input
   later".
2. **The version: the validator, for now.** "can we do size and time for now, is there any value in
   the hash we lose? like, even md5 checksum or something? Can we offload to bg process for
   eventual hashs?" What the hash would add, answered the same day: a file touched and not changed
   would not be reported as changed, which the validator does report; and the file that differs
   with the same size and time would be caught, but only by hashing at the moment of the check,
   which is the cost being avoided. A hash made in the background and kept by validator gives the
   first and not the second. So the version is an opaque string to the pane and the editor, and a
   host may change what it is made of later without a change to the contract.
3. **The read: the URL.** "sounds fine".
4. **The editor's contract: as proposed,** its names chosen in the spec. "sounds fine".
5. **The signature's handover: an event.** "event is fine, do we document? That is a kind of
   contract". It is, and it would be documented as one: in the PDF package's README, as an
   exported type, and under a test. See the order below, which may leave it unneeded.
6. **The bound: 2 GiB, enforced.** "2 Gb is fine, are we enforcing limit or just testing up to?"
   Enforced: a declared length over it is refused before a byte is read, and the bytes are counted
   as they arrive. Sent in the spike: 400 MiB at most. The first build sends one file at the bound
   by hand.
7. **Undo of a saved picture: none.** "Undo feels editor specific here, agree".
8. **The journal keeping bytes by link:** "yes".
9. **Base64 as a stopgap: no.** It was a way to save a signed PDF before the raw `PUT` existed
   (Jamie first: "I don't understand this issue"). With the signature after the editors, nothing
   asks it.
10. **Context Manager:** "fine". The four asks are a comment on
    [its spike's pull request](https://github.com/stillpointlab/context-manager/pull/1322#issuecomment-7364848733).

**The order: the image editor first.** Jamie: "not sure signature first, give me some idea of
scope. for me, image, sound and video are more important. signature seems like it comes in pdf
editor later", and, given the sizes, "yes, image editor first sounds correct". So:

1. **The basic image editor,** which needs the bytes write, the editor's contract and the pane's
   Save, dirty and banner for a URL format: all of what the editors share.
2. **Sound and film,** on the same write. What an editor does in the page (decoding, cutting,
   encoding) is a spike of its own, not run.
3. **The signature, in the PDF editor.** It hands its file over through the editor's contract, so
   the `save-copy` event of question 5 is not needed. What the contract must then allow is a save
   to a new path beside the original, never over it.

Amended 2026-12-03, by Jamie's sixth answer on the
[media editors brief](../../../stage7/phase1/briefs/basic_media_editors.md): between 1 and 2 comes
Context Manager, end to end with bytes on images, as a stage of its own.

## References

- `packages/common/src/host/index.ts` (`StoragePort`, `PortChange`, the refusal codes),
  `host/memory-port.ts`, `contracts.ts` (`EditorElement`, `UrlPreviewElement`), `format.ts`
  (`FormatFile.url`, `needs`), and `packages/common/README.md`.
- The local host: `src/server/host.ts` (the request checks, `PUT /api/files`, `writeFiles`, the raw
  route), `port.ts` (`put`, `plan`, `write`, `versionOfFile`), `respond.ts` (`readBody`),
  `limits.ts`, `conditional.ts`, `range.ts`, `text.ts`, `listing.ts` (`TEMP_NAME`),
  `journal/journal.ts`, `git/repository.ts` (`base`); `src/client/host-client.ts` (`probe`,
  `urlFor`, `put`) and `pane.ts` (`open`, `save`, `check`, `canDiff`); its README's routes, "Undo
  and redo" and the pane.
- The root README's "What a host's URL owes such a format".
- [Very basic media editors](../../../unassigned/seeds/basic-media-editors.md), "What stands in
  the way today";
  [a drawn signature on a PDF](../../../../../packages/formats/pdf/docs/tasks/unassigned/seeds/a-drawn-signature-on-a-pdf.md);
  the [signing spike](../../phase4/spikes/signing-a-pdf.md), findings 4–6 and "Decided"; the
  [pdf.js spike](../../phase4/spikes/pdfjs-in-a-format-package.md); the
  [media previews brief](../../phase1/briefs/media_previews.md), ruling 7.
- Context Manager at `origin/main` `cc139f30`: its
  [binary goods spike](https://github.com/stillpointlab/context-manager/pull/1322);
  `src/services/apps/appFiles.service.ts`, `src/services/draft.service.ts`,
  `src/config/runtimeConfig.ts` (`DRAFT_MAX_SIZE_BYTES`),
  `src/routers/api/v1/project.routes.ts` (`/file/bytes`),
  `src/services/git/repoConnection.service.ts` (`getFileBytes`),
  `src/shared/utils/codeLanguage.utils.ts` (`MEDIA_PREVIEW_MAX_BYTES`),
  `src/services/git/repoCommit.service.ts` and `src/services/github/githubClient.ts`
  (`createBlob`).
- The trial: a server of about 120 lines, a page of about 90 and a shell script that launches each
  browser bare and stops it by its PID; a script timing the ways of keeping 1 GiB; one measuring
  undici's `formData()`. All kept outside the repository.
