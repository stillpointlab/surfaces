---
column: todo
blocked: the work on the seed "git in the local host, revisited" (Jamie, 2026-12-21)
created: 2026-12-20T02:59:00-07:00
tags: [local-host, feature]
---

# Spec: the files git ignores, shown in the tree

_From the seed [files the tree hides, shown](../seeds/files-the-tree-hides-shown.md). Written in
stage 8's backlog batch, and for a day in stage 8's phase 8. Not built._

_Back in the pool on 2026-12-20 (Jamie): his answers to its four questions opened two larger
ones, `.git` and a served folder that holds several repositories, and he wants time to think.
"Where this stands" has what was said and found. The text below it is as first written, and
parts of it will change with his ruling._

## Parked behind a larger piece (2026-12-21)

Jamie is still thinking, and the two decisions below are not ruled. His thought at stage 8's
close: git in the local host should follow the selected file, not the served folder, with a
reasonable range of git tools, and "once I work on that, the hidden files will kind of come along
for the ride. And I can live with how it works for now". His words are on the seed
[git in the local host, revisited](../seeds/git-in-the-local-host-revisited.md). This spec waits
for that work and is likely to be rewritten by it.

## Where this stands (2026-12-20)

### Jamie's answers

1. **Which kinds the switch shows:** "I think we should show all? not sure why to hide, there
   are valid cases I want to edit files in .git".
2. **Where the switch lives:** "recommendation fine". The served folder's menu, kept for that
   folder.
3. **A folder ignored whole:** he asked whether the question was about a live update when a
   file or folder is added to `.gitignore`. It was not: it is whether `node_modules/` or `dist/`,
   shown as one row, can be opened to see what is inside.
4. **A folder with no repository:** "do we hide dotfiles by default or just .gitignore? If the
   latter then we don't have to show the toggle for non git directories." It is the latter:
   only what git ignores is left out, and `.git` itself. `.gitignore`, `.github/` and a `.env`
   git does not ignore all have rows.

And one thing of his own: "Just want to confirm we are considering the nested case, e.g. where
I open in ~/Projects/stillpointlab/jamie and there are separate context menus for each repo
contained within".

### What was found, answering him

- **`.git` is behind a guard, on purpose.** The port refuses every path with a segment that is
  git's own folder (`isGitName` and `pathProblem` in `packages/hosts/local/src/server/paths.ts`),
  for a read and for a write, and a symbolic link that leads there too. A write to `.git/hooks`
  or `.git/config` runs code at the next git command, and an app writes through the same port a
  person does. Editing in `.git` means lifting the guard for the person and not for an app.
  Whether the port can tell the two apart was not checked.
- **A `.git` row that cannot be opened is no use for editing**, so `.git` also needs the folder
  that is read when it is opened (question 3's second task).
- **The nested case is not handled, and there are no menus for each repository.** The host knows
  one served folder and at most one repository, the one the served folder is in (`createGit` in
  `git/repository.ts`, `list` in `port.ts`). A served folder that is not in a repository is
  walked (`walkPaths`): every file but `.git` and `node_modules`, no ignore rules, no Changes, no
  marks, no commit. Counted on 2026-12-20 for a folder of five repositories: the walk lists
  10,410 files where git would list 3,971 across the five, so 6,439 rows are files git ignores.
  The other way round, a repository inside a served repository is one row with nothing under it.
- **A live update when `.gitignore` changes** should happen, by the code's account: `.gitignore`
  is a listed file and the watcher follows listed files. Not tried. It belongs on the checklist.

### What was suggested, and not ruled on

Three pull requests, in this order:

1. A served folder that holds repositories lists each one by its own git rules, so ignored files
   are left out there too and the switch has something to do.
2. The switch as written below, showing everything git ignores. One switch on the served
   folder, for every repository in it.
3. Folders that are read when they are opened, so `node_modules/`, `dist/` and a repository
   inside a repository can be opened.

And two things kept out: `.git` shown and editable, as a spec of its own after the third; and git
for each repository in a served folder (Changes, marks, commit and a menu each), which is nearer
a phase than a task. Both are in the seed
[a served folder that holds several repositories](../seeds/a-served-folder-that-holds-several-repositories.md)
or named there.

### The two decisions, Jamie's

1. Is `.git` a spec of its own after the three above, or part of this one?
2. For the nested case, is listing each repository by its own rules enough for now, with git for
   each repository kept as a seed?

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
