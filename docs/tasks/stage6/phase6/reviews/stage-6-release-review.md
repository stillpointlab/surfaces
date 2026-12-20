---
column: done
pr: 217
completed: 2026-12-02
created: 2026-11-28T13:40:00-07:00
tags: [formats, host-contract, dev-tooling, code]
---

# Stage 6 Release Review — 2026-11-28

> The review the stage's close asks for, as stage 5's was
> ([card](../../../stage5/phase7/reviews/stage-5-release-review.md)): a read of everything the
> stage added, looking for what would block a release. By the claude agent that orchestrated the
> stage. It changes no code. The walk of the built local host is its own card and is added here
> when it has run.

Scope: surfaces `main` at `840ba8b` against the tag `stage5-complete`: 313 files, 20,241 lines
added and 667 removed, of which the PDF preview is 5,100, the local host 2,260, video 1,900 and
audio 1,000. And, for the first time, Context Manager's own code: the two pull requests of phase 5
([context-manager#1325](https://github.com/stillpointlab/context-manager/pull/1325),
[#1328](https://github.com/stillpointlab/context-manager/pull/1328)), since the phase's code is
there and it carries a person's GitHub token. Two passes:

- **Five readers, one area each,** Opus 5.5 sub-agents with none of the build's context and the
  same brief: the PDF preview; audio, video and HLS with the contract in `common`; the local
  host (the token, the raw route, the policy); the scaffold, the build, CI and the root entries;
  Context Manager's two pull requests. Each was told what counts (a security hole, a crash or a
  hang, a regression, a contract not kept) and what is known (the stage's log, each spec's "As
  built", the seeds). Four returned "no blocker"; the PDF reader returned one High.
- **Every High and Medium, and the Lows that could be, checked again** by the orchestrating
  agent before it was written here: in Chromium and Firefox against the built local host over a
  scratch folder, by a script, with `curl`, or against the source. Each finding says which. Two
  came out milder than the reader predicted and are written as they were seen.

Not reviewed: the surfaces elements inside Context Manager beyond what the readers followed into
it, Safari, macOS and Windows, and the tests themselves.

Overall / Verdict: **nothing here is Critical; one finding is High.** No way was found for
another origin to reach the served folder or a repository's file, for a route to skip the token,
for a path to leave the folder through the raw route's address, for a hostile PDF, playlist,
media file or file name to run script in the page, or for a person's GitHub token to reach the
browser, a log, or any host but GitHub's. The password of a PDF reaches pdf.js and nothing else.
What was found is where a file is believed about itself: a PDF's own count of its pages (H1), a
playlist's steering file (M1). And where the printed address meets the rest of the machine (M2).
Four things are worth fixing before the stage's tag, and one is Jamie's to rule.

For a **Context Manager release** of the pin `d8fda76`: H1 and M3 reach it, and neither is a
reason to hold a release that is already made. H1 is one PDF, in a repository its owner chose to
connect, that shows "Loading…" and no more. M3 keeps a PDF in memory until the page is left.
Nothing found lets one user read another's files.

---

## High

### H1. A PDF is believed about how many pages it has

- **Where:** `packages/formats/pdf/src/preview/pages.ts:130` (a box, a label and an observer for
  each of `doc.numPages`), and `pdf-preview.ts:209` (the column is made outside the `try` that
  turns a failure into words).
- **What:** pdf.js takes the page count from the file's own `/Count` and checks only that the
  last page can be fetched, which a small tree with two paths to one page satisfies. Nothing in
  the element bounds it.
- **Impact, reproduced** in Chromium against the built host with PDFs of about 440 bytes:
  - a count of 4,294,967,296: "Loading…" for good, `RangeError: Invalid array length` as an
    uncaught page error, `ready` never settled, nothing reported to the host;
  - a count of 300,000 and of 1,000,000: the same, with `Maximum call stack size exceeded`;
  - a count of 50,000: 50,000 page boxes made, those near view after the first saying "This
    page couldn't be drawn.", and a query of the page taking 160 to 330 ms where it took 2;
  - a count of 0: an empty pane with no words.

  The reader predicted minutes of a frozen tab at a million pages; what was seen is the stack
  overflow first. Between 50,000 and 300,000 was not tried. Both hosts: Context Manager opens a
  repository's PDF with the same element.

- **Fix:** bound the pages a preview will lay out (a number, and words past it), take a count
  below 1 as a file that cannot be read, and bring the column's making inside the failure path,
  so a throw there is a sentence and a settled `ready`.

## Medium

### M1. A playlist's steering file makes the page ask for it without pause

- **Where:** `packages/formats/video/src/preview/hls-engine.ts:88` (hls.js's content steering is
  left on, its default); hls.js 1.7.4 takes the steering file's `TTL` unchecked and waits
  `TTL * 1000` ms, which for a missing `TTL` is no wait.
- **Impact, reproduced** in the built host: a playlist with
  `#EXT-X-CONTENT-STEERING:SERVER-URI="steer.json"` and a `steer.json` of `{"VERSION":1}` brought
  4,154 requests for it in six seconds in Chromium and 2,495 in Firefox, the video playing
  meanwhile. It goes on while the preview is shown, paused or not. The local host alone: Context
  Manager registers video without `.m3u8`.
- **Fix:** `contentSteeringController: null`. One line.

### M2. The token is in the browser's command line when the printed address is clicked

- **Where:** `packages/hosts/local/src/server/cli.ts:161` prints the address with `?token=`. The
  host's own handling of the token was read and held (below).
- **What:** a terminal opens a clicked address by running the browser with it as an argument. A
  process's arguments are readable by every account on the machine unless `/proc` is mounted
  with `hidepid`, which this Fedora does not do (checked: `rw,nosuid,nodev,noexec,relatime`).
  With the token another account can do everything the page can, a commit among it.
- **Impact:** the token was built to keep other accounts out
  ([stage 5's H3](../../../stage5/phase7/reviews/stage-5-release-review.md)). For as long as that
  browser process lives, or for an instant if the browser was already running, it does not.
  The README's "What it does not stop" does not say so. Not run: it is how Linux and a terminal
  behave, and the code prints the token in no other place.
- **Fix, Jamie's to rule:** either the address carries a code that is spent when it is exchanged
  for the cookie, with a different secret in the cookie (so an address read from a command line
  is already dead); or the README says to paste the address and not to click it.

### M3. A preview given a URL does not let its file go once it is out of the page

- **Where:** `pdf-preview.ts:132`, `video-preview.ts:129`, `audio-preview.ts:103`: an attribute
  that changes while the element is not connected is not acted on.
- **What:** a host lets a file go by giving the element an empty source. Out of the page that
  does nothing. Read in the source, not run.
- **Impact:** Context Manager's `doc-preview` does exactly this from its own
  `disconnectedCallback`, when the preview inside it is already out of the page: the PDF (up to
  50 MB), its parsed objects in the worker, which is shared and never ended, stay until the page
  is left. Context Manager's comment and the PDF package's README both say the file is let go.
  The harness does the same to a stream, whose hls.js instance then keeps its timers. The local
  host's pane empties the element before it removes it, and is not affected.
- **Fix:** an empty source lets the file go whether or not the element is in the page.

### M4. A change to `common`, the tooling or the lock file runs no browser test until a stage's close

- **Where:** `tooling/browser-projects.ts:68`, `.github/workflows/ci.yml:32`, root README's
  table of when the browser tests run.
- **What:** a pull request runs the browser tests of the packages it changes. `common` and the
  tooling are no such package, which the README says. It does not say the same of
  `package-lock.json`: a new hls.js, pdf.js, Playwright or vitest. And a push to `main` runs
  none because "the pull request ran them", which for these pull requests it did not. Four such
  merges this stage: #182, #190, #192, #211.
- **Impact:** a break in the three elements from a change beside them is found at the stage's
  close, by the run made by hand, and not before. Partly as ruled (browser tests are not to slow
  CI); the lock file and the wrong reason are not.
- **Fix, Jamie's to rule:** run them all when `common`, the tooling or the lock file changes
  (the job is 40 to 70 s beside `check`); or keep it and correct the README's two cells.

## Low

Each read in the source by its reader. "Run" marks what the orchestrating agent also ran.

**PDF**

- **L1. A very large image takes seconds, and the wait follows a person to the next file.**
  pdf.js's limits on an image's size are left off. Run: an 875 KB PDF holding a 30,000 × 30,000
  image drew in 7 to 15 s. The page answered throughout (one stall of 0.3 to 0.5 s as the
  image arrived). Left for another PDF while it was decoding, that PDF stayed at "Loading…" for
  10.8 s in Chromium and 14.8 s in Firefox, since every document shares one worker and a busy
  worker cannot be stopped. With the image on a second page, that page's box was empty with no
  words for 11 s. The reader predicted a worker lost for minutes. (As first written this entry
  said the next PDF opened at once; that was measured after the decode had ended.)
- **L2. A source pdf.js cannot read as an address** (`setSource('http://[')`) throws before the
  failure path: "Loading…" for good. Only a host can give one. Fixed with H1.
- **L3. Focus is lost when the right password is sent:** the form is removed while its field has
  focus, and nothing is announced.
- **L4. `pdfjs-dist` is asked for as `^6.5.438`.** The worker shipped in `dist` is the building
  machine's and the main module is the host's. If they differ every PDF says "can't be read".
  They do not differ today.

**Audio and video**

- **L5. Any refused request fails the whole stream.** Run: a playlist of two variants whose
  first is missing says the video failed to load, in both browsers. That hls.js would have played
  the second is the reader's reading.
- **L6. The one-byte request that tells a missing file from one that cannot be played has no
  time limit,** so a server that never answers it leaves `ready` unsettled.
- **L7. A playlist whose every segment is a gap** stays without a picture and without words.
  Run: no failure reported in six seconds.
- **L8. Smaller:** a file that failed once is not tried again until it is opened again; a key on
  another server is outside the cap on retries (about 9 s, where the log says 3.4 s for a
  playlist on another server); a playlist has no bound on its size; `describeUrlPreviewContract`
  never points an element from one source to another; the video README still names
  `light-dark()`; a comment in `testing/url-preview.ts` still suggests `canplay`.

**The local host**

- **L9. A raw request whose client has gone keeps its file open until the garbage collector
  closes it.** Run: 400 ranged requests each cut after 3 ms brought Node's "Closing file
  descriptor on garbage collection" warnings; the count of open files did not grow.
- **L10. A symbolic link swapped in between the check and the open reads outside the folder.**
  It needs the token and a hand in the folder. Older than this stage; the raw route was written
  again on top of it.

**Tooling and the packages**

- **L11. `new-format` spoils a name that holds `sample`.** Run: `sample-x` writes
  `export const sample-xXFormat`, which does not parse.
- **L12. The scaffold looks for a free folder, not a free package name** (`common` would be a
  second `@stillpointlab/common-format`).
- **L13. md's new `./document` has no type file at the package's root** and is not in `files`,
  as every other entry of every format has and is. Context Manager's module resolution does not
  need it.
- **L14. md does not declare `prosemirror-keymap`,** which it imports. It is found because
  another package brings it, and so the build puts it and `w3c-keyname` into a chunk. This is
  the cause of the log's entry.
- **L15. The two templates have no test that a root registers nothing,** which the five older
  formats now have.
- **L16. Smaller:** the README's example `npm run new-format -- video --url` now fails, since
  video exists; the rule against a worker's address in a chunk tests the whole path, so a
  checkout under a folder named `chunks` fails pdf's build; and in the CommonJS build that rule
  does not hold (no host loads it).

**Context Manager**

- **L17. `WORKER_BASE_URL=/\evil.example/` passes the check for a path** and is resolved by a
  browser as another origin (run: `new URL` gives `https://evil.example/`). Only an operator
  sets it, and a browser refuses a worker from another origin, so the cost is a PDF preview that
  does not work. #1328 says such a value is refused.
- **L18. What GitHub sends is not checked against the tree's size when GitHub sends no length.**
  No input is known that makes the bytes differ.
- **L19. People with no GitHub token of their own share one budget,** so one of them can use up
  the raw host's allowance for all.
- **L20. Every range reads and searches the whole cached tree.** Not measured.
- **L21. No time limit once GitHub's headers have come.** CloudFront's 60 s cuts it in
  production.
- **L22. Older than these pull requests:** the repository image route sends an SVG with no
  sandbox. No way to run script through it was found. The image preview moving to the bytes
  route (ruled in phase 5's log) takes the preview off it; the route stays.

---

## Read and held

- **The token:** 32 random bytes, compared in constant time, asked for on every route (the
  page's files, the event stream, the raw route, development mode's requests and its socket),
  never taken from a query under `/api/`, in no log, no refusal and no raw address.
- **The raw route:** dot segments, `..`, `\`, NUL and a leading `/` after decoding are refused;
  HTML and SVG are sandboxed; several ranges or an oversized header get the whole file; a file
  that shrinks closes the connection.
- **pdf.js:** no `eval`, XFA off, no annotation layer and no scripting; the text layer writes
  text only; the files it fetches by name cannot leave their folder; no stale draw into a new
  document; the password in the report of no failure.
- **hls.js:** no worker, no credentials, every request a GET to the page's own origin under the
  host's policy.
- **Context Manager's bytes route:** the session's owner alone, checked in one query with the
  connection and the project; the token sent to GitHub's raw host and nowhere a redirect points;
  no header of GitHub's copied; a path must be a file in the cached tree, each segment encoded;
  one range; `private, no-cache, no-transform`.
- **The packages:** every module that defines an element is in its package's `sideEffects`, in
  source and in both builds; each tag is defined in one file per build; md's plugin registry is
  one copy per build; no importer of a root is left in surfaces.

## Not checked

- Whether a skipped `browser` job counts as a passed check where a branch is protected.
- A hidden tab's paused video holding one of the six connections (a reader's guess).
- L6, L18 to L21, M2 and M3 were not run.

---

## Decided

Jamie, 2026-11-28, on the findings above and then on the Lows, three at a time.

**The High and the Mediums:** "1. agree on fixes 2. let's support click with one time code 3. I
lean not running and state in README that this is a release and stage close gate 4. let's
tackle the cheap lows and agree on bring the rest 3 at a time".

| Finding                                                 | Ruling                                                                                                                                                                                                                                                                                                         | Where                                                                                                                                  |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| H1, M1, M3                                              | Fix.                                                                                                                                                                                                                                                                                                           | [#220](https://github.com/stillpointlab/surfaces/pull/220)                                                                             |
| M2                                                      | A one-time code in the printed address. The build's four choices (Enter prints a new address; `SURFACES_TOKEN` for a script; the used-address page's words; the terminal read only in the foreground): "I accept all four".                                                                                    | [#218](https://github.com/stillpointlab/surfaces/pull/218)                                                                             |
| M4                                                      | No more browser runs in CI. The README says the full run is a gate of a release and of a stage's close.                                                                                                                                                                                                        | [#220](https://github.com/stillpointlab/surfaces/pull/220)                                                                             |
| L2, L3, L4, L11 to L15, and of L8 and L16 what is words | The cheap ones: fix.                                                                                                                                                                                                                                                                                           | [#220](https://github.com/stillpointlab/surfaces/pull/220)                                                                             |
| L9                                                      | A cheap one: fix.                                                                                                                                                                                                                                                                                              | [#218](https://github.com/stillpointlab/surfaces/pull/218)                                                                             |
| L1                                                      | He asked "do we have any indication this load is still happening? I'd like to at least avoid seconds long hangs", and it was measured again (L1 above). Then: "I agree, build 1, 2 and skip 3": the worker is ended when a file is let go, a page being drawn says so, and no limit is put on an image's size. | [#220](https://github.com/stillpointlab/surfaces/pull/220)                                                                             |
| L5                                                      | The rule that fails a stream at once on a refused request comes out; hls.js decides. "I agree - let's simplify on the first. We can live with retries".                                                                                                                                                        | [#220](https://github.com/stillpointlab/surfaces/pull/220)                                                                             |
| L6                                                      | A time limit: "let's be generous with that timeout and make sure the error messages make it clear how it failed".                                                                                                                                                                                              | [#220](https://github.com/stillpointlab/surfaces/pull/220)                                                                             |
| L7                                                      | "close as known".                                                                                                                                                                                                                                                                                              |                                                                                                                                        |
| L8                                                      | No second try of a failed file: "close, the remedy is the obvious action a user would take". A playlist's size: "close as known". The suite never pointing an element at a second source: "fix".                                                                                                               | [#220](https://github.com/stillpointlab/surfaces/pull/220)                                                                             |
| L10                                                     | "we can fix for linux, but it seems like an unlikely edge case so if we seed for macos it should be low".                                                                                                                                                                                                      | [#218](https://github.com/stillpointlab/surfaces/pull/218); [seed](../../../unassigned/seeds/a-swapped-link-where-there-is-no-proc.md) |
| L16, the CommonJS build                                 | "if we only support ESM then this is a close". Both builds are shipped and no host loads the CommonJS one; the README says the rule holds for the ESM build.                                                                                                                                                   | [#220](https://github.com/stillpointlab/surfaces/pull/220)                                                                             |
| L17                                                     | "worth a fix". He asked too for a fallback when `WORKER_BASE_URL` is not set: there is one, `/workers/` on the app's own origin, and the walks of phase 5 ran on it.                                                                                                                                           | Context Manager                                                                                                                        |
| L18                                                     | "give some small buffer past the declared size … allow it to go over with a warning but cap at 25% larger or something".                                                                                                                                                                                       | Context Manager                                                                                                                        |
| L19                                                     | A seed in Context Manager, with his two thoughts: every GitHub action on the person's own token, and a review of what GitHub costs with temporary local checkouts as a possible Pro offering.                                                                                                                  | [context-manager#1341](https://github.com/stillpointlab/context-manager/pull/1341)                                                     |
| L20                                                     | "yes, build the tree changes and defer the single entry for now": the ownership check without the tree, and a file's entry remembered for a few minutes.                                                                                                                                                       | Context Manager                                                                                                                        |
| L21                                                     | "a reasonable limit here makes sense - perhaps match cloudfront and we should document as well so if we set up infra on another provider we can configure each to have similar timeouts".                                                                                                                      | Context Manager                                                                                                                        |
| L22                                                     | "agree": once the image preview is on the bytes route, the old route goes if nothing calls it, and is given the sandbox if something does.                                                                                                                                                                     | Context Manager                                                                                                                        |

On L5 he asked whether the server changes its answer by a file's ending. It does not, and nothing
proposed would: the rule was the element's, built in phase 3 for a stream of one variant with a
missing segment (31 s to its sentence then). The cap on retries he ruled later in that phase
(#201) brought that case to about 3 s by itself, so the rule bought 3 s and cost every stream
with a second variant.

On L1 he asked whether progress can be shown. pdf.js reports the bytes of a file as they arrive,
which the element does not use; of a page being drawn it reports no fraction; of one image being
decoded, nothing until it is done. So the busy mark. A fraction of the download in the loading
cover was offered as a seed and is not ruled.

What the fixes measured, in the built host, Chromium and Firefox
([#220](https://github.com/stillpointlab/surfaces/pull/220)):

- **H1:** a preview lays out at most 10,000 pages, the build's number, and says so above the
  first. The PDF claiming 4,294,967,296 pages is ready in under a second.
- **M1:** the steering playlist brings no request for its steering file.
- **L1:** `text.pdf`, opened 1.5 s after the PDF with the very large image, drew in 0.14 s and
  0.17 s, where it took 16 s. Each document has a worker of its own now.
- **L5:** a stream of one variant with missing segments says its sentence after 3.3 s, where it
  took 0.2 s. The review's two-variant playlist failed on `main` in the orchestrating agent's
  run and played in the build's own run of the old code, which is not explained; it plays after
  the change in both, and so does a playlist whose missing variant is tried first.

## The walk, first run

By an Opus 5.5 sub-agent's Playwright drivers, on 2026-11-28, at `840ba8b`, before any fix:
sections 1 to 13 of the [release walk](../../../unassigned/tests/local-host-release-walk.test.md)
over the built local host, sections 11 to 13 in Chromium 158 and Firefox 159 with the same
result in each. A full run takes 12.6 minutes and is one command. It is run again after the
fixes, and that run is the ticked copy in this phase's `tests/`.

- **Sections 2 to 12:** every step passed.
- **1.1, hostile names and content:** nothing ran and nothing left the page, but the page
  reported two refusals by its policy, where the card expects none. A remote image in a markdown
  file is kept by the sanitizer and then refused by `img-src`. And an SVG with an `onload`
  handler, opened in the image preview, brought a report of an inline handler; the walk's agent
  reads the preview's sizing check, which parses the SVG, as the cause, and did not show it.
- **13.6, a fast drag on `text.pdf`:** a drag in three moves left the line's last five letters
  out; in forty it took the whole line. A script's three moves are coarser than a hand's. It
  stays with Jamie's validation.
- **Not driven:** section 0 (the CI run of every browser test, Jamie's to start); two screens,
  VoiceOver, Safari, and a browser's offer to save a PDF's password.
- **Seen beside it:** after a restart the disabled Commit button gives no reason in its title;
  the tasks app asks about links with the browser's own confirm box; several of the card's
  lines are stale. These are in the [stage's log](../../../../devlogs/stage6/followups.md#phase-6).

## The walk, second run

On 2026-11-28 at `bccae36`, with the fixes merged, the card brought up to date for them, and
Jamie's validation card driven beside it. It is the ticked copy in this phase's
[tests](../tests/local-host-release-walk.test.md). A full run took 14.6 minutes.

- **Section 0:** [CI run 46196821853](https://github.com/stillpointlab/surfaces/actions/runs/46196821853)
  on `main`, started on Jamie's word: every package's browser tests, 32, in 75 s.
- **Sections 2 to 12:** every step passed, the new ones among them: an address that opens once,
  the used-address page, Enter for a new address through a pseudo-terminal, `SURFACES_TOKEN`,
  the steering playlist asked for nothing, a missing variant passed over.
- **1.1:** the two policy reports of the first run are still there, and the SVG's cause is now
  shown (the image preview's sizing check; the log has it).
- **13.7,** the fast drag, as before, and Jamie's.
- **The validation card:** every step of its sections 1 to 3 that a script can drive passed in
  both browsers. Its 3,000-page PDF showed its first page in 0.4 s and drew the pages in view
  within 0.14 s of a jump or a wheel, with no long task. A hand's drag, the find bar, a second
  screen, Safari, VoiceOver, an iPhone and production are left to him.
- **Three things beside it,** in the log: a decode failure's reported cause reads wrongly;
  leaving the page-count PDF takes about a second; the imitation of a second screen proved
  nothing.
