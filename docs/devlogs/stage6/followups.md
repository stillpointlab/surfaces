# Stage 6 Follow-ups

Write-ahead log of knowingly deferred work — short bullets appended at the moment of deferral, by
humans and agents alike. No triage, estimates, or owners at capture time. Reviewed at the next
stage's setup. See [devlogs](../README.md#follow-up-wal).

Opened 2026-11-25 at stage 6's setup. The [stage 5 WAL](../stage5/followups.md) was drained at that
stage's close, and Jamie ruled on the two entries it had left: nothing is carried here.

From this stage the log is drained at each phase's close, and a phase carries on at most three
entries (the [media previews brief](../../tasks/stage6/phase1/briefs/media_previews.md)).

## Phase 1

- 2026-11-25 (a token for the run): a page whose stream reconnects while the server answers
  "Starting." (503) is dropped by the browser for good, and the check of `/api/root` meets the
  same 503. The page then learns of a restart only at its next call. Older than the token; the
  restart notice now leans on it.
  - Built 2026-11-25 ([#185](https://github.com/stillpointlab/surfaces/pull/185)): a stream the browser gave up on is opened again each
    second, until the server answers it or the run is found over. The built command never answers
    that 503; development mode does, while Vite starts.
- 2026-11-25 (a token for the run): once the restart notice shows, Undo, Redo and Commit can
  still be clicked, and their failures are not shown, since the notice keeps its place.
  - Built 2026-11-25 ([#185](https://github.com/stillpointlab/surfaces/pull/185)): the three are disabled with the notice, and the keys
    ask nothing.
- 2026-11-25 (a token for the run): `statusFor` in `respond.ts` has no case for
  `HOST_FORBIDDEN`, which falls to 400. Every caller passes 403 itself, so nothing is wrong
  today.
  - Built 2026-11-25 ([#185](https://github.com/stillpointlab/surfaces/pull/185)): 403 by its code.

## Phase 2

- 2026-11-25 (the raw route serves media): the raw route answers `cache-control: no-store`, so a
  browser keeps no media on disk and a seek back in a long file is downloaded again.
  - Carried 2026-11-26 (Jamie: "carry with the intent to address during audio spec impl"), into
    the [audio spec](../../tasks/stage6/phase3/specs/audio-preview.md)'s section 4.
- 2026-11-25 (the raw route serves media): a file is sent after its size is read, so one that
  shrinks while it is sent ends short of its `Content-Length`. Older than the ranges, which it
  now holds for too.
  - Built 2026-11-26 (Jamie: fix; [#192](https://github.com/stillpointlab/surfaces/pull/192)): a body that ends short of its length closes the
    connection, so the client fails at once where it waited five seconds. The drain also found
    the other side, a file that grows, and reads no further than the size the headers gave.
- 2026-11-25 (the scaffold makes a registrable format): `tooling/new-format.test.ts` is linted
  and run, and no type check reads it.
  - Built 2026-11-26 (Jamie: fix; [#192](https://github.com/stillpointlab/surfaces/pull/192)): `npm run typecheck` reads `tooling/*.ts`, its
    tests and the root's two vitest configs.
- 2026-11-25 (the scaffold makes a registrable format): image's root entry registers its
  element, where the templates' register nothing, and its README's heading still names
  `@stillpointlab/image-editor`.
  - 2026-11-26 (Jamie: the heading for now; "presumably we want to convert to the convention
    eventually?"): the README is fixed, with code's, sheet's and xmdl's, which said the same
    ([#192](https://github.com/stillpointlab/surfaces/pull/192)). The root entry is
    [a seed](../../tasks/stage6/phase6/seeds/root-entries-register-nothing.md) for all five older
    formats.
- 2026-11-25 (the token's follow-ups): after a restart, the explorer's create, rename and
  delete, an app's op, a save, and a commit review already open still call the server. Whether
  each failure shows was not checked. A disabled Undo keeps the title of its step.
  - Built 2026-11-26 (Jamie: "showing the error+disable and not going overboard trying to fix";
    [#192](https://github.com/stillpointlab/surfaces/pull/192)): walked in the built host. A save, the explorer's three and an open commit
    review each showed the refusal already. An app's op showed nothing, and now shows as a line
    under the notice. Undo and Redo say why they are off.
- 2026-11-25 (browser tests): the root's browser config names its folders as globs, and CI's
  filter reads the workspaces. The two can drift apart.
  - Built 2026-11-26 (Jamie: fix; [#192](https://github.com/stillpointlab/surfaces/pull/192)): the config takes its list from the filter's
    function.
- 2026-11-25 (browser tests): `npm run test:browser` builds everything `build:deps` does, for
  one package too.
  - Closed 2026-11-26 (Jamie: close). `npm test` does the same, and the job runs beside `check`.
- 2026-11-25 (browser tests): the words for a missing browser print once for each package,
  inside vitest's own error.
  - Built 2026-11-26 (Jamie: fix; [#192](https://github.com/stillpointlab/surfaces/pull/192)): three lines, once, before any package's config
    loads.
- 2026-11-26 (the phase's follow-ups): the raw route refuses a `HEAD` that carries no `Origin`.
  Nothing in the page sends one.
  - Closed 2026-11-26 (Jamie: "we'll leave Origin on HEAD for now and wait until it is something
    a feature requires"). The check asks every request that is not a `GET` for the page's
    `Origin`, to keep out a write from another site's page, and a `HEAD` falls under its wording.
- 2026-11-26 (the phase's follow-ups): `tooling/check-tokens.mjs` and `gen-styles.mjs` carry no
  types, so the type check that now reads `tooling/` does not read them.
  - Built 2026-11-26 (Jamie: "let's consolidate on .ts for all files, even tooling"): the four
    scripts under `tooling/` and the lint config are TypeScript, which Node runs as it is, and
    the type check reads them. The one JavaScript file left is the local host's
    `bin/surfaces.js`: Node takes no types out of a file under `node_modules`.

## Phase 3

- 2026-11-26 (audio): a file renamed while it plays starts again. The pane hands the element its
  new path, which is a new address (`packages/hosts/local/src/client/pane.ts`, `follow`).
  - Closed 2026-11-26 (Jamie: "we can close").
- 2026-11-26 (audio): the same bytes written again start a playing track again. The validator
  is the file's size and time, and a rewrite, an editor's save of nothing or `touch` changes the
  time (`packages/hosts/local/src/server/conditional.ts`).
  - Closed 2026-11-26 (Jamie: "close if fine, pretty edge case"). Telling the same bytes from
    new ones would mean reading the whole file at each check.
- 2026-11-26 (audio): the validator is as fine as the disk's clock. On a disk that keeps time to
  the second or two (FAT, exFAT), a file written twice inside one tick at the same size is not
  seen to change, by the pane or by the browser's copy. Before this build a `changed` event
  always loaded the file again.
  - Closed 2026-11-26 (Jamie: "close").
- 2026-11-26 (audio): the harness's server answers a missing file with its own page and a 200,
  so image's and the URL template's "Missing" fixtures show a file that will not decode, not one
  that is missing. Audio's uses a revoked object URL
  (`packages/formats/image/dev/fixtures.ts`, `tooling/template/url-format/dev/fixtures.ts`).
  - Built 2026-11-26 (Jamie: fix; [#201](https://github.com/stillpointlab/surfaces/pull/201)): the harness's server answers 404 for a file that is
    not there.
- 2026-11-26 (audio): `common`'s README lists the order to register formats in as
  `md, xmdl, sheet, image, code`. It is Context Manager's order, and phase 5's to bring up to
  date (`packages/common/README.md`).
  - Built 2026-11-26 (Jamie: fix; [#201](https://github.com/stillpointlab/surfaces/pull/201)).
- 2026-11-26 (audio): the scaffold's renamed prose reads oddly for a real name ("the audio shows
  what it is given as an image", "a `<audio-preview>`"), in the package's README and comments.
  - Built 2026-11-26 (Jamie: fix; [#201](https://github.com/stillpointlab/surfaces/pull/201)): the templates are worded so that they read true
    under a new name.
- 2026-11-26 (video): the root README's format convention still says "image, and video, audio
  or PDF to come", and the local host's README names "(an image, audio)" as what takes a URL.
  - Built 2026-11-26 (Jamie: fix; [#201](https://github.com/stillpointlab/surfaces/pull/201)).
- 2026-11-26 (video): the harness's event log shows an element's `ready` twice for each fixture.
  Not looked into (`tooling/harness/main.ts`).
  - Jamie, 2026-11-26: fix. If the harness listens twice it is mended there; if an element
    says `ready` twice, that is told to Jamie before anything is changed.
  - Looked into ([#201](https://github.com/stillpointlab/surfaces/pull/201)) and not changed: the element says it twice, as the ready gate's contract
    has it. A preview given a URL is put in the page with no source and settles as empty, then
    is given its source and settles again when that has loaded. md and code show one. Told to
    Jamie; his to rule.
  - Closed 2026-11-27 (Jamie, asked for the cause first: "we can close for now"). The cause is
    the order of mounting, in the harness and, as read, in the local host's pane: an element is
    put in the page and then given its file. A preview given a URL has nothing to wait for
    until then, so it settles at once as empty. md and code begin work that waits when they
    connect, and their file comes before it lands, so that first cycle never settles.
- 2026-11-26 (video): the scaffold's contract test suggests `canplay` in a comment, and both
  media formats settle on `loadedmetadata` (`tooling/template/url-format`). With the entry
  above on the scaffold's prose.
  - Built 2026-11-26 (Jamie: fix; [#201](https://github.com/stillpointlab/surfaces/pull/201)).
- 2026-11-26 (HLS): a playlist that names another server says the first sentence only after
  31.6 s and 14 policy reports: hls.js asks again after an answer with no status. The build's
  rule for failing at once covers a 4xx alone (`packages/formats/video/src/preview/hls-engine.ts`).
  - Built 2026-11-26 (Jamie: fix, "cap makes sense"; [#201](https://github.com/stillpointlab/surfaces/pull/201)): hls.js asks again at most twice,
    and the sentence comes in 3.4 s. Playlists from other servers "one day" are in the seed
    [streams from beyond the folder](../../tasks/unassigned/seeds/streams-from-beyond-the-folder.md),
    with his note that it may wait for Context Manager in the desktop app.
- 2026-11-26 (HLS): the pane asks after a playlist alone, so a segment changed on disk does not
  load the stream again (`packages/hosts/local/src/client/pane.ts`).
  - Closed 2026-11-26 (Jamie: "close is fine").
- 2026-11-26 (HLS): a `.ts` segment in the tree opens as code and is refused as not text. A
  folder of segments shows as a list of such files.
  - Closed 2026-11-26 for now, with a seed for telling a format by a file's bytes where endings
    collide: [a format told by a file's bytes](../../tasks/stage8/phase8/seeds/a-format-told-by-a-files-bytes.md)
    (Jamie: "happy to defer for now - but if it is possible we should seed it for later").
- 2026-11-26 (HLS): the port of the browser tests' server cannot be set from the command line
  (`tooling/vitest.ts`).
  - Closed 2026-11-26 (Jamie: "close is fine").
- 2026-11-26 (the phase's follow-ups, from Jamie's question on `canplay` and `loadedmetadata`):
  an audio or video preview is ready, and takes its loading cover away, on `loadedmetadata`. A
  browser that loads nothing of a file before a person presses play never sends it. Tried with
  `preload="none"` standing in for such a browser, in Chromium 158 and Firefox 159: `loadstart`
  and `suspend` come and nothing more, so the element would stay at "Loading" and never be
  ready. Safari on an iPhone is said to behave so in some modes and was not run. `suspend` is no
  sign to go by: Chromium sends it before the metadata of a file it goes on to load.
  - **Carried** (Jamie, 2026-11-26): "iOS Safari makes sense as a test bed, let's add to
    followup as you suggest and I'll switch to Mac when we drain that one". It waits for his
    walk on a Mac and an iPhone.

## Phase 4

- 2026-11-26 (PDF): every page's size is read before any is drawn, one request to the worker a
  page. 200 pages took 46 ms; a PDF of thousands was not measured
  (`packages/formats/pdf/src/preview/pdf-preview.ts`).
  - Jamie, 2026-11-27: fix. "let's fix it, even if we measure I want to think about low power
    like mobile".
  - Built 2026-11-27 ([#210](https://github.com/stillpointlab/surfaces/pull/210)): the first page's size alone is read before it is drawn, and the
    others' after, 50 at a time. A PDF of 3,000 pages shows its first page in 126 ms where it
    took 474 (Chromium, warm); with the page's thread slowed six times, 388 ms where it took 773. The slowing does not reach pdf.js's worker, so a phone is understated.
- 2026-11-26 (PDF): a change of the screen's pixel ratio (a window moved to another screen)
  does not draw the pages again (`packages/formats/pdf/src/preview/pages.ts`).
  - Jamie, 2026-11-27: fix.
  - Built 2026-11-27 ([#210](https://github.com/stillpointlab/surfaces/pull/210)). Shown by a script that imitates the change; a real change of
    screen is a step in the release walk.
- 2026-11-26 (PDF): Firefox says "The execution of microtasks on this page was reordered to
  avoid unsafe execution." once for each PDF opened. It comes with pdf.js; why was not looked
  into.
  - Closed 2026-11-27 (Jamie: "close").
- 2026-11-26 (PDF): `gen-styles.ts` now also runs `gen-pdfjs.ts` for a package that depends on
  `pdfjs-dist`, so the script's name says less than it does (`tooling/gen-styles.ts`).
  - Closed 2026-11-27 (Jamie: "close is fine").
- 2026-11-26 (PDF): `prettier --write` run from inside a package's folder does not read the
  root's `.prettierignore`, and formatted the generated copies once. The generating step saw
  the sizes differ and wrote them again.
  - Closed 2026-11-27 (Jamie: "close").
- 2026-11-26 (PDF): the package's CommonJS worker (`dist/worker.cjs`) requires an `.mjs`. No
  host loads it; the README's "Workers" already says the CJS worker is not the worker.
  - Closed 2026-11-27 (Jamie: "close, I assume we don't need it because we use our own?"). So
    it is: both hosts load the package's worker as an ES module, and the CommonJS file is there
    because the shared build writes both kinds for every entry.
- 2026-11-26 (PDF text): the browser's own find bar was not tried on a PDF's text, since no
  script can press it. `window.find` finds a phrase in both browsers; in Chromium it selects the
  text and does not scroll the column to it, in Firefox it does.
  - **Carried** (Jamie, 2026-11-27): "let's carry to user validation at stage end".
- 2026-11-26 (PDF text): pdf.js leaves a hidden canvas, for measuring text, in the host's
  `document.body`, one for each language, and nothing takes it away (`TextLayer.cleanup()` is
  never called).
  - Jamie, 2026-11-27: "fix, let's clean up".
  - Looked into ([#210](https://github.com/stillpointlab/surfaces/pull/210)) and not changed: the entry was wrong. pdf.js calls `TextLayer.cleanup()`
    itself whenever a document is destroyed, and the element destroys its document when it lets
    a source go; no canvas was left in the body in either browser. A browser test now holds
    that, and the README says it. Told to Jamie; his to confirm.
  - Jamie merged #210 as it was, 2026-11-27, with this told to him.
- 2026-11-26 (PDF text): a page's text is laid before the next page's canvas, so later pages of
  a dense PDF are drawn about 30 ms later each (`packages/formats/pdf/src/preview/pages.ts`).
  - Jamie, 2026-11-27: fix.
  - Built 2026-11-27 ([#210](https://github.com/stillpointlab/surfaces/pull/210)): the pages near view are drawn first and their text laid after.
    The third page of a dense PDF is drawn at 88 ms where it was at 116 (Chromium).
- 2026-11-26 (PDF text): pdf.js reads the test PDF's ZapfDingbats line as "3456789:;<=>", and
  a vertical Japanese comma as its vertical form. That is what is copied and what a reader
  hears.
  - Closed 2026-11-27 (Jamie: "close as known issue"). It is in the package's README, under
    what the text does not give.
- 2026-11-26 (PDF text): in Chromium the selection is empty for a moment while a drag crosses
  the blank between two pages, and comes back.
  - Closed 2026-11-27 (Jamie: "close").
- 2026-11-27 (PDF, from the [spike](../../tasks/stage6/phase4/spikes/unlocking-a-pdf-with-a-password.md)):
  a PDF with a password is told so in words, with no field to type one.
  - Jamie, 2026-11-27: "followup is fine if it fits as a drain sized item"; the field "inside"
    the element; the password manager's offer stopped in Chromium and left in Firefox.
  - Built 2026-11-27 ([#209](https://github.com/stillpointlab/surfaces/pull/209)): 581 lines,
    255 of them tests, within the spike's first version.
- 2026-11-27 (PDF text, from the same spike): the text layer lets a person copy from a PDF whose
  owner forbids copying, as pdf.js's own viewer does by default.
  - Closed 2026-11-27 (Jamie: "leave no-copy for now - we aren't aiming to be a secure pdf
    platform, just a convenience. We can review later if it is needed").
- 2026-11-27 (PDF text): the browser's find reaches the pages near view alone, since only they
  hold their text.
  - Closed 2026-11-27 with a seed (Jamie: "seed for better Ctrl-F in pdfs is fine"):
    [finding a word anywhere in a PDF](../../../packages/formats/pdf/docs/tasks/unassigned/seeds/finding-a-word-anywhere-in-a-pdf.md).
- 2026-11-27 (PDF): the package ships a copy of pdf.js's worker with one line changed, and the
  issue asking pdf.js for a way without it is written and not sent.
  - Closed 2026-11-27 (Jamie: "we'll leave it for now").
- 2026-11-27 (the phase's follow-ups, [#210](https://github.com/stillpointlab/surfaces/pull/210)): a fast, coarse drag past a line's end left the
  line's last letter out of the selection, in both browsers, by script (moves of 25 px; moves of
  4 px select the whole line). Not tried on the build before the fixes, nor by hand. It is a
  step in the release walk.
  - **Carried** (Jamie, 2026-11-27): "make sure a suitable pdf is available and I will test in
    validation". The walk's step names it: `text.pdf` in the package's `dev/media`, its first
    line.
- 2026-11-27 (the phase's follow-ups, [#210](https://github.com/stillpointlab/surfaces/pull/210)): a page that comes near view while another page's
  text is being laid waits for that one text, about 30 ms on a dense page.
  - Closed 2026-11-27 (Jamie: "close").
- 2026-11-27 (the phase's follow-ups, [#210](https://github.com/stillpointlab/surfaces/pull/210)): what is left of a 3,000-page PDF's first page
  (126 ms) is pdf.js opening the file and the making of 3,000 boxes at once.
  - **Carried** (Jamie, 2026-11-27): "let's leave this open until validation completes".

## Phase 5

From Context Manager's adoption of the three previews
([context-manager#1325](https://github.com/stillpointlab/context-manager/pull/1325),
[#1328](https://github.com/stillpointlab/context-manager/pull/1328)). Entries that are Context
Manager's own to mend are here so the drain sees them; a seed or a fix for one lands there.

- 2026-11-27 (CM, bytes): a file kept in Git LFS is served as its pointer, and a player says it
  cannot play it. Not tried with such a file.
  - Jamie, 2026-11-27: "for git lfs pointers, is it untested or not built? let's add a seed".
    Both; the seed is [context-manager#1326](https://github.com/stillpointlab/context-manager/pull/1326).
- 2026-11-27 (CM, bytes): every range is a request to GitHub's raw host with the person's
  token, and that host's rate limits are not known.
  - Jamie, 2026-11-27: "fair on the github request". Left as it is.
- 2026-11-27 (CM, bytes): the image preview stays on the old image route, which sends a whole
  file and has no validator. The new route serves images too.
  - Jamie, 2026-11-28: "build it". To be built in Context Manager with the close's pin.
- 2026-11-27 (CM, previews): when the tree's size is stale and the server's says a file is over
  the bound, the player says "Couldn't load this …" where the size sentence should be.
  - Jamie, 2026-11-28: "close is fine". Closed, as a known issue.
- 2026-11-27 (CM, previews): a production build with `ASSET_BASE_URL` set was imitated in the
  browser and never run. The asset host must send CORS headers for pdf.js's character maps and
  fonts; the route behind CloudFront was read, not run.
  - Jamie, 2026-11-28: "we can carry". Carried to his validation, on production after the next
    release, since neither can be run from here.
- 2026-11-27 (CM, previews): in development mode the first PDF asks Vite for every character
  map as a module of its own, many small requests. A built page asks for the ones a PDF needs.
  - Jamie, 2026-11-28: "close if fine". Closed.
- 2026-11-27 (CM, walks): Firefox logged "Error loading header viewer data" once in three of
  the five Firefox results kept. It is the user header's own request, not a preview's. Whether
  Context Manager's `main` does the same was not tried.
  - Jamie, 2026-11-28: "as long as the error isn't related to an actual failure we can close".
    Closed on that condition, by what the results show and not by a run made for it: the line
    is the first in the console, before any preview is opened; the script loads four pages one
    after another there, each with a header whose request the next page cuts off; two runs of
    the same script have no such line; no check failed. The error's own message was not kept.
    It is read at the close's walk, and the entry is opened again if it is not a request cut
    off by leaving the page.
- 2026-11-27 (CM, previews): the runtime image gains `@napi-rs/canvas` (about 35 MB), which
  pdfjs-dist depends on and no browser loads.
  - Jamie, 2026-11-28, asked whether it is the server's alone ("35mb client dependency would be
    bad") and what removing it costs. It is the server's alone: the built client holds a call
    to it in a class that runs under Node, and no file of it. Removing it is a delete after the
    install in the Dockerfile. "I don't like the rm in docker so let's close it and keep the
    35MB extra". Closed.
- 2026-11-27 (surfaces, from the adoption): nothing in surfaces lets a host check its own URL
  against "what a host's URL owes such a format". Context Manager's route was held to it by its
  own tests and a script. Offered to Jamie as a shared test a host can run; not built.
  - Jamie, 2026-11-28: "seed is fine". The seed is
    [a test a host runs against its own URL](../../tasks/stage8/phase7/seeds/a-test-a-host-runs-against-its-own-url.md).

## Phase 6

The stage's close. Entries from the root-entries build
([#215](https://github.com/stillpointlab/surfaces/pull/215)) first; the release review's and
the walk's follow.

- 2026-11-28 (md, package): `sideEffects` names `./src/editor/md-toggle.ts`, a file that does
  not exist. Older than the build that noticed it.
  - Built in [#220](https://github.com/stillpointlab/surfaces/pull/220): the line is gone.
- 2026-11-28 (md, build): `w3c-keyname` is built into a chunk of md's own and not left to the
  host, as the package's other dependencies are. Older than the build that noticed it; why was
  not looked into.
  - Built in #220: `prosemirror-keymap`, which brings it, was not among md's declared
    dependencies, so the build took it in. It is declared now.

From the release review ([card](../../tasks/stage6/phase6/reviews/stage-6-release-review.md)):
its findings and Jamie's rulings on each are on the card, not here. What the fixes and the walk
turned up beside them:

- 2026-11-28 (local host, from [#218](https://github.com/stillpointlab/surfaces/pull/218)): two
  more places can be steered by a link swapped in after the check, on every platform: the
  version check before a save reads a located path by name, and a write renames its temporary
  file into a located folder. Both need the run's secret and a hand in the folder.
  - Jamie, 2026-12-02: "move to seed". They are in
    [a swapped link where there is no `/proc`](../../tasks/unassigned/seeds/a-swapped-link-where-there-is-no-proc.md),
    under a heading of their own, at its low priority.
- 2026-11-28 (local host, from #218): the page a request without the secret is given still says
  to open the printed address, which may be spent. Its words were ruled in phase 1.
  - Jamie, 2026-12-02: "fix". Built: the words go on, "Each address opens the page once: for a
    new one, press Enter in that terminal, or start the command again."
- 2026-11-28 (walk, 1.1): a remote image in a markdown file is kept by the sanitizer and refused
  by the page's policy, so the page reports a refusal where the walk's card expects none. The
  card and the renderer disagree.
  - Jamie, 2026-12-02: "I think supporting remote images is worth doing, why is our policy
    strict here?" The policy is the page's first (2026-11-14, stage 4): its own origin and
    nothing else, written before any ruling weighed a picture from elsewhere. Stage 5's review
    then held "no request left the origin" as something the walk checks. What it buys: a note
    in a folder someone else wrote cannot tell a server that it was opened. Context Manager
    lets `https:` images through.
  - Jamie, 2026-12-02: "I agree on https images, let's support those and update docs/policies to
    reflect that". Built: `img-src` takes `https:`, in the header and the page's `<meta>`; the
    local host's README says what that gives up; the walk's card expects the one request.
- 2026-12-02 (local host, found answering the question above): a picture beside a note
  (`![](pic.png)`) does not show either. The address is read against the page's own, so
  `/pic.png` is asked for and answered 404. Context Manager reads such an address against the
  note's folder and serves it through its bytes route (`repoLinks.ts`).
  - Jamie, 2026-12-02: "fix". Built for the preview (`client/note-images.ts`): an address beside
    the note, above it, or from the served folder is pointed at the raw route once the preview
    has rendered. The editor's own view of a picture is as it was.
- 2026-11-28 (walk, 1.1): an SVG with an `onload` handler, opened in the image preview, brings a
  policy report of an inline handler in Chromium. Nothing runs. The cause, shown by a probe at
  the second run: the preview's sizing check parses the file's text with `DOMParser` as
  `image/svg+xml`, and Chromium reports a root's inline handler twice at each such parse. With
  the parse stubbed there is no report; as a plain `<img>` there is none; Firefox reports none.
  Context Manager shows repository images with the same element.
  - Jamie, 2026-12-02: "fix". Built: the root tag's `width` and `height` are read from the
    file's text and nothing is parsed as a document (`image/src/preview/svg-root.ts`).
- 2026-11-28 (walk, 10.4): after a restart the disabled Commit button reads "Commit: 2 changed
  files" and its title gives no reason. Undo's and Redo's do, as the README says all three do.
  - Jamie, 2026-12-02: "fix". Built: its title and name then read "Commit is off: this page's
    server was started again".
- 2026-11-28 (walk, 5.1 to 5.3): the tasks app asks whether to update links to a moved card
  with the browser's own confirm box. Older than this stage.
  - Jamie, 2026-12-02: "let's move into a seed if one doesn't exist". None did; it is
    [the board asks about moved links in its own dialog](../../tasks/stage8/phase4/seeds/the-board-asks-about-moved-links-in-its-own-dialog.md).
- 2026-11-28 (walk, 5.3): a new card's file is named with underscores, so a card whose file has
  hyphens cannot be made again at its old path from the board; and the check-in review called
  both rows "content edited", where the card expects a move and a new file.
  - Jamie, 2026-12-02: "underscore is fine, content edited is fine for now". Closed.
- 2026-11-28 (PDF): a fraction of a PDF's download in the loading cover, which pdf.js can
  report. Offered to Jamie as a seed when he asked about progress; not ruled.
  - Jamie, 2026-12-02: "seed is fine". It is
    [how much of a PDF has arrived](../../../packages/formats/pdf/docs/tasks/unassigned/seeds/how-much-of-a-pdf-has-arrived.md).
- 2026-11-28 (walk, second run; audio and video): a file that arrives and cannot be decoded is
  reported to the host with `cause: the server answered 206`, which reads as the cause of the
  failure and is a success. The words are from the review's L6
  ([#220](https://github.com/stillpointlab/surfaces/pull/220)).
  - Jamie, 2026-12-02: "fix". Built: the cause then reads "the file arrived (the server
    answered 206) and the player cannot read it", and "the file is empty (the server answered
    416)" for a file with no first byte. A refusal reads as before.
- 2026-11-28 (walk, second run; PDF): leaving `count.pdf`, with its 10,000 page boxes, for
  another file takes 0.9 to 1.2 s, where leaving `text.pdf` takes 0.1 to 0.2 s. Not looked into;
  a busy worker is given one second to let go before it is ended (#220).
  - Jamie, 2026-12-02: "closing for hostile file is fine -- let's be sure for big files".
    Measured on the built host, three runs each, the click on another file to that file shown:
    `text.pdf` (1 page) 0.09 to 0.22 s; `pages-200.pdf` 0.11 to 0.23 s; `pages-3000.pdf` 0.12 to
    0.21 s; `count.pdf` 1.19 to 1.24 s in Chromium and 0.81 to 0.94 s in Firefox. The page is
    not held meanwhile (a 10 ms timer was at most 85 ms late). So the number of pages is not
    the cost, and an honest large file leaves as a small one does. Closed.
- 2026-11-28 (walk, second run; PDF): a script's imitation of a change of pixel ratio redrew the
  pages in 0.1 to 0.2 s by itself, and not within 6 s after the step that resizes the window;
  the media query the element listens to did not fire in a probe. Read as the imitation's own
  failing, not shown either way. A real second screen is in Jamie's validation.
  - Jamie, 2026-12-02: "close". Closed; the check is his validation's.
- 2026-12-02 (local host, from the fix for a picture beside a note): in the Edit view of a note
  the picture beside it is still a broken image. The editor draws each image from the address
  as the note wrote it, so `/pic.png` is asked for and answered 404 (run, Chromium). An `https:`
  image is asked for there as in the preview.
  - Jamie, 2026-12-02: "yes, seed is right for this". It is
    [a picture beside a note, in the editor](../../tasks/stage8/phase7/seeds/a-picture-beside-a-note-in-the-editor.md).

From Context Manager's hardening
([context-manager#1351](https://github.com/stillpointlab/context-manager/pull/1351)), which
Jamie merged in a batch and asked to go over again. Its five choices and the two things it left,
each ruled on 2026-12-02:

- A missing "no such file" is not remembered in Redis. "keep".
- Only GitHub's silence counts toward the 60 s idle limit; a paused player is never cut. "keep".
- The idle limit is a setting in the config file with no environment name. "keep".
- `WORKER_BASE_URL` unset takes the default; set to blank is refused in production. "keep".
- An image over 50 MB inside markdown shows as a broken image. "keep".
- A `HEAD`, a `416` and range clamping use the tree's size. "leave".
- The load balancer's idle timeout (120 s) was longer than the app's keep-alive (5 s). "fix".
  Built on its own, apart from the pin:
  [context-manager#1368](https://github.com/stillpointlab/context-manager/pull/1368).

Owed to Context Manager in the close's pin, written here so the pin's PR has the list:

- `rawView.ts` imports `@stillpointlab/code-format/editor`, with a test that `<code-editor>` is
  defined after `registerRawSourceEditor()`.
- `frontmatterNative.test.ts` imports the parser and serializer from
  `@stillpointlab/md-format/document`.
- The image preview moves to the bytes route (phase 5's log, "build it").
- The review's L17, L18, L20, L21 and L22, as ruled on the card. These and the image preview's
  move are built in Context Manager ahead of the pin, as a pull request of their own.
- The message of Firefox's "Error loading header viewer data" is read at the walk (phase 5's
  log).

From Jamie's validation
([card](../../tasks/stage6/phase6/tests/stage-6-validation.test.md)), its results merged on
2026-12-04, each ruled that day:

- 2026-12-03 (validation, 3; PDF): `count.pdf`'s second page looks the same as its first, "Page 1
  of 1" over a blue rectangle. The pages after it say "This page couldn't be drawn.", as far as
  the scroll bar goes. The step said the file holds one page and that every page after the first
  says it couldn't be drawn, so it is left unticked. The walk's script looked at the first page
  and the notice and no further. The cause is not looked into.
  - Looked into, 2026-12-04 (Jamie: "the first two we need to scope/understand"): the preview is
    right and the step's words were wrong. The file's one page object is named twice in its page
    tree, once under an inner node and once by the root, since pdf.js takes the count only if the
    last page it counts can be fetched (`countPdf` in `dev/make-pdfs.ts`: "holds one, reached by
    two paths"). Asked in Node, pdf.js 6.5.438 gives the same object for pages 1 and 2 and "Page
    index 2 not found" from page 3 on. What is wrong is the words "one page" in the package's
    README and on the two cards.
  - Jamie, 2026-12-04: "update the text, except leave leave the test as unchecked as a record of
    what I expected and what I saw". The README and the walk's card say the page is named twice;
    the validation's step keeps its words and stays unticked, with a note under his.
- 2026-12-03 (validation, 3; PDF): a drag over a PDF's text that passes through empty space takes
  only the letters the pointer passes over. Jamie: "I start selection on the first line and
  character ("A text ..") and then drag so the mouse is under the word "embedded" from the first
  row and in the row "Courier" -- the selection doesn't select all of the text and rows up to
  Courier". A drag that stays over the letters takes every line. The carried step, a fast drag
  that keeps a line's last letter, passes by hand.
  - Looked into, 2026-12-04: it is pdf.js's viewer's behaviour, and the preview's is the same.
    The drag was run by script in the preview and in pdf.js's own viewer component (pdfjs-dist
    6.5.438, `web/pdf_viewer.mjs`) on `text.pdf`, in Chromium 159 and Firefox 159, five paths in
    each. Every selection was the same in the two, letter for letter. Straight from the first
    letter to the empty spot in the "Courier" row took "A te" (Chromium) and "A tex" (Firefox);
    along the first line and then down took the first line less its last letter; down over the
    start of each line and then across took the three lines whole. Both keep the selection to
    the text the pointer crossed: while the mouse is down an element that cannot be selected
    covers the page under the text, and pdf.js 6.5 does no more than that in Firefox and in
    Chromium 148 or later. Doing better would be code of our own that finds the nearest line to
    the pointer and extends the selection to it.
  - Jamie, 2026-12-04: "I checked a test pdf on mozilla's demo page and verified the same drag to
    select behaviour. we can close "as designed" since that is literally how it is designed".
    Closed, with a sentence in the package's README.
- 2026-12-04 (validation, 3 and 5): two steps are not run. A window moved between two screens of
  different pixel density: "screens with different pixel density not available, we can note this
  as untested but not blocking". An iPhone, carried from phase 3: "the iPhone testing will come
  later and shouldn't block this".
  - Jamie, 2026-12-04: "the 3rd we can close". Closed. The iPhone's step stays unticked on the
    card for when he runs it.
