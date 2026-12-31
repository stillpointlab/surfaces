---
created: 2026-12-20T15:56:25-07:00
tags: [dev-tooling, polish, code]
---

# A second Changes view opened at once lands on the preview

Found on 2026-12-20, walking the Changes view for the diff's shared whitespace entry
([the spec](../../stage8/phase8/specs/the-diffs-whitespace-handling-in-one-place.md)). Not caused
by that change: the host built without it does the same.

In the built local host in Firefox, with two changed files: open `#/diff/endings.txt`, wait for
the diff to be ready, and 0.3 seconds later set the address to `#/diff/space.txt`. The page ends
at `#/file/space.txt`, showing the preview, though the file is changed. With 3 seconds between the
two, the second Changes view opens as it should. Chromium opens it at 0.3 seconds too. It was the
same on each of four runs.

What is not known:

- Whether a person can reach it. The walk set the address by script. By hand the way is a click
  on another changed file's row and then its Changes switch, which is slower than 0.3 seconds.
- What loses. A Changes view "whose file stops being changed goes to the preview"
  (`packages/hosts/local/src/client/pane.ts`), so the likely reading is that the second view asked
  whether its file was changed while something of the first was still arriving, and was answered
  for the wrong moment. That is a guess: the code was not read for it.

The walk's script is `walk.mjs` in the agent's scratch folder `diff-walk`, which will not outlive
the session. Its steps are the paragraph above.
