---
column: in-progress
pr: 310
created: 2026-11-28T03:40:00-07:00
tags: [common, host-contract, dev-tooling]
---

# A test a host runs against its own URL

A format given a URL (an image, an audio file, a video file, a PDF) is handed that address and
no more, and the contract says what the host's server owes there
([root README](../../../../../README.md), "What a host's URL owes such a format"; `FormatFile.url`
in `common`): the file's bytes with its content type, an answer to a `Range` request, and a
validator honoured in `If-Range` and `If-None-Match`.

`common`'s testing entry holds an element to its contract (`describeUrlPreviewContract`).
Nothing holds a host's server to its side. So it is kept by each host's own tests, if the host
thought to write them:

- The local host's raw route does all three, by its own tests.
- Context Manager's repository routes sent whole files and no validator until stage 6's phase 5
  ([context-manager#1325](https://github.com/stillpointlab/context-manager/pull/1325)). What
  found it was a read of the routes while the adoption's spec was drafted, and what held the new
  route to the contract was its own tests and a script of the adopting agent's.

## What it would be

A function in `@stillpointlab/common-format/testing` that a host gives a way to ask its route
for a file (an address and a `fetch`, or a function from a request to a response), and that
asks what a player and pdf.js ask:

- the whole file: `200`, its content type, `Accept-Ranges: bytes`, a validator;
- a range from the start, from the middle and to the end: `206` with a `Content-Range` that
  matches the bytes sent;
- a range past the end: `416`;
- `If-None-Match` with the validator: `304`; `If-Range` with an old one: the whole file;
- that the answer is not compressed in a way that breaks a range (Context Manager's compression
  was found to gzip a `206`).

## Why a seed

Jamie, 2026-11-28, at the drain of phase 5's log, on the offer of this test: "seed is fine".
The agent's lean was the same: today the two hosts each have tests of their own that pass, and
a shared test pays when a third route is written (Context Manager's goods that hold bytes, or a
second host).

## Built

**2026-12-20**, as one of stage 8's small backlog tasks (on the list Jamie agreed on 2026-12-19).

`describeUrlRoute(name, make)`, in `@stillpointlab/common-format/testing/host`
(`packages/common/src/testing/url-route.ts`). The suite hands `make` 4,096 bytes; the host stores
them where its route serves a file and answers `{ type, ask(headers), change?(bytes) }`. It asks:

- the whole file: `200`, its content type, `Accept-Ranges: bytes`, an `ETag`;
- six ranges (from the start, from the middle, to the end, the last bytes, one that ends past
  the end, and a media element's `bytes=0-`): `206`, the `Content-Range` that matches the bytes
  sent, and the whole file's `ETag`;
- a range past the end: `416`;
- `If-None-Match` with the validator: `304` and no body; with another: the file;
- `If-Range` with the validator: the range; with another: the whole file;
- a range asked for with `Accept-Encoding: gzip, deflate, br`: not compressed;
- with `change`, the file after a save: another validator, and the one before gets the whole new
  file under `If-None-Match` and `If-Range`.

Two things differ from the words above:

- **It is in the host entry (`./testing/host`), not `./testing`.** That entry already holds the
  storage port suite, and neither needs an element or a DOM.
- **The suite hands over the bytes**, where the seed had the host give an address alone. The
  suite then knows every byte it is owed, and the host's part is one write and one request.

The local host runs it twice (`packages/hosts/local/src/server/url-route.test.ts`): at its
handler, and over HTTP through its `node:http` adapter. Both pass with no change to the route.
`common`'s own test runs the suite over a sample route, and shows each check failing on a route
that breaks the one rule it holds (19 faults).

Known and left:

- **Context Manager does not run it yet.** Its repository routes are the other route the contract
  names, and the one whose compression once broke a range. Running the suite there is a task in
  that repository, at or after its next pin of surfaces.
- **A validator of the weak kind** (`W/"…"`) is accepted, and such a route is not asked for a
  range under `If-Range` with it, since HTTP gives `If-Range` a strong validator alone.
- **`Content-Length` is checked only when the answer sends one**, and a `416`'s `Content-Range`
  only when it sends one: neither is in the contract's words.
- **Many ranges in one request** (`bytes=0-1,5-6`) are not asked for. No format here asks.
