---
column: done
pr: 309
title: 'Good editor: Ctrl-click'
tags: [feature, formats]
created: 2026-08-11T22:06:12-07:00
---

- right now while editing a good I am able to add links but not follow them
- add Ctrl-click logic like other programs that allows to follow links in addition to selecting them
  - NOTE: right now Ctrl-click seems to select prosemirror blocks, so we may need to suppress this
- hover over links should also show a tooltip for "Ctrl-click to follow" or appropriate language
- Moved from Context Manager's backlog pool, 2026-11-10.

## Built

**2026-12-20**, as one of stage 8's small backlog tasks (on the list Jamie agreed on 2026-12-19).

- **Ctrl-click follows a link in the md editor's rich view**, and ⌘-click on a Mac. The press is
  taken from ProseMirror, so no block is selected, and the caret stays where it was.
- **The editor asks the host first**, with a `link-follow` event that carries the address as the
  Markdown writes it (`packages/formats/md/src/editor/link-follow.ts`). A host that knows where
  the address leads cancels the event and goes there. Left alone, the editor opens an `http:`,
  `https:` or `mailto:` address in a tab of its own, and does nothing for any other.
- **Resting the pointer on a link** shows its title if it has one, its address, and "Ctrl-click
  to follow" ("⌘-click to follow" on a Mac). The hint is the view's own drawing: it is not in
  what is copied, and it is not read back as the link's title.
- **The local host answers for a file in the folder**: the pane goes to `#/file/<path>`, as the
  same link does from the preview, and asks first when the editor has unsaved edits.

Calls made in the build, for Jamie to confirm or change:

- The event's name, `link-follow`, and that it is the md editor's own and not part of the common
  editor contract.
- A link followed from the editor opens the file in its **preview**, as from the preview, and not
  in its editor.
- The hint's words.

Tried by script on the built host in Chromium 159 and Firefox 159, 20 checks in each: the hint;
a plain click and typing; a link beside the note, one above it, one with a scheme (one tab, no
opener) and a fragment alone; Back; no block selected after a followed link, and Ctrl-click on
plain text still selecting its block; the page's question with unsaved edits, and Cancel. The ⌘
path was tried in both with the page told it is a Mac. Safari not tried.

Known and left:

- **Context Manager** answers `link-follow` from its pin of this change
  ([context-manager#1413](https://github.com/stillpointlab/context-manager/pull/1413)): a link to a file of the good's repository, to another good or to one of the app's
  pages opens in a tab of its own, and a dead link says why.
- **No way from the keyboard.** The link box (Ctrl+K) could carry an "Open" button.
- **The raw view** is plain text and follows nothing.
- A fragment alone (`[up](#goals)`) is asked of the host and taken by no one, so nothing happens.
  The preview's own trouble with it is on the card
  [relative links in a markdown file](markdown-relative-links.md).
