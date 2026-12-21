---
column: in-progress
pr: 344
created: 2026-12-20T01:39:00-07:00
tags: [formats, feature, host-contract]
---

# Spec: a format told by a file's bytes

_Stage 8, phase 8. From the seed [a format told by a file's bytes](../seeds/a-format-told-by-a-files-bytes.md).
Jamie answered the five questions on 2026-12-20. It is built in three steps, each a pull request:
step 1 is [#342](https://github.com/stillpointlab/surfaces/pull/342), step 2
[#343](https://github.com/stillpointlab/surfaces/pull/343) and step 3
[#344](https://github.com/stillpointlab/surfaces/pull/344). See "Jamie's answers" and
"As built": the rule of when the bytes are read is not the one written under step 1 below._

## High-level goal

A format is chosen by a file's ending alone. Where an ending means two things, the first format
registered takes the file: `.ts` is TypeScript's and an MPEG-TS segment's, the code format takes
it, and a segment opens as "This file is not text, so it cannot open here." A file with the wrong
ending, or none, is offered to the text fallback and refused the same way.

After this, a format may say how it knows its own files from their first bytes, and a host asks
only where the ending does not settle it.

## Related context

- `packages/common/src/format.ts`: `FormatDescriptor` (`opens`, `needs`), and
  `createFormatRegistry`, whose `find(path)` "never reads a file" and keeps the first format
  registered for an ending.
- The local host's open (`load` in `packages/hosts/local/src/client/pane.ts`): `find(path)`;
  for a format given a URL, `probe` (a ranged request for byte 0, for the validator); for a
  format given text, or no format, `GET /api/file`, which refuses a file that is not text
  (`HOST_NOT_TEXT`).
- The raw route answers ranges, and `describeUrlRoute` holds a host's route to that
  ([#310](https://github.com/stillpointlab/surfaces/pull/310)).
- The image format already reads a picture's kind and size from its first bytes
  (`packages/formats/image/src/shared/headers.ts`).

## What is built, in three steps

Each step is one pull request and stands without the next.

### Step 1: the contract, in `common`

- **Two optional members on a descriptor:**

  ```ts
  interface FormatDescriptor {
    // …
    /**
     * Whether the file is one of this format's, by its first bytes: at most
     * `HEAD_BYTES` of them, fewer for a short file, none for an empty one.
     * It never throws and reads nothing else.
     */
    knows?(head: Uint8Array): boolean;
    /**
     * Endings another format opens by name, which this one opens where `knows`
     * says so. Never opened by the ending alone.
     */
    mayOpen?: readonly string[];
  }
  export const HEAD_BYTES = 512;
  ```

  512 is enough for every mark the seed lists: an MPEG-TS packet's `0x47` is looked for at
  bytes 0, 188 and 376.

- **Two members on the registry, and `find` as it is:**

  ```ts
  interface FormatRegistry {
    find(path: string): FormatDescriptor | null; // unchanged: never reads a file
    /** Whether a host reads the file's first bytes before it opens `path`. */
    asksBytes(path: string): boolean;
    /** The format the bytes say, or `null` for none. */
    tell(path: string, head: Uint8Array): FormatDescriptor | null;
  }
  ```

  - `asksBytes(path)` is true where a format's `mayOpen` has the ending, or where no format
    opens the ending and some format has `knows`.
  - `tell(path, head)` answers the first format, in the order registered, whose `mayOpen` or
    `opens` has the ending and whose `knows` says yes; failing that, the first of any format
    whose `knows` says yes; failing that, `null`, and the host goes on with `find(path)` and
    its fallback as today.

- **The rule of when to ask is the registry's**, so two hosts cannot differ on it. A host owns
  the reading alone:
  1. `asksBytes(path)` → read the head, then `tell(path, head) ?? find(path)`;
  2. otherwise `find(path)`, as today;
  3. a format given text whose read is refused as not text → read the head, then
     `tell(path, head)`, and the refusal's words only where that is `null`.

- **`describeFormatDescriptor` grows** for a descriptor with `knows`: it answers false to an
  empty head, to 512 bytes of text and to 512 zero bytes, never throws on a head of any length
  from 0 to 512, and answers true to each sample its package gives the suite. A `mayOpen`
  without a `knows` fails the registry at creation.

### Step 2: the first collision, `.ts`

- **The video format** gets `mayOpen: ['.ts']` and a `knows` that is true for an MPEG-TS stream:
  `0x47` at byte 0 and at each of 188 and 376 the head reaches. A text file would need a `G`
  at all three places to be taken for one.
- **The local host follows the rule.** Its `probe` asks for the first 512 bytes in place of the
  first one where `asksBytes` says so (the same request, the validator read as now), and after
  a `HOST_NOT_TEXT`. So a TypeScript file costs one small ranged request more than today, and
  a file of any other ending nothing.
- **What the video preview does with a bare segment** is question 3.

### Step 3: the marks of the other media, for a file under the wrong ending or none

- `knows` for pdf (`%PDF-`), image (`readHeader` in its shared headers), audio (`OggS`, `fLaC`,
  `RIFF….WAVE`, an ID3 tag or an MPEG audio frame's sync) and video (`ftyp` at byte 4, the EBML
  mark).
- With step 1's rule a file with no ending a format opens is told by its bytes before it is
  tried as text: a video saved as `.bin` opens in the video preview.

## Out of scope

- **A file that is not what its ending says** where one format opens the ending (an `.mp4` that
  holds a PDF). Each media preview already says "This browser can't play this …". Asking the
  bytes of every file would cost every open a request.
- **Telling two text formats apart.** Text has no mark.
- **`.ogg` as a video, and `.mp4` or `.webm` holding sound alone.** The container's mark does
  not say what is inside; that needs more of the file than its head.
- **A file renamed while open with edits in it** keeps the format it has (`applyPath`).
- **Context Manager.** `find` does not change, so its pin moves with no change there; until it
  follows the rule, a `.ts` segment opens there as it does now. Noted for its own task.

## Jamie's answers (2026-12-20)

1. **`mayOpen` beside `opens`:** "mayOpen sounds fine".
2. **A file no format opens by its ending:** "yes, although I thought we were doing this
   already?" Not yet. The host's server already tells text from what is not text, by reading the
   file, and that is the refusal a segment gets today. The image format reads a picture's kind
   and size from its head once it has been chosen. Nothing chooses a format by the bytes.
3. **A bare `.ts` segment:** "I think that message is fine, I can't recall exactly if a .ts has
   enough data to play". Whether one plays alone is still not tried.
4. **Which formats first:** "recommendation fine".
5. **512 bytes:** "yes, it's best effort and we can deal with bugs if they come".

And a question of his: "For the extra read, would that result in an extra gh request for repos
in CM?" Not from this work: Context Manager calls `find` alone, which does not change. Once it
followed the rule as written under step 1, yes, for every `.ts` file and every file whose ending
no format opens: its bytes route passes a range on to GitHub. That is why the rule was built the
other way round; see "As built".

The questions as they were asked:

1. **`mayOpen` beside `opens`, or two formats allowed to share an ending in `opens`?**
   Recommended: `mayOpen`. `find` then stays exactly as it is, for Context Manager and for
   every caller that has no bytes, and a format cannot take another's ending by being
   registered first.
2. **A file no format opens by its ending: ask its bytes before trying it as text?**
   Recommended: yes (step 3). One request of 512 bytes, before today's attempt to read the file
   as text, which a file that is not text is then refused.
3. **What does the video preview do with a bare `.ts` segment?** Recommended: say what it is in
   its own words ("This is one segment of a stream. Open its playlist to play it."), and try to
   play nothing. hls.js may be able to play one segment as a stream of one; that was not tried,
   and is a task of its own if wanted.
4. **Which formats first?** Recommended: step 2's `.ts` alone with the contract, then step 3.
   The contract is proved by the one collision there is.
5. **512 bytes?** Recommended: yes. It covers every mark listed; a format that needs more of a
   file says so when it comes.

## How it is checked

- Step 1: the registry's tests (the order of `tell`, `asksBytes` for each case, `find`
  untouched, a `mayOpen` with no `knows` refused); the suite's new cases run against a sample
  descriptor that breaks each rule.
- Step 2: the video format's `knows` over the harness's MPEG-TS segment, a TypeScript file, a
  file of 1 byte and an empty one; the local host's pane tests for the three paths of the rule;
  a walk in the built host: a `.ts` source file opens in the code editor as now, a segment
  opens in the video preview with its words, and the network shows one ranged request for
  each.
- Step 3: one sample of each kind under `.bin` and under no ending.
- Safari is Jamie's, as ever.

## As built

### Step 1 (2026-12-20, [#342](https://github.com/stillpointlab/surfaces/pull/342)): the contract

- `knows`, `mayOpen`, `HEAD_BYTES`, `asksBytes` and `tell` as written, and `find` untouched.
- **The rule of when to read the bytes is turned round**, after Jamie's question about the
  extra read. The read as text already says a file is not text, so a host:
  1. takes `find(path)`, or the fallback;
  2. reads the head first only where `asksBytes(path)`;
  3. where its format is given text and the file is refused as not text, or as too large to be
     text, reads the head then and takes `tell(path, head)`. Where that is `null` the refusal
     stands.

  `asksBytes` is true only where no read as text would settle it: what would open the file is
  given a URL and another format's `mayOpen` has the ending, or nothing would open the file at
  all. With the formats there are it is false for every file. So a TypeScript file, a `Makefile`
  and every other text file cost no read but their own, where the spec's rule cost each a
  512-byte request; a segment or a video under `.bin` costs the refused read and then the head.

- **What that gives up:** a file that is not text by kind and is still valid UTF-8 with no NUL
  byte (an all-ASCII PDF under `.bin`) opens as text. **What it gains:** a text file that starts
  with a mark's letters (`%PDF-`, `RIFF`) is never asked.
- `tell` reads a `knows` that throws as no. Creating a registry throws for a `mayOpen` with no
  `knows`, and for an ending in both `opens` and `mayOpen`.
- The suite's check is also a function of its own, `knowsProblems(format, heads)`, so it can be
  run against a descriptor that breaks a rule.

### Step 2 (2026-12-20, [#343](https://github.com/stillpointlab/surfaces/pull/343)): `.ts`

- The video format has `mayOpen: ['.ts']` and a `knows` for an MPEG transport stream
  (`src/knows.ts`). **Two packets at least:** the sync byte at byte 0 and at each of 188 and 376
  the head reaches, and a head of one packet or less is not told. The spec had byte 0 alone
  enough for a short file, which a file holding a `G` would pass.
- The preview names a segment by its address's ending (`isSegment`, beside `isPlaylist`), makes
  no player and is ready at once.
- The local host follows the rule with a new `head(path)` on `HostClient`: one ranged request,
  `bytes=0-511`, whose answer carries the validator, so a file told by its bytes is not probed
  again. Its `probe` is as it was.
- **The requests, measured on the walk:** a TypeScript file, one read as text and nothing else,
  as before; a segment, the refused read and one read of 512 bytes; bytes no format knows, the
  same two and then the old refusal.
- **Known and left:** a segment under another ending (`seg.bin`) is told by its bytes and given
  to the player, which says the browser cannot play it. The tree, the Changes switch and a rename
  still go by the ending. `.mts` is not claimed. Whether a segment plays alone is still not tried.
- Walked in the built local host, Chromium and Firefox. Safari not tried.

### Step 3 (2026-12-20, [#344](https://github.com/stillpointlab/surfaces/pull/344)): the other media

- A `knows` for pdf, image, audio and video, each in a `src/knows.ts` of its own. No host code
  changed: the local host has followed the rule since step 2.
- **Containers two formats share.** `ftyp` opens a film's MP4, an `.m4a` and an AVIF. The image
  format takes the AVIF brands, audio the brands of sound, and video passes both over, so the
  answer does not hang on the order a host registers them in.
- **WebM and Matroska go to the video format**, sound alone too: the mark does not say what is
  inside, and the video preview plays such a file under its note.
- **The image's check is the signatures alone**, written apart from `readHeader`, which the spec
  named: that reader also reads sizes, and would have made the `./format` entry several times
  its size. A test holds the two to the same answer over every sample. An SVG is not told, being
  text, and a bitmap needs its header's size field as well as `BM`.
- **MPEG audio layer I is not told:** its first two bytes are a UTF-16 text file's byte order
  mark.
- **Checked** over every sample file in the four packages through the local host's real
  registry, and walked in the built host, Chromium and Firefox: eight files under a wrong ending
  or none each open in their own preview. Safari not tried.

### Left after the three steps

- **Context Manager does not follow the rule yet.** It calls `find` alone, so a segment and a
  file under a wrong ending open there as they did. Following it is a task for its repository:
  a file it cannot read as text is then asked for its first 512 bytes through its bytes route,
  which is one more request of GitHub for such a file, and none for a file that is text.
- Whether a `.ts` segment can play alone (Jamie: "I can't recall exactly if a .ts has enough data
  to play").
- A segment under another ending is given to the player, which cannot play it.
- The tree, the Changes switch and a rename go by the ending.
- A file that is not text by kind and still reads as text opens as text.
