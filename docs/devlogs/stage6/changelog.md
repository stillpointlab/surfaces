# Stage 6: Media Previews Changelog

- **Dates:** 2026-11-25 – 2026-12-05
- **Stage Tag:** `stage6-complete`, on the merge of the stage's close, which follows Jamie's
  validation and his reflections

> Agent-drafted from evidence (merged PRs, git history, task cards). Appended per phase at phase
> close. Regenerable at any time; see [devlogs](../README.md). Reflections do NOT belong here — they
> go in `reflections.md`.

> The stage's theme is the
> [media previews brief](../../tasks/stage6/phase1/briefs/media_previews.md): a PDF, an audio
> file and a video file each open as a preview in the local host and in Context Manager, a video
> can also play an HLS stream, and the scaffold makes a format a host can register. Phase 1 opens
> the stage and builds the token Jamie ruled into it; the groundwork is phase 2, the formats are
> phases 3 and 4, Context Manager adopts them in phase 5, and phase 6 is the close.

---

## Phase 1: The stage opened, the streaming spike, and a token for the run (`stage6-phase1-complete`)

Range: `stage5-complete..stage6-phase1-complete` (`5c4166a..abf99f2`), 2026-11-23 – 2026-11-25.
The phase's own part of that range is 17 commits, three merges, 56 files, +2,049/−125; under
`packages/`, 18 files, +788/−95, all in the local host. The tag's merge also carries the raw
route ([#182](https://github.com/stillpointlab/surfaces/pull/182)), which was stacked on the
token and reached main with it; its nine commits are phase 2's and are counted there.

### Shipped

- Stage 5's task check-in from Context Manager
  ([#176](https://github.com/stillpointlab/surfaces/pull/176), Jamie): the validation card.
- Stage 6 opened ([#177](https://github.com/stillpointlab/surfaces/pull/177)):
  - the [media previews brief](../../tasks/stage6/phase1/briefs/media_previews.md), with
    Jamie's nine answers to its first draft;
  - the spike [a video player that streams](../../tasks/stage6/phase1/spikes/a-video-player-that-streams.md),
    with his four rulings on it;
  - five seeds moved from the pool into the phase, and five new ones in the pool: a media
    manager, very basic media editors, players of our own, streams from beyond the folder, and
    MPEG-DASH streams;
  - stage 5's two open follow-ups closed by his ruling, and [stage 6's log](followups.md)
    opened;
  - the board's pointer moved to stage 6.
- The spec for a token for the run
  ([#178](https://github.com/stillpointlab/surfaces/pull/178);
  [spec](../../tasks/stage6/phase1/specs/a-token-for-the-run.md)), with Jamie's three rulings.
- The four specs of phase 2 ([#179](https://github.com/stillpointlab/surfaces/pull/179)): the
  scaffold, the raw route, browser tests, and a worker file in a format package.
- A token for the run ([#181](https://github.com/stillpointlab/surfaces/pull/181)):
  - the `surfaces` command makes a token for each run and prints the address with it;
  - `GET /?token=…` sets a cookie named for the port (`HttpOnly`, `SameSite=Strict`) and
    redirects to the address without the token; a program sends `Authorization: Bearer`;
  - every route is behind it, the page's own files included; a request without it meets the
    words that say what to do, or `HOST_TOKEN_REQUIRED` under `/api/`;
  - `createHost({ token: null })` answers without one, for tests and for a host inside another
    program;
  - a page left open across a restart says so once, and stops its stream;
  - the README says who the host answers, and the release walk gains four steps.

### Decisions

Jamie's, 2026-11-25:

- **The stage is media previews.** More of the git and GitHub work in surfaces is wanted in the
  long term and is paused. Stage 7 is looked at again at this stage's close: a media manager, or
  very basic media editors first.
- **On the brief** (its "Decided", 1 to 9): three packages; a basic video player of our own that
  can play a stream; pdf.js; image gains nothing; every common ending the browsers play; Context
  Manager may limit a file's size for now; the spike on writing bytes is in this stage's close;
  a phase carries on at most three follow-ups.
- **On the spike** (10 to 13): hls.js, loaded only when an `.m3u8` is opened, and MPEG-DASH
  waits; streams come from the folder for now; `media-src 'self' blob:` is allowed in both
  hosts; the browser's own controls for now.
- **On the token:** a cookie, not a header; that another port on the same machine is sent the
  cookie is accepted ("local host is trusted enough"); the page's own files are behind it too.
- **On phase 2's specs:** browser tests run in a pull request only for the packages it changes,
  with the whole set by hand and at a stage's close ("I don't want to get bogged down waiting for
  CI"); one contract for each role, and each format keeps its own element and exported type; a
  web worker is a format's third part, `<format>-worker`.

Jamie has not ruled on the calls in the token spec's
[As built](../../tasks/stage6/phase1/specs/a-token-for-the-run.md#as-built), which are the
agents': the exchange is in the request check, so development mode shares it; a token in a query
is the exchange and nothing else; the comparison is over digests. He merged the build on
2026-11-25.

### Testing & review

- The spike ran each library and each file ending in Playwright's Chromium 158 and Firefox 159,
  on a scratch server that sent the local host's page policy word for word. Safari was not run.
- The token's two ways (a cookie, a header) were tried on the same server in both browsers
  before the spec asked for a ruling: a media element, hls.js, the event stream and a second tab
  all carried the cookie.
- The token build: the full check of its tip in CI, 3,695 tests.
- By hand in Chromium on the built server: the address without the token, the printed address,
  an image, a markdown file saved, a tasks board, a commit, a create and its undo, a second tab,
  and a restart on the same port. `curl` with and without `Authorization: Bearer`. Development
  mode's refusals and its reload socket.
- The orchestrating agent's read of the build found one fault, fixed before the PR: an address
  that began with two slashes was redirected to another host.
- Not tried: Firefox against the host itself; Safari anywhere; the printed address followed
  from a link on another site.

### Deferred

- Three entries in the [follow-up log](followups.md#phase-1), all built at the close
  ([#185](https://github.com/stillpointlab/surfaces/pull/185)): a stream the browser gave up on is opened again; Undo, Redo and Commit
  are disabled once the restart notice shows; `HOST_FORBIDDEN` is 403 by its code. None is
  carried.
- What that build left unchecked is one entry under phase 2: what the explorer, an app, a save
  and an open commit review do after a restart.

### At the phase's close

- The tag is on the merge that brought the token to main (`abf99f2`).
- Phase 2's first two builds were made beside the token's, on Jamie's word to begin phase 2's
  work as stacked pull requests, and were merged before this close: the raw route with the
  token, and the scaffold ([#183](https://github.com/stillpointlab/surfaces/pull/183)) after it.
- Four seeds stay in the phase's folder as cards to do: each closes with the phase that builds
  it.

---

## Phase 2: The groundwork: the scaffold, the raw route, browser tests and a worker file (`stage6-phase2-complete`)

Range: `stage6-phase1-complete..stage6-phase2-complete` (`abf99f2` to the merge of
[#192](https://github.com/stillpointlab/surfaces/pull/192)), 2026-11-25 – 2026-11-26. As the range stood at [#192](https://github.com/stillpointlab/surfaces/pull/192)'s tip: 44 commits and
six merges, 80 files, +3,587/−313. It also holds what merged after phase 1's tag and is that
phase's or the next's: the token's follow-ups ([#185](https://github.com/stillpointlab/surfaces/pull/185)), phase 1's close ([#186](https://github.com/stillpointlab/surfaces/pull/186)) and
phase 3's specs ([#187](https://github.com/stillpointlab/surfaces/pull/187)). It does not hold the raw route's nine commits, which reached main
in the merge phase 1's tag is on (16 files under `packages/`, +574/−81).

### Shipped

- The raw route serves media ([#182](https://github.com/stillpointlab/surfaces/pull/182);
  [spec](../../tasks/stage6/phase2/specs/raw-route-serves-media.md)): a file's address carries
  its path (`/api/raw/<path>`), so an address relative to the file reaches its neighbours; range
  requests, with `416` for one that asks for no byte; the types of streams and more media;
  `media-src 'self' blob:` in the page's policy.
- The scaffold makes a format a host can register ([#183](https://github.com/stillpointlab/surfaces/pull/183);
  [spec](../../tasks/stage6/phase2/specs/scaffold-registrable-formats.md)): the text template
  ships its `./format` descriptor; a second template, for a preview given a URL
  (`npm run new-format -- <name> --url`); both templates are workspaces, tested and shown in the
  harness where they lie; `UrlPreviewElement` and its suite in `common`, with image's names
  kept; the scaffold formats what it writes.
- Browser tests, kept small ([#188](https://github.com/stillpointlab/surfaces/pull/188);
  [spec](../../tasks/stage6/phase2/specs/browser-tests-in-ci.md)): a package's
  `*.browser.test.ts` run in headless Chromium through `npm run test:browser` and never through
  `npm test`; a pull request's CI runs those of the packages it changes, a push to `main` none,
  a run by hand all; the URL template's own browser test; the scaffold copies a file that is
  not text byte for byte.
- A format package can ship a worker file ([#190](https://github.com/stillpointlab/surfaces/pull/190);
  [spec](../../tasks/stage6/phase2/specs/a-worker-file-in-a-format-package.md)): the way, proved
  through four builds and written in the root README; the build fails when a shared chunk holds
  the worker's address.
- The phase's follow-ups, as ruled ([#192](https://github.com/stillpointlab/surfaces/pull/192)): a body that ends short of its length closes
  the connection, and a raw file is read no further than its headers said; after a restart an
  app's refused op shows under the notice, and Undo and Redo say why they are off; the type
  check reads `tooling/` and the root's vitest configs; one list of where browser tests live; a
  missing Chromium is told once; four READMEs name their packages as they are.

### Decisions

Jamie's:

- **A format's worker is two files,** `src/worker/worker.ts` and a starter beside it, where the
  spec had one folder: "fine as long as we stay consistent across formats" (2026-11-25).
- **The follow-up log, entry by entry** (2026-11-26, in three batches): the raw route's
  `no-store` is carried, "with the intent to address during audio spec impl"; six are fixed;
  that `test:browser` builds everything first is closed; image's root entry stays for now, with
  [a seed](../../tasks/stage6/phase6/seeds/root-entries-register-nothing.md) for all five older
  formats.
- **After a restart:** "showing the error+disable and not going overboard trying to fix".

Jamie has not ruled on these, which are the agents' calls in each spec's "As built", merged by
him:

- The raw address is decoded once, whole; an address that climbs out of `/api/raw/` is no
  route (404, where the old address answered 400); `416` has a code of its own.
- The URL template's dashed names are `sample-url`, and `setSource`'s second argument is `name`.
- Which packages a pull request's browser job runs is decided by a script the workflow calls,
  from the diff since the pull request's base.
- An error after a restart shows as a line under the notice, which #185 had said nothing
  replaces.
- Phase 3's three specs were merged ([#187](https://github.com/stillpointlab/surfaces/pull/187)) with the audio spec's three questions
  unanswered; the agent's leans in them stand until he says otherwise.

### Testing & review

- `npm run check` from a clean tree at each build's tip: 3,784 (the raw route), 3,754 and, with
  two trial formats, 3,830 (the scaffold), 3,885 (browser tests), 3,884 (the worker file), 3,908
  (the follow-ups, before the orchestrating agent's three commits, which CI checked).
- The raw route by hand in Chromium on the built server, with the spike's media: a seek to the
  last ten seconds of a 60 s WebM in about 70 ms, and in 2.1 s held to 300 kB/s; a playlist's
  segment served by its relative address; a `blob:` media source; no policy report.
- The scaffold: two trials made, installed and checked with no edit, shown in the harness, and
  the text one opened in the local host with one import and one entry.
- Browser tests in CI: the browser job ran beside `check` in 1 min 7 s with Chromium installed
  from nothing; a throwaway pull request (#189, closed) played a 1 s WebM with its sound on; the
  run by hand from `main` ran every package's; a docs-only pull request ([#191](https://github.com/stillpointlab/surfaces/pull/191)) skipped
  the job. `npm test` timed the same before and after, and started no browser.
- The worker's proof: six forms of the address through the package's build, the local host
  built and in development mode, and Context Manager's client build, each in Chromium with
  policy reports heard; then the harness. Context Manager's part was a client build on a
  throwaway local branch of the adoption's clone.
- The follow-ups: a 300 MB file cut to 10 MB while `curl` and Chromium read it, before and
  after; the page walked after a restart in the built host.
- Not tried: Firefox against the host, and Safari anywhere; pdf.js itself in a worker; a
  `<video>` on a file that shrinks.

### Deferred

- **Carried, one entry:** the raw route's `no-store`, into the
  [audio spec](../../tasks/stage6/phase3/specs/audio-preview.md)'s section 4.
- **Noticed in the drain and not ruled, two:** the raw route refuses a `HEAD` without an
  `Origin`; two tooling scripts carry no types. The agent's lean on both is to close.
- Everything else in the [log](followups.md#phase-2) is built or closed.

### At the phase's close

- The tag is on the merge of [#192](https://github.com/stillpointlab/surfaces/pull/192), the phase's last.
- A seed for [the older formats' root entries](../../tasks/stage6/phase6/seeds/root-entries-register-nothing.md),
  from Jamie's question on image's.
- Phase 1's transcript was backed up at its close; phase 2's follows this one.

## Phase 3: The audio preview, the video preview, and HLS in it (`stage6-phase3-complete`)

Range: `stage6-phase2-complete..stage6-phase3-complete`, 2026-11-26. As the range stood at the
merge of [#196](https://github.com/stillpointlab/surfaces/pull/196): 38 commits and four merges,
126 files, +4,403/−245. [#195](https://github.com/stillpointlab/surfaces/pull/195) reached main
inside [#197](https://github.com/stillpointlab/surfaces/pull/197)'s merge, which was stacked on
it.

### Shipped

- The tooling's scripts and the lint config are TypeScript
  ([#193](https://github.com/stillpointlab/surfaces/pull/193)), the last of phase 2's
  follow-ups: Node runs the four scripts under `tooling/` as they are, the type check reads
  them, and `tooling/tsconfig.json` holds them to syntax Node can run.
- The audio preview ([#194](https://github.com/stillpointlab/surfaces/pull/194);
  [spec](../../tasks/stage6/phase3/specs/audio-preview.md)): `<audio-preview>` in
  `packages/formats/audio`, the first format made with the URL template, opening nine endings
  with the browser's own controls; two functions in `common` that audio and video share.
- A playing file is left alone by the local host (the same PR): the raw route sends a validator
  (`ETag`) and lets the browser keep a file and ask whether it changed; the pane replaces an
  open URL file's element only when its validator changes; `probe` asks for one byte.
- The video preview ([#195](https://github.com/stillpointlab/surfaces/pull/195);
  [spec](../../tasks/stage6/phase3/specs/video-preview.md)): `<video-preview>` in
  `packages/formats/video`, opening five endings, filling the pane on a dark ground, with a note
  for a picture the browser cannot show; a token for that ground in `common`; the pane hands a
  player it puts aside an empty source, so its file stops arriving.
- HLS in the video preview ([#197](https://github.com/stillpointlab/surfaces/pull/197);
  [spec](../../tasks/stage6/phase3/specs/video-plays-hls.md)): the format opens `.m3u8`; hls.js
  behind an engine interface inside the package, loaded for a playlist and at no other time.
- A spike on Context Manager adopting the runner
  ([#196](https://github.com/stillpointlab/surfaces/pull/196);
  [spike](../../tasks/stage6/phase3/spikes/context-manager-on-the-runner.md)), the paper item
  from the stage's brief.

### Decisions

Jamie's, all on 2026-11-26:

- **Everything is TypeScript:** "let's consolidate on .ts for all files, even tooling".
- **The request check keeps asking a `HEAD` for an `Origin`:** "we'll leave Origin on HEAD for
  now and wait until it is something a feature requires".
- **Audio's two failures stay two sentences,** at the cost of one request of one byte: "we can
  keep the extra request to keep the errors distinct".
- **The faults the runner spike noticed in Context Manager are filed there:** "let's add them
  there" ([context-manager#1315](https://github.com/stillpointlab/context-manager/pull/1315)).
- **Byte detection where two formats share an ending is seeded,** from his question on a `.ts`
  segment: [a format told by a file's bytes](../../tasks/stage8/phase8/seeds/a-format-told-by-a-files-bytes.md).
- **Playlists from other servers "one day",** perhaps with Context Manager in the desktop app:
  his note is in the seed that was there.

Jamie has not ruled on these, which are the agents' calls in each spec's "As built", merged by
him:

- ESLint loads its TypeScript config through `jiti`, a new dev dependency; the one JavaScript
  file left is the local host's `bin/surfaces.js`.
- The raw route's validator is the file's size and time, sent with `Cache-Control: no-cache`;
  the validator is the `?rev=` of a file's address.
- `MediaError.code` does not tell a file that did not arrive from one that cannot be decoded,
  so `mediaFailureOf` asks the address.
- `--spl-media-backdrop` is a new token in `common`.
- The package's MPEG-TS test stream names its segments `.m2t`; hls.js is left as an import in
  the package's build; a file the server refuses fails a stream at once.
- The audio spec's three leans (the two functions in `common`; a track stops when another file
  opens; section 4 in that spec) stand, never ruled.

### Testing & review

- `npm run check` at each build's tip: in CI for the tooling and audio (another repository's CI
  held the build's machine), 3,999 for video and 4,025 for HLS on the build's machine. The HLS
  build ran its check while that other CI was running, against its instructions.
- Each build was read by the orchestrating agent, which changed: for audio, the failure's
  question to one byte; for video, the ground's colour to a token and the pane's letting go of
  a player.
- By script, in the built local host, Chromium 158, with a proxy before the host: every ending
  of each format plays from the tree; seeks (a 60 s video to its last ten seconds in under
  0.3 s; 0.64 s at 300 kB/s); a seek back in a 115 MB audio file asks for nothing again, where
  the old headers sent 6 to 8 MB in three runs of four; a track and a stream play on through
  the event stream cut and come back; another file opened stops what played; four streams
  (fMP4, MPEG-TS as `.m2t` and as `.ts`, byte ranges) with no policy report.
- In the harness, Chromium 158 and Firefox 159, by Playwright: every fixture of the three
  builds.
- Browser tests in CI: audio 5, video 8; the job took 37 to 70 s. A PR on another PR starts no
  CI, so two of the three stacked builds were run by hand on their branches.
- The runner spike was done by reading; its five leading findings and one fault were read
  again in the code by the orchestrating agent.
- Imitated: the hidden tab (headless Chromium hides none). Never run: Safari; a browser with
  no Media Source Extensions; a person's eyes and ears.

### Deferred

Fourteen entries in the [log](followups.md#phase-3), thirteen from the three builds and one
from a question of Jamie's, each ruled by him on 2026-11-26, three at a time:

- **Carried, one:** an audio or video preview is never ready in a browser that loads nothing of
  a file before a person presses play. It waits for his walk on a Mac and an iPhone.
- **Built, six** ([#201](https://github.com/stillpointlab/surfaces/pull/201)): the harness answers 404 for a missing file; `common`'s README registers
  audio and video; the scaffold's prose and its `canplay` comment; two READMEs; hls.js's retries
  capped.
- **Looked into, one:** the harness shows an element's `ready` twice because the element says it
  twice, by the ready gate's contract. Not changed; Jamie's to rule.
- **Closed, six:** a file renamed, or written again with the same bytes, restarts what plays; a
  disk with a coarse clock; a changed segment; a `.ts` segment in the tree; the browser tests'
  port.

### At the phase's close

- Phase 4 was opened beside it: the [pdf.js spike](../../tasks/stage6/phase4/spikes/pdfjs-in-a-format-package.md)
  and the [PDF preview's spec](../../tasks/stage6/phase4/specs/pdf-preview.md)
  ([#199](https://github.com/stillpointlab/surfaces/pull/199)), with Jamie's rulings on its five
  questions and two spikes he asked for (unlocking a PDF with a password; signing a PDF).
- The tag is on the merge of [#201](https://github.com/stillpointlab/surfaces/pull/201), the phase's last.
- Phase 2's transcript was backed up after its close; phase 3's follows this one.

---

## Phase 4: The PDF preview, its text, and a password field (`stage6-phase4-complete`)

Range: `stage6-phase3-complete..stage6-phase4-complete`, 2026-11-26 – 2026-11-27. As the range
stood when [#210](https://github.com/stillpointlab/surfaces/pull/210) was opened, without this
close's own commits: 35 commits and 5 merges, 73 files, +7,024/−72.
[#202](https://github.com/stillpointlab/surfaces/pull/202) reached main inside
[#204](https://github.com/stillpointlab/surfaces/pull/204)'s merge, which was stacked on it.

### Shipped

- The PDF preview ([#202](https://github.com/stillpointlab/surfaces/pull/202);
  [spec](../../tasks/stage6/phase4/specs/pdf-preview.md)): `<pdf-preview>` in
  `packages/formats/pdf`, on pdf.js 6.5.438, the first format with a worker of its own. A column
  of pages, each drawn while it is near view and given back when it is far; three sentences for
  three failures; no WebAssembly, and nothing added to either host's policy. pdf.js's character
  maps, fonts and fallback decoders are copied into the package by a generating step, and the
  root README gains the convention for files fetched by name.
- A PDF's text ([#204](https://github.com/stillpointlab/surfaces/pull/204);
  [spec](../../tasks/stage6/phase4/specs/pdf-text-layer.md),
  [#203](https://github.com/stillpointlab/surfaces/pull/203)): pdf.js's text layer over each drawn
  page, so a person can select and copy, the browser can find, and a screen reader is given a
  page's label and its lines.
- A password field ([#209](https://github.com/stillpointlab/surfaces/pull/209)), from the
  [spike](../../tasks/stage6/phase4/spikes/unlocking-a-pdf-with-a-password.md)
  ([#205](https://github.com/stillpointlab/surfaces/pull/205)): a PDF that needs a password asks
  for it in place of the pages, as often as pdf.js asks, and keeps it nowhere.
- Three fixes from the phase's log ([#210](https://github.com/stillpointlab/surfaces/pull/210)):
  the first page is drawn after reading its size alone, with the others' sizes read after and
  the page in view kept in place; a change of the screen's pixel ratio draws the pages again; a
  page's picture no longer waits for the text of the page before it.
- A spike on signing a PDF with a drawn signature, run
  ([#207](https://github.com/stillpointlab/surfaces/pull/207),
  [#208](https://github.com/stillpointlab/surfaces/pull/208);
  [spike](../../tasks/stage6/phase4/spikes/signing-a-pdf.md)): pdf.js's own save writes a drawn
  signature or a picture with none of its viewer, adds to the file's end, and leaves an earlier
  digital signature valid. A card for
  [a signature a reader can verify](../../tasks/stage8/phase7/spikes/a-pdf-signature-that-can-be-verified.md)
  stands beside it, not run.

### Decisions

Jamie's, on the PDF preview's spec, 2026-11-26:

- **pdf.js's worker is shipped with one line changed,** so its fallback decoders load by the
  package's own names: "one-line change is fine with build fail".
- **`'wasm-unsafe-eval'` stays out of both policies:** "sounds fine".
- **`@napi-rs/canvas` is accepted** as a dependency pdf.js brings: "should be fine".
- **The text layer is its own spec, next:** "text layer next is fine".
- **A password and signing each get a spike:** "let's add a spike", "Also add a spike for
  supporting signing pdfs".

Jamie's, 2026-11-27:

- **The password field is a follow-up, inside the element:** "followup is fine if it fits as a
  drain sized item"; "inside makes sense, less dependency". Chromium's offer to save the password
  is stopped and Firefox's is left: "ok".
- **A PDF that forbids copying is not enforced:** "leave no-copy for now - we aren't aiming to be
  a secure pdf platform, just a convenience. We can review later if it is needed".
- **Text is held for the pages near view alone,** with a seed for finding a word anywhere:
  "seed for better Ctrl-F in pdfs is fine"
  ([seed](../../../packages/formats/pdf/docs/tasks/unassigned/seeds/finding-a-word-anywhere-in-a-pdf.md)).
- **The issue written for pdf.js is not sent:** "we'll leave it for now".
- **An element's `ready` twice is closed,** once its cause was told: "we can close for now".
- **Signing is "a signature drawn on the page",** and "we can add verifiable as a spike". Its
  eight questions, all ruled: a later phase, captured
  ([seed](../../../packages/formats/pdf/docs/tasks/unassigned/seeds/a-drawn-signature-on-a-pdf.md)); a mode of the preview,
  "then migrated to editor"; drawn and picture first; a pad of our own; an annotation; warn and
  go on for a PDF already signed; nothing remembered, "(let's capture for pdf editor though)";
  the signed copy saved beside the original.
- **The first page is not to wait on every page's size:** "let's fix it, even if we measure I
  want to think about low power like mobile".

Jamie has not ruled on these, which are the agents' calls in each spec's "As built" or PR, merged
by him:

- The worker is handed to pdf.js for each document (`PDFWorker.create({ port })`), not set once
  for the page; pdf.js's files are fetched by the package's own factory, and an address that is
  `data:` is decoded without a fetch, since Context Manager inlines small files.
- A canvas is bound at 2^24 pixels and 16,384 a side.
- The text layer's selection ends at an element of its own, as in pdf.js's viewer; a page's box
  clips; a page with text is a group labelled "Page N of M".
- For the password field: a person is asked again when a file is reopened or changes; asking
  counts as ready, with a sentence in `common`'s contract; there is no Cancel button; the four
  sentences as the spike worded them.

### Testing & review

- `npm run check` at each build's tip: 4,120 for the PDF preview, 4,132 for its text, 4,140 for
  the password field, 4,151 for the fixes, each on the build's machine with the other
  repositories' CI seen idle first.
- Each build was read by the orchestrating agent. The PDF preview's and the text layer's "As
  built" are its own writing; the password field's source and README were read whole.
- By script, in the built local host, Chromium 158 and Firefox 159: a 200-page PDF to its last
  page with only the pages near view holding a canvas; no policy report in the page or the
  worker for seven PDFs, each listener shown to hear; a line selected by a drag, copied and
  pasted; a selection across two pages; a password asked, refused and taken, found in no
  address, console line or DOM.
- A stand-in for Context Manager's client, its build options and its policy: the same PDFs,
  clean. Context Manager itself was not run.
- Browser tests in CI: 14 for the PDF package, about 3 s; the job took 43 to 59 s. A PR on
  another PR starts no CI, so the text layer's was run by hand on its branch.
- The spikes: the password trial and the signing trial were run in the built host in both
  browsers by sub-agents and are not committed. Of the signing spike's claims the orchestrating
  agent checked that a saved file starts with the original's bytes and that poppler still calls
  an earlier digital signature valid.
- Never run: Safari; a real screen reader; the browser's own find bar; a touch screen; a screen
  with a pixel ratio above 1; Adobe's reader or Preview on a saved signature.

### Deferred

Eighteen entries in the [log](followups.md#phase-4): eleven from the two builds and four from
the spikes and Jamie's rulings, and three the fixes found, each ruled by him on 2026-11-27,
three at a time:

- **Carried, three,** all to Jamie's validation at the stage's end: the browser's own find bar
  on a PDF's text; a fast drag that may leave a line's last letter out ("make sure a suitable
  pdf is available and I will test in validation"); and the cost of 3,000 page boxes made at
  once ("let's leave this open until validation completes"). With phase 3's (an audio or video
  preview's `ready` on an iPhone) four are carried, one over the three the brief allows, by his
  word.
- **Built, four:** the password field ([#209](https://github.com/stillpointlab/surfaces/pull/209));
  and in [#210](https://github.com/stillpointlab/surfaces/pull/210) the first page not
  waiting on every page's size (a 3,000-page PDF's first page in 126 ms where it took 474), a
  redraw on a change of pixel ratio, and a page's picture not held up by the text before it.
- **Looked into, one:** pdf.js's measuring canvas. The entry was wrong: pdf.js takes it away
  itself when a document is destroyed. A test holds it; Jamie ruled "fix, let's clean up" on
  the entry as written, was told, and merged it as it was.
- **Closed, ten:** a page waiting for the one text being laid; Firefox's line about microtasks; the generating script's name; prettier run
  from inside a package; the CommonJS worker no host loads; copying from a PDF that forbids it;
  find near view, with its seed; the issue for pdf.js; pdf.js's reading of a symbol font and a
  vertical comma, "as known issue", now in the package's README; Chromium's selection empty for
  a moment between two pages.

### At the phase's close

- The build of a drawn signature waits for the spike on writing bytes, which is in the stage's
  close.
- Phase 5's spec was drafted and Jamie ruled its first questions the same day: Context Manager's
  goods hold no bytes yet, so the adoption is for repository files, and goods that hold bytes
  are a spike in Context Manager
  ([context-manager#1322](https://github.com/stillpointlab/context-manager/pull/1322)); a
  `WORKER_BASE_URL` for the PDF preview's worker.
- The tag is on the merge of [#210](https://github.com/stillpointlab/surfaces/pull/210),
  the phase's last code.
- Phase 3's transcript was backed up after its close; phase 4's follows this one.

---

## Phase 5: Context Manager adopts the audio, video and PDF previews (`stage6-phase5-complete`)

Range: `stage6-phase4-complete..stage6-phase5-complete`, 2026-11-27 – 2026-11-28. In surfaces
the range holds documents and one comment in `common`
([#211](https://github.com/stillpointlab/surfaces/pull/211),
[#212](https://github.com/stillpointlab/surfaces/pull/212) and this close). The phase's code is
Context Manager's: two pull requests, +3,189/−115 between them.

### Shipped

- What a host's URL owes a format that is given one
  ([#211](https://github.com/stillpointlab/surfaces/pull/211)): the contract now says in words,
  on `FormatFile.url` in `common` and in the root README, that the host's server answers with
  the file's bytes and content type, answers a `Range` request, and sends a validator. No method
  of any element changed. The local host's raw route did all three already.
- In Context Manager, a repository file's bytes in ranges
  ([context-manager#1325](https://github.com/stillpointlab/context-manager/pull/1325)): a route
  beside the image route that passes a range to GitHub's raw host at the commit the tree was
  read at, streams the answer, and uses the blob's SHA as its validator. A file over 50 MB is
  refused.
- In Context Manager, the three previews in a repository's tree
  ([context-manager#1328](https://github.com/stillpointlab/context-manager/pull/1328);
  [spec](../../tasks/stage6/phase5/specs/context-manager-adopts-the-media-previews.md)): the pin
  moves to surfaces `d8fda76`; an audio file, a video file and a PDF open as previews, with no
  Link and no editor; the policy gains `media-src 'self' blob:`; and a `WORKER_BASE_URL` setting
  says where the PDF preview's worker is served, on the app's own origin by default.

### Decisions

Jamie's, on the spec, 2026-11-27:

- **Ranges are in the surfaces contracts, as words:** "we should extend the preview and edit
  interfaces for the range request". A preview is handed a URL and the browser asks it for
  ranges, so the words went to what the host's server owes at that URL.
- **The worker's address is a setting:** "let's add a WORKER_BASE_URL to CM config".
- **Goods that hold bytes are not in this phase:** "this would be a separate initiative, please
  add a spike to CM for it"
  ([context-manager#1322](https://github.com/stillpointlab/context-manager/pull/1322)). The
  adoption is for repository files.
- **Ranges come from GitHub, and a preview opens up to 50 MB:** "If we can do ranged from github
  that is ideal, 50MB bound is fine".
- **`blob:` for media goes into the policy now:** "let's add now".
- **The root-entries seed moves to the stage's close:** "root-entries feels like it can slip
  this phase, but I think I want it for stage if possible. Find a place for it to land"
  ([seed](../../tasks/stage6/phase6/seeds/root-entries-register-nothing.md),
  [#212](https://github.com/stillpointlab/surfaces/pull/212)).
- **Two pull requests in Context Manager,** the ranges first: "yes, CM PRs sound fine".

Jamie has not ruled on these, which are the agents' calls in the spec's "As built" or the PRs,
merged by him:

- The image preview stays on the old image route; the new route serves images too.
- `Cache-Control` on the bytes carries `no-transform`, since the app's compression was seen to
  gzip a `206`.
- The video format is registered in Context Manager without `.m3u8`.
- The PDF preview is not told its worker's address. Vite places the worker in a production
  build, and a serve-only plugin points to it in development mode, so surfaces did not change.

### Testing & review

- Each of the two builds was made by an Opus 5.5 sub-agent and read by the orchestrating agent.
  Context Manager's unit tests: 6,018 after the first, 6,087 after the second; its CI passed on
  both.
- That GitHub's raw host answers ranges for a private repository (a `206`, a `416`, an `ETag`)
  was checked by the orchestrating agent before the first build, and written into the spec
  ([#212](https://github.com/stillpointlab/surfaces/pull/212)).
- Walked on 2026-11-27 with Jamie's word, at Context Manager `e826d8af`, in Chromium 158 and
  Firefox 159, by a script of 23 checks: the built E2E server after `e2e:reset`, 23 of 23 in
  both; the same with its scripts and styles moved to a second port, 24 of 25 in both, the one
  failure the imitation's own; development mode, 23 of 23 in both.
- The two walk suites at the pin: inventory 38 of 38; tasks steps 01 to 27, 29 and 30.
- Imitated: `ASSET_BASE_URL` in production, by rewriting addresses in the browser. Never run:
  a production build with it set; the route behind CloudFront; a file over 50 MB in a browser;
  a Git LFS file; Safari; a fine-grained token.

### Deferred

Nine entries in the [log](followups.md#phase-5), eight of them Context Manager's own and one
surfaces', each ruled by Jamie, two as they arose on 2026-11-27 and seven on 2026-11-28, three
at a time:

- **Carried, one,** to his validation on production after the next release: a production build
  with `ASSET_BASE_URL` set, and the bytes route behind CloudFront, neither of which can be run
  from here ("we can carry"). With the four from phases 3 and 4, five are carried.
- **To build, one,** in Context Manager with the close's pin: the image preview moves to the
  new bytes route ("build it").
- **Seeds, two:** a Git LFS file is served as its pointer
  ([context-manager#1326](https://github.com/stillpointlab/context-manager/pull/1326)); and
  [a test a host runs against its own URL](../../tasks/stage8/phase7/seeds/a-test-a-host-runs-against-its-own-url.md),
  which nothing in surfaces offers today.
- **Closed, five:** every range is a request to GitHub ("fair on the github request"); a stale
  size in the tree shows the player's words where the size sentence should be, as a known issue;
  development mode asks for each character map by itself; `@napi-rs/canvas` in Context Manager's
  image, which is the server's alone ("I don't like the rm in docker so let's close it and keep
  the 35MB extra"); and Firefox's "Error loading header viewer data", closed on his condition
  that it is no real failure, by what the walk's results show. Its own message is read at the
  close's walk.

### At the phase's close

- The four entries carried to Jamie's validation stand as they were: an audio or video
  preview's `ready` on an iPhone; the browser's find bar on a PDF's text; a fast drag that may
  leave a line's last letter out; the cost of 3,000 page boxes.
- Phase 6 is the stage's close. Its folder holds the
  [root-entries seed](../../tasks/stage6/phase6/seeds/root-entries-register-nothing.md) and the
  card for the [spike on writing bytes](../../tasks/stage6/phase6/spikes/writing-bytes-through-the-storage-port.md),
  which this close adds.
- The tag is on the merge of this close: the phase has no code in surfaces.
- Phase 4's transcript was backed up after its close; phase 5's follows this one.

---

## Phase 6: The close: the release review and its fixes, the walk, and the spike on writing bytes (`stage6-phase6-complete`)

Range: `stage6-phase5-complete..stage6-phase6-complete`, 2026-11-28 – 2026-12-05. In surfaces'
packages and tooling: 129 files, +3,937/−470, the lockfile aside. In Context Manager: the
hardening the review asked for (+1,477/−261), the app's keep-alive, and the pin. The range also
holds the first three pull requests of stage 7, which opened before this tag (see "At the
phase's close").

### Shipped

- A format's root entry registers nothing
  ([spec](../../tasks/stage6/phase6/specs/root-entries-register-nothing.md),
  [#215](https://github.com/stillpointlab/surfaces/pull/215)): the seed Jamie moved into the
  stage's close. Importing a package's root defines no element, and md gains a `./document`
  entry for its parser and serializer.
- The release review
  ([card](../../tasks/stage6/phase6/reviews/stage-6-release-review.md),
  [#217](https://github.com/stillpointlab/surfaces/pull/217),
  [#219](https://github.com/stillpointlab/surfaces/pull/219)): everything the stage added, and
  for the first time Context Manager's own two pull requests. Nothing Critical, one High, four
  Medium, 22 Low.
- A one-time code in the printed address
  ([#218](https://github.com/stillpointlab/surfaces/pull/218), the review's M2): the address the
  command prints opens the page once and carries a code, not the run's secret. Enter in the
  terminal prints another. `SURFACES_TOKEN` gives a script a secret of its own. A used address
  is refused in words.
- The review's fixes in the formats
  ([#220](https://github.com/stillpointlab/surfaces/pull/220)):
  - a PDF preview lays out at most 10,000 pages, whatever the file says of itself (H1);
  - a playlist's steering file is not asked for (M1);
  - a preview lets its file go when it leaves the page, and each PDF has a worker of its own,
    ended when the file is let go (M3, L1);
  - a stream's refused request is left to hls.js's own retries (L5);
  - a media file that never arrives fails after a time limit, with words that say how (L6);
  - the README names the full browser run as a gate of a release and of a stage's close (M4).
- Six from the walk's log, built
  ([#223](https://github.com/stillpointlab/surfaces/pull/223)):
  - a note's `https:` images load, and the page's policy and the README say what that gives up;
  - a picture beside a note, above it, or named from the served folder shows in the preview;
  - an SVG's size is read from its root tag as text, so nothing is parsed and Chromium reports
    no handler;
  - a file that arrives and cannot be played says so, where it named the server's answer as
    the cause;
  - the Commit button says why it is off after a restart;
  - the refusal without the secret says how to get a new address.
- The spike on writing bytes through the storage port
  ([card](../../tasks/stage6/phase6/spikes/writing-bytes-through-the-storage-port.md),
  [#222](https://github.com/stillpointlab/surfaces/pull/222)), run and ruled: the answer stage 7
  starts from.
- The walk's card brought up to date, and Jamie's validation card
  ([#221](https://github.com/stillpointlab/surfaces/pull/221)).
- Dependencies: Jamie's removal of an unused `glob` override
  ([#224](https://github.com/stillpointlab/surfaces/pull/224)) and jsdom 31
  ([#225](https://github.com/stillpointlab/surfaces/pull/225)).
- In Context Manager:
  - the media bytes route after the review
    ([context-manager#1351](https://github.com/stillpointlab/context-manager/pull/1351)):
    `WORKER_BASE_URL` judged as a browser resolves it; no tree read per range; a length that
    differs from the tree's served up to 25% over; a 60 s idle limit on GitHub's body; and
    repository images moved to the bytes route, with the old image route removed;
  - the app's keep-alive set above the load balancer's idle timeout
    ([context-manager#1368](https://github.com/stillpointlab/context-manager/pull/1368));
  - the pin moved to surfaces `30a22bc`
    ([context-manager#1377](https://github.com/stillpointlab/context-manager/pull/1377), merged
    2026-12-03).

### Decisions

Jamie's, each in his words on the card or in the log it is recorded on:

- **On the review's High and Mediums, 2026-11-28:** "1. agree on fixes 2. let's support click with
  one time code 3. I lean not running and state in README that this is a release and stage close
  gate 4. let's tackle the cheap lows and agree on bring the rest 3 at a time". Every Low then
  has a ruling on the [card](../../tasks/stage6/phase6/reviews/stage-6-release-review.md#decided).
- **A note may show an `https:` image,** 2026-12-02: "I agree on https images, let's support those
  and update docs/policies to reflect that". The policy had been the page's first, its own origin
  and nothing else, and nobody had weighed a picture from elsewhere. `http:` is still refused.
- **Threads are closed one at a time,** 2026-12-02: "we are getting into several open threads and
  I want to close them rather than divide my attention between them".
- **Context Manager's hardening, gone over again** after he had merged it in a batch: five of its
  choices kept, one thing left as it is, and the keep-alive fixed
  ([log](followups.md#phase-6)).
- **The spike's ten questions,** 2026-12-02 and 2026-12-03
  ([card](../../tasks/stage6/phase6/spikes/writing-bytes-through-the-storage-port.md#decided)):
  one file per request as a raw `PUT`; size and time as the version, opaque to the editor; the
  read by the URL; an editor's contract for bytes; 2 GiB, enforced; no undo of a saved picture;
  the journal keeps bytes by link; no base64 stopgap.
- **The image editor first,** then Context Manager end to end with bytes on images, then sound
  and film; the signature in a PDF editor: "for me, image, sound and video are more important.
  signature seems like it comes in pdf editor later".

### Testing & review

- The review: five Opus 5.5 readers, one area each, with none of the build's context; then every
  High and Medium, and the Lows that could be, run again by the orchestrating agent in Chromium
  and Firefox, by script, with `curl`, or against the source.
- The release walk of the built local host, three times, by Playwright scripts over a scratch
  repository: at `840ba8b` before the fixes; at `bccae36` with them, the
  [ticked copy](../../tasks/stage6/phase6/tests/local-host-release-walk.test.md); and on
  2026-12-03 at the code `30a22bc` holds, in Chromium 159 and Firefox 159, with the scripts
  brought up to #223's steps. At the third, every step a script can drive passed but one: a
  scripted fast drag over a PDF's text, which is carried to Jamie's validation. A note moved
  while it is open was walked for the first time.
- Section 0, every package's browser tests in CI: run on Jamie's word at `bccae36`, 32 tests in
  75 s. The full run was not started again on GitHub after it. The dependencies'
  pull request (#228), which brought Playwright 1.65 and Chromium 159, skipped the `browser` job:
  CI's filter found none of its changes in a package with browser tests. This close's own pull request changes the pdf
  package's README, so CI ran that package's 17 browser tests on GitHub in Chromium 159, and
  they pass. All 32 pass on this machine in Chromium 159. After the close, on 2026-12-06 and on
  Jamie's word, the full run was started by hand on GitHub at the close's merge, `251e57b`: 32
  of 32 in Chromium 159 (Playwright 1.65.2), the `browser` job done in 61 s
  ([run](https://github.com/stillpointlab/surfaces/actions/runs/47689706063)).
- In Context Manager, at the pin, on 2026-12-03 with Jamie's word, on the built E2E server after
  `e2e:reset`, in Chromium 159 and Firefox 159:
  - the media previews, a script of 23 checks: 23 of 23 in both;
  - the same with scripts and styles from a second port: 24 of 25, the one failure the
    imitation's own, as in phase 5;
  - repository images on the bytes route, which the hardening moved and no browser had shown:
    10 of 10 in both, a PNG and an SVG in the tree's preview and inside a note;
  - the inventory walk suite, 38 of 38; the tasks walk suite, steps 01 to 27, 29 and 30.
- Firefox's "Error loading header viewer data", left by phase 5 to be read here: its message is
  "Network request failed", and it comes only when a page is left before its header's request
  has answered. A request cancelled by leaving, and no failure of the server.
- Not timed: a seek on a large repository, after the hardening's "no tree read per range". The
  scratch repository is too small to say.
- Not run in this phase: Safari, VoiceOver, an iPhone, a real second screen, macOS and Windows,
  and production with `ASSET_BASE_URL` set or behind CloudFront.

### Deferred

Eighteen entries in the [log](followups.md#phase-6): fifteen ruled by Jamie on 2026-12-02, and
three from his validation, ruled on 2026-12-04:

- **Built, nine:** two in #220 (a `sideEffects` line naming no file; `prosemirror-keymap`
  declared), the six of #223 above, and one in words alone, from the validation: `count.pdf`
  names its one page twice, so its second page is its first again, and the README and the cards
  said it holds one.
- **Seeds, four:**
  [the board asks about moved links in its own dialog](../../tasks/stage8/phase4/seeds/the-board-asks-about-moved-links-in-its-own-dialog.md);
  [how much of a PDF has arrived](../../../packages/formats/pdf/docs/tasks/unassigned/seeds/how-much-of-a-pdf-has-arrived.md);
  [a picture beside a note, in the editor](../../tasks/stage8/phase7/seeds/a-picture-beside-a-note-in-the-editor.md);
  and two more places a swapped link can steer, added to
  [a swapped link where there is no `/proc`](../../tasks/unassigned/seeds/a-swapped-link-where-there-is-no-proc.md).
- **Closed, five:** a new card's file named with underscores ("underscore is fine, content
  edited is fine for now"); leaving the PDF that claims 10,000 pages, which takes about a second
  where an honest file of 3,000 pages leaves in 0.2 s ("closing for hostile file is fine -- let's
  be sure for big files", then measured); a script's imitation of a second screen, whose
  check is his validation's; and two from the validation: a drag through empty space over a
  PDF's text takes only the letters the pointer passes over, as pdf.js's own viewer does ("we
  can close "as designed" since that is literally how it is designed"); and the two steps he did
  not run.

### At the phase's close

- **Jamie's validation** ([card](../../tasks/stage6/phase6/tests/stage-6-validation.test.md),
  [#231](https://github.com/stillpointlab/surfaces/pull/231)), on Linux, on a Mac in Safari and
  with VoiceOver, and in Context Manager:
  - every step passes but three;
  - `count.pdf`'s step is left unticked on his word, "as a record of what I expected and what I
    saw": the step's words were wrong, and the preview is right;
  - not run: a window moved between two screens of different pixel density ("not available, we
    can note this as untested but not blocking"), and an iPhone ("will come later and shouldn't
    block this");
  - of the five entries carried to it, four are ticked: the browser's find bar, a hand's fast
    drag, the cost of 3,000 page boxes ("well within performance expectation"), and Context
    Manager's previews. For the last, the agent served an instance at the pin from this machine
    for his Mac. Production, behind CloudFront, was run too (Jamie, 2026-12-06: "I have run
    prod behind cloudfront and confirmed I can preview the contents of media-previews folder of
    the scratch repo"). The iPhone is the fifth, and stays skipped ("let's keep iPhone skipped
    for now").
- **His reflections** ([#233](https://github.com/stillpointlab/surfaces/pull/233)), with the
  follow-up log counted by phase and the agent's observations.

- **Stage 7 opened before this tag,** on Jamie's word ("we can make that a part of phase 1 of the
  next phase that we can start now"). Its opening
  ([#226](https://github.com/stillpointlab/surfaces/pull/226)), the dependencies brought up to
  date ([#228](https://github.com/stillpointlab/surfaces/pull/228)) and the spike on the image
  editor in the page ([#229](https://github.com/stillpointlab/surfaces/pull/229)) are in this
  range by their dates and belong to stage 7's first phase. He then asked for this close before
  any build in it.
- The tag is on the merge of this close.
- Phase 5's transcript was backed up after its close; phase 6's follows this one.
