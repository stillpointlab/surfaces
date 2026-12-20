---
column: todo
created: 2026-12-20T02:59:00-07:00
tags: [local-host, feature]
---

# Spec: the files git ignores, shown in the tree

_One of stage 8's small backlog tasks, on the list Jamie agreed on 2026-12-19, where it waits on
two answers of his: which kinds, and where the switch lives. From the seed
[files the tree hides, shown](../../../unassigned/seeds/files-the-tree-hides-shown.md). Not
built. It asks Jamie four things, each with the answer it recommends._

_Stage 8, phase 8 (Jamie, 2026-12-20): to be built before the stage closes, once its questions are
answered._

## High-level goal

A person turns on "Show ignored files" for the folder they are serving. The files git ignores
appear in the tree, dimmed, and can be opened, renamed and deleted like any other. A file that
was dropped into the folder and vanished from the tree (`debug.log` under `*.log`) can be seen
again.

## Related context

- The listing is git's: `git ls-files -z --cached --others --exclude-standard`
  (`gitPaths` in `packages/hosts/local/src/server/listing.ts`). Ignored files are never asked
  for.
- The host already opens a file the listing leaves out: the seed's `debug.log` "lands and
  opens, and has no row", and the drop notice asks the host whether such a file is there. So
  the tree is what is missing. Whether rename and delete take such a path was not tried.
- A nested repository is one row with nothing under it. The tree has no folder that is read
  when it is opened: `GET /api/list` answers the whole tree at once, cut at 20,000 nodes.
- The spike on [the listing on a large folder](https://github.com/stillpointlab/surfaces/pull/319)
  measured what a listing costs, and found an app's operation pays for five.
- Tried on 2026-12-20 with git 2.56 in a scratch repository: `git ls-files -z --others
--ignored --exclude-standard --directory` answers each ignored file once, and a folder that
  is ignored whole as one entry (`node_modules/`, `build/`), without walking into it. Six
  ignored files in two such folders and three loose ones came back as five entries.

## Technical requirement

- **The second listing.** With the switch on, the port also runs the command above. A loose
  ignored file is a row. A folder ignored whole is one row with nothing under it, as a nested
  repository is today. So `node_modules` costs one row and no walk.
- **Where the answer travels.** `HostListing` gains `ignored: string[]`, the paths of those rows,
  beside `nodes`. `FolderNode` is the apps' contract (`packages/common/src/app.ts`) and does not
  change, and the tree an app is given never holds an ignored file, switch or no switch.
- **The request.** `GET /api/list?ignored=1`. Without it the answer is as today, byte for byte.
- **The row.** Dimmed, with a title that says git ignores it. Its menu is the ordinary one for
  a file. For a folder ignored whole it is the one a nested repository's row has today: no
  writes from here.
- **The switch.** An entry in the served folder's own menu (the root row's "Options for the
  served folder"), checked when on. Kept in `localStorage` for that served folder, as the open
  folders are (`stored.ts`).
- **Everything else is as it is.** Changes, the marks, the commit count and the review never
  hold an ignored file: git does not report one. `.git` and the host's temporary files stay
  out whatever the switch says. The 20,000-node cut counts the ignored rows too.
- **The watcher** (`watcher.ts`) watches the folders the listing derives and passes over a
  name nothing lists, "an ignored log" among them, by its own account. So today a change to an
  ignored file tells the page nothing. With this built, the watcher's list takes in the loose
  ignored files too, whoever is looking, and a page with the switch off drops what it does not
  show. A folder ignored whole is still not watched. The cost to measure: a busy ignored log
  then makes bursts where it made none.

## Questions for Jamie

1. **Which kinds does the switch show?** Recommended: **files git ignores, and folders git
   ignores whole as one row each.** Not `.git`, not the host's temporary files. A nested
   repository stays one row. Empty folders are a different question (the listing is of files)
   and are left out of this.
2. **Where does the switch live, and is it kept?** Recommended: **the served folder's menu, kept
   for that folder between visits.** It is a property of what you are looking at, and one folder
   with a great many loose ignored files should not turn it on everywhere.
3. **Can a folder ignored whole be opened?** Recommended: **not in this task.** It needs a
   folder the tree reads when it is opened, which the tree does not have. `dist/` and
   `node_modules/` as rows that say they are there is most of the value. A second task would add
   `GET /api/list?under=<folder>` and the tree's side of it.
4. **A folder served with no repository.** Its walk leaves out `node_modules` and `.git` and
   nothing else. Recommended: **the switch is not offered there**, since nothing is ignored.

## Non-goals

- Empty folders in the tree.
- Showing what is inside a nested repository or a submodule.
- A second colour or mark in the Changes view.
- Context Manager: its tree comes from its own server.

## A file this touches that stage 8 names

The dimmed row is a rule in `packages/hosts/local/src/client/page.scss`, which stage 8's theme
spec also edits. Build it after that spec lands, or keep the rule to one new block.

## Acceptance / completion checklist

- [ ] Server tests: a loose ignored file, a folder ignored whole, a nested `.gitignore`, a
      tracked file inside an ignored folder (listed as tracked, and the folder is then not
      ignored whole), `.git/info/exclude`, and a path with a newline in its name.
- [ ] `GET /api/list` without the query is unchanged.
- [ ] An app's tree holds no ignored file with the switch on.
- [ ] The switch is kept for its folder and not for another.
- [ ] A dropped file that git ignores appears with the switch on, and its notice still says why
      it is missing with the switch off.
- [ ] A repository with a large `node_modules`: the listing's time with the switch on against
      off.
- [ ] A change to a loose ignored file reaches the page with the switch on; a log written
      every second does not make the page slow with it off.
- [ ] Chromium and Firefox. Safari: Jamie's.
