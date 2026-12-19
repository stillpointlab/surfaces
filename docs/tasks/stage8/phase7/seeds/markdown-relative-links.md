---
column: in-progress
pr: 293
created: 2026-11-14T19:40:00-07:00
tags: [formats, dev-tooling, feature, code]
---

# Relative links in a markdown file

In the local host a relative link or image in a markdown file resolves against `/` and is not
found (stage 4 follow-ups, host-page). Context Manager rewrites them for its own pages. The local
host could rewrite a link to `#/file/<path>` and an image to the URL its client gives
(`urlFor`).

What a spec would have to settle (the claude agent's list, not Jamie's):

- where the rewrite lives: in the host, as it is in Context Manager, or in the md format with
  the host supplying the two functions;
- a link to a file in an app's locked files, which opens in its preview;
- remote images, which the local host's content security policy blocks today.

## Built

**Pictures, 2026-12-02** ([#223](https://github.com/stillpointlab/surfaces/pull/223)): a picture
beside a note shows in its preview. Remote images were ruled on at stage 6's close: an `https:`
image loads, with no referrer.

**Links, 2026-12-19**, as one of stage 8's small backlog tasks (Jamie's pick): a link to a file in
the served folder is pointed at `#/file/<path>` once the preview has rendered
(`packages/hosts/local/src/client/note-links.ts`), so following it opens the file in the page and
Back returns to the note. The rewrite lives in the host, as the pictures' does. A link to a file
in an app's locked files opens in its preview, as any `#/file/` address does.

Tried by script on the built host in Chromium and Firefox: a link beside the note, below it, above
it, from the served folder and to a `.ts` file each open the file in its own format; a link back
returns; a link to another site opens a tab of its own and leaves the note open.

Known and left:

- A fragment after a path (`plan.md#goals`) is dropped. The preview's headings have no ids to
  scroll to, and the page's fragment is the file's address.
- A fragment alone (`[up](#goals)`) is left as written, as before. Followed, it is an address the
  page does not know, and the pane closes. Older than this task.
- A link that climbs out of the served folder is left as written and opens a tab at an address
  the host does not serve. Older than this task.
- The md editor's own view of a link is not changed: Ctrl-click to follow one there is the seed
  [good editor: Ctrl-click](../../../unassigned/seeds/good-editor-ctrl-click.md).
