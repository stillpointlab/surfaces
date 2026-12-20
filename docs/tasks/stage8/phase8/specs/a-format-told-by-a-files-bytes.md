---
column: todo
created: 2026-12-20T01:39:00-07:00
tags: [formats, feature, host-contract]
---

# Spec: a format told by a file's bytes

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19: a spec first, since
it changes the registry's contract. From the seed
[a format told by a file's bytes](../../../unassigned/seeds/a-format-told-by-a-files-bytes.md).
Not built. It asks Jamie five things, each with the answer it recommends._

_Stage 8, phase 8 (Jamie, 2026-12-20): to be built before the stage closes, once its questions are
answered._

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

## Questions for Jamie, each with a recommended answer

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
