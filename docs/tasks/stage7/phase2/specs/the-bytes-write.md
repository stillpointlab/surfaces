---
column: done
pr: 237
completed: 2026-12-07
created: 2026-12-05T14:30:00-07:00
tags: [common, local-host, host-contract, code]
---

# Spec: the bytes write

_From the [media editors brief](../../phase1/briefs/basic_media_editors.md), phase 2, and the
[spike on writing bytes](../../../stage6/phase6/spikes/writing-bytes-through-the-storage-port.md),
whose "Decided" this builds as ruled. One PR here. Drafted by the claude agent on 2026-12-05;
Jamie ruled on its three questions on 2026-12-06 ("Decided", at the end)._

## High-level goal

A host can write a file that is not text: one file's bytes, against the version its reader was
given, all or none, at any size up to 2 GiB without holding the file in memory. Nothing uses it
yet. Phase 3's pane and the image editor do.

## Related context

- Decided on the spike's card: one file per request as a raw `PUT` to the address it is read
  from; the version of a bytes file is the raw route's validator, opaque to whoever holds it; the
  read is the URL; 2 GiB, enforced; no base64.
- Main files: `packages/common/src/host/index.ts` (`PortChange`, `StoragePort`),
  `host/memory-port.ts`, `testing/host.ts` (`describeStoragePort`) and the package's README;
  `packages/hosts/local/src/server/host.ts` (the routes, `writeFiles`), `port.ts` (`put`),
  `respond.ts`, `limits.ts`, `conditional.ts` (`validatorOf`); `src/client/host-client.ts`
  (`probe`, `put`); the local host's README.
- What is there (the spike, findings 1 and 6): below its shape check the node port already
  writes a `Buffer` to a temporary file beside the target and renames it into place, keeping the
  replaced file's permission bits. `PUT /api/files` takes JSON, read whole, of at most 64 MiB.
  The raw route reads and does not write.
- After it: [the journal keeps bytes by link](the-journal-keeps-bytes-by-link.md), which makes a
  bytes `create` a step.

## Technical requirement

### 1. The change, in `common`

- `PortChange`'s `write` and `create` may carry `bytes: Blob` in place of `content`: exactly
  one of the two, and a change with both or neither is `HOST_BAD_REQUEST`. `FileChange`, which an
  app's core answers, stays text.
- `put` answers a bytes change's new version in `versions`, as for text. All the changes or
  none still holds when a call mixes bytes and text.
- **There are now two kinds of version:** the one `get` answers for a text, and the one a bytes
  `put` answers, which a host may also give by another way (the local host's `probe`). Both are
  opaque strings. **A `base` may be either kind, on any change, and the port checks it as the
  kind it is.** So a `delete` or a `move` of a picture can name the version its reader holds,
  and a file written as bytes whose bytes are text is read by `get` as any text file is. Absent
  still means "do not check".
- `get` is unchanged, and no method reads bytes: a bytes read is the URL.
- **The memory port** takes a bytes change. Its version for one is a digest of the bytes,
  marked so that the port can tell it from a text's. `files()` keeps its type and answers the text
  files; a new `bytes(path)` answers any file's bytes, or `null`. `changes()` lists a changed
  file that is not text without a `base`.
- **The suite** (`describeStoragePort`) is given a way to read a file's bytes by whoever runs
  it, and gains: a bytes `create` and its version; a bytes `write` at that version, and without
  one; a stale `base` refused with the bytes left as they were; a `delete` and a `move` at a
  bytes version, fresh and stale; a text `write` at a bytes version, fresh and stale; a `get`
  of bytes that are text, and of bytes that are not (`HOST_NOT_TEXT`); a call with one bytes
  change and one text change where one is stale, and nothing is written; a `create` where a
  file is (`HOST_PATH_EXISTS`); a `write` where none is (`HOST_FILE_NOT_FOUND`).

### 2. The node port

- A bytes version is the raw route's validator. A `base` of that form, on any change, is
  compared with the file's validator, read by one `stat` under the write lock, and the file is
  not hashed. A `base` of the other form is compared as today, by hashing the file.
- The version answered is the validator of the file as written: the string the raw route sends
  as its `ETag`, and the one `probe` answers.
- The bytes reach the port as a `Blob` (the suite, or a caller in Node), which it streams to a
  temporary file beside the target, or as a file the route already wrote there (requirement 3).
  That second way is the node port's own and is not in `common`'s type.
- Under the lock a bytes change is a check and a rename. A `write` keeps the replaced file's
  permission bits; a `create` makes the folders it needs. Both as for text.

### 3. The route

`PUT /api/raw/<path>`, the body the file's bytes. Any `Content-Type` is taken and none is read.

- **Which change it is:** `If-Match: <validator>` is a `write` at that `base`;
  `If-None-Match: *` is a `create`. A request with both, with neither, or with any other value of
  `If-None-Match` is refused, `HOST_BAD_REQUEST` (decided, 3).
- **The answer** is `put`'s: `{ ok: true, versions: { "<path>": "<validator>" } }`, or a refusal
  with the port's code and today's status for it.
- **The bound:** `MAX_BYTES_BODY`, 2 GiB, in `limits.ts`. A declared `Content-Length` over it is
  refused with `HOST_BODY_TOO_LARGE` (413) before a byte is read. A body with no declared length
  is counted as it arrives and refused the same way when it passes the bound.
- **Room on the disk:** a declared length over the free space of the target folder's file system
  is refused before a byte is read, and so is a write that runs out of room on the way. A new
  code, `HOST_NO_SPACE` (507), which `common`'s `HostRefusalCode` does not gain: it is the local
  host's own (decided, 2). It means the disk is full, and not that a person is over a quota.
- **What the headers and the disk can say is checked before a byte is read,** so a body of
  2 GiB is not sent to learn that it was never going to land. In order: the request checks; the
  two headers' shape; the path's refusals; the bound and the room on the disk, from the declared
  length; the app's lock (`apps.checkWrite`); and the file itself: for a `write`, that a file is
  there (`HOST_FILE_NOT_FOUND`) and that its validator is the one named (`HOST_FILE_CHANGED`);
  for a `create`, that none is (`HOST_PATH_EXISTS`).
- **The body is streamed** to a temporary file beside the target, under the port's own naming
  so the listing and the watcher pass over it, outside the write lock and counted as it goes.
  The server's memory does not grow with the body.
- **Then it goes where `PUT /api/files` goes:** the app's lock again, and the port, which checks
  the file again under its write lock. The file may have changed while the body arrived, and
  the early checks are a courtesy, not the guard. A bytes change is not a step of the journal
  here, `write` or `create` (decided, 1).
- **Nothing is left behind.** A request that is refused, or whose connection closes before the
  declared length has arrived, writes nothing and leaves no temporary file.
- **A refusal reaches the page.** A browser that is still sending when the server answers may
  report a failed request and not the answer. For each refusal made before the body is read
  (the list above), the page's `fetch` must receive the refusal's code, in Chromium and in
  Firefox, with a body larger than the socket's buffers. How (draining what is sent, or another
  way) is the build's to settle and say.
- The request checks are those of every route: the token, `Host`, `Origin` on a request that is
  not a `GET`, `Sec-Fetch-Site`. The path's refusals are the port's: outside the root, git's
  folder, a link that leads out.
- **An empty file has a validator.** Today it has none a page can read: `probe` asks for one
  byte, a file of no bytes answers `416`, that answer carries `Content-Range` and no `ETag`, and
  `probe` answers `null`. So the `GET`'s `416` gains the file's `ETag`, staying `no-store` as
  every refusal is, and `probe` reads it there. A file of no bytes can then be written against.

### 4. The client

- `putBytes(path, bytes: Blob, how: { base: string } | { create: true })` answers
  `Result<{ version: string }>`.
- It refuses a `Blob` over the bound itself, with `HOST_BODY_TOO_LARGE` and no request. The bound
  is one constant the server and the client both read.
- A refusal's code and message come through as `put`'s do.

### 5. Words

- `common`'s README: the bytes change, the two kinds of version and that a `base` may be
  either, and that a bytes read is the URL.
- The local host's README: the route with its headers and refusals, the two bounds, that a
  bytes change is not a step, and the limits table.

## Clarifications

1. **Why a `Blob` in the contract and a file in the node port.** `common` loads nothing from
   Node, and a page makes a `Blob`. The route cannot hold 2 GiB to make one, so the node port
   takes the file the route streamed.
2. **Text is as it was.** `get`'s 2 MiB, the JSON `put` and its 64 MiB, and a string in `content`
   written as text. A string of base64 sent as `content` is still written as that text.
3. **Who checks the bound.** The client, so the page can say "too large" with no request, and
   the server, which trusts no client.
4. **Tests need a small bound.** The host's options take the bound for a bytes body, so a test
   meets it with a few bytes. The built command uses the constant.

## Non-goals

- A use of it: the pane's Save, "Save a copy" and a picture brought into the folder are phase 3.
- A bytes change as a step of the journal, and a delete of a file that is not text undone:
  [the journal keeps bytes by link](the-journal-keeps-bytes-by-link.md).
- A stream as the body, parts, or an upload that resumes. A hash as the version.
- Several files in one request.
- Context Manager.

## Acceptance / completion checklist

- [x] The storage port suite's new cases pass on the memory port and on the node port.
- [x] Tests, the route: a `write` at the validator and its answer; a stale validator; a `create`;
      a `create` where a file is; neither header, both, and `If-None-Match` with a tag; a path
      outside the root and one in git's folder; a locked app's file.
- [x] Tests, the bounds, with the bound set small: a declared length over it refused with the
      body unread; a body with no length refused on the way; a declared length over the free
      space; no temporary file left by any of them, or by a connection closed part-way.
- [x] Tests, the early checks: a stale validator, a `write` where no file is, a `create` where
      one is, a locked app's file and a path outside the root are each refused with the body
      unread; and a file replaced while the body arrives is refused by the port, with nothing
      written.
- [x] Tests, the client: `putBytes` both ways, and a `Blob` over the bound refused with no
      request.
- [x] A test that the answered version is the `ETag` a `GET` of the file then sends, and what
      `probe` answers, for a file with bytes and for an empty one (whose `ETag` is on the `416`).
- [x] By hand, on the built host, with `curl`: a PNG replaced at its validator, and
      `git status` shows it changed; a file of 2 GiB sent once, the server's resident memory
      before and at its peak written in the PR; a file one byte over refused at once.
- [x] By hand, in Chromium and in Firefox, from the built page's console: a `fetch` `PUT` of a
      `Blob` lands, and each early refusal's code is read by the page with a body of 64 MiB.
- [x] `npm run check` passes. No browser test is added to CI.

## Implementation plan

1. `common`: the type, the memory port, the suite, the README.
2. The node port: the validator as a bytes change's version, a `Blob` streamed, a file taken.
3. The route, its bounds and what it leaves behind.
4. The client's `putBytes` and `probe` for an empty file.
5. The READMEs, and the checks by hand.

### Work package

- **Owns:** `packages/common/src/host/`, `packages/common/src/testing/host.ts`, and in
  `packages/hosts/local/` the server's `host.ts`, `port.ts`, `respond.ts`, `limits.ts`, the
  client's `host-client.ts`, and both READMEs.
- **Must not change:** the journal, the pane, the apps, any format package, `get`, the JSON
  `put`'s behaviour.
- **Before:** [the journal keeps bytes by link](the-journal-keeps-bytes-by-link.md), which
  builds on the bytes change.

## Decided

Jamie, 2026-12-06, on the draft's three questions:

1. **A bytes `create` is a step of the journal, and a bytes `write` is not.** "yes". Here both
   go straight to the port; the [journal's spec](the-journal-keeps-bytes-by-link.md) makes the
   `create` a step, so "Save a copy" and a picture dropped into the folder can be undone.
2. **`HOST_NO_SPACE` is the local host's own code.** "CM will likely gain limits on space sooner
   or later, although those might want a different error code so we can display a more
   appropriate message to let the user know they are over their storage quota. But I suppose
   the idea of the _entire_ host running out of space doesn't make sense with CM, so lean hosts
   own". So a quota, when Context Manager has one, is a code of its own with its own words, and
   `common` gains neither now.
3. **No write without a condition.** "let's refuse for now and see if any issues popup". A raw
   `PUT` that names neither a validator nor "create" is refused; `If-Match: *` may be added
   when something asks.

## As built

Built by an Opus 5.5 sub-agent; read and checked by the orchestrating agent.

What the spec left to the build:

- **How a refusal reaches a page that is still sending: the server reads the rest of the body
  away.** Measured first, with a body of 64 MiB:

  | The server                       | Chromium 159       | Firefox 159                |
  | -------------------------------- | ------------------ | -------------------------- |
  | does nothing more                | 409 after 6,044 ms | a network error after 12 s |
  | answers with `Connection: close` | 409 in 40 ms       | a network error            |
  | reads the rest and drops it      | 409 in 110 ms      | 409 in 119 ms              |

  So after each early refusal, and after a refusal for the size or the room on the way, the
  route reads what is left, at most the length declared (the bound, where none is declared),
  and keeps none of it. The cost: a browser sends the whole body before it sees the answer.

- **How the node port takes the route's file:** `port.receive(folder, path, stream, options)`
  streams a body to a temporary file and answers a `ReceivedBytes`, which `put` takes in place
  of a `Blob`. `put` takes only what `receive` made (kept in a set private to the module), so
  a JSON body cannot name a file. `put` owns the file: renamed into place, or removed.
- **How the node port takes a `Blob`:** the call is checked first, outside the lock, so one
  that would be refused streams nothing. Then each `Blob` is streamed to a temporary file, the
  lock is taken, the call is checked again and written. A text `base` in such a call is hashed
  twice.
- **The memory port's bytes version:** the size and a digest of the bytes, in quotes
  (`"<size>-<digest>"`). A text's version is bare hex, so the first character says the kind.
  A call that carries a `Blob` reads it first, and a call made meanwhile waits behind it.

Where it departs, or adds:

- **The headers' shape is checked before a path that does not decode.** The spec's order is the
  rest's.
- **`If-Match: *`, an empty one, and a list of validators are `HOST_BAD_REQUEST`.** A weak tag
  (`W/`) is read as an opaque string, so it never matches (409).
- **A `move` that carries `bytes`, and `bytes` that are not a `Blob`, are `HOST_BAD_REQUEST`**
  in both ports. A `delete` that carries `bytes` ignores them, as it ignores `content`.
- **`BytesChange` is exported** from `common`'s host entry, a union of a `write` and a `create`.
- **The host's options take `freeSpace` as well as the bound,** so a test, and the check in a
  browser, can play a full disk. The built command takes neither.
- **The lock is asked again after the body has arrived.** One that came meanwhile removes the
  received file and answers 409.
- **For a `create` into folders that are not there yet,** the temporary file is in the nearest
  folder that is, and is linked into place once they are made.
- **`statusFor` knows `HOST_BODY_TOO_LARGE` (413) and `HOST_NO_SPACE` (507).** The JSON route
  answered 413 by hand before, and still does.
- **The README had no table of limits,** so it gained one, "The bounds".
- **Outside what the work package owns:** the page's fake host in `client/test-support.ts`
  gained `putBytes`, which the type asks of it; the storage port suite's bytes cases also run
  over the journal's port, which today passes a bytes change through to the port with no step.
  An older test said the `416` carries no `ETag`, and now says it does.

Checked:

- `npm run check` from a clean tree: 4,455 tests.
- The suite's 21 bytes cases pass on the memory port and the node port.
- With `curl`, on the built command:
  - a PNG replaced at its validator: 200, the answered version the next `GET`'s `ETag`, and
    `git status` shows it changed; a stale validator 409; neither header 400;
  - a file of 2 GiB sent once: 200 in 2.8 s, the same SHA-256 on disk, no temporary file left.
    The server's resident memory was 87 MB before and 168 MB at its peak. It does not grow
    with the body: the peak was 131 MB for 64 MiB and 163 MB for 512 MiB;
  - one byte over 2 GiB: 413 in 5 ms, nothing written;
  - an empty file: its `416` carries the `ETag`, and a `PUT` at it lands.
- `curl` sends `Expect: 100-continue` for a large body, and Node answers `100 Continue` itself
  before the route runs. So `curl` starts sending, and stops on the refusal after about 2 MB.
- In Chromium 159 and Firefox 159, from the built page's origin under its own policy, with a
  `Blob` of 64 MiB: a `create` lands, and a PNG at its validator lands. Each of the eleven
  refusals made before the body is read reached the page with its code, in 84 to 298 ms: a
  stale validator, no file, a file there, outside the root, git's folder, a locked app's file,
  neither header, both, `If-None-Match` with a tag, over the bound, over the free space. The
  last two ran on the built server started from a script, since the command cannot set the
  bound or the room. Run through Playwright in the page, not typed into its console.

Not tried: Safari; a disk that is in fact full (the room was played); a slow connection.
