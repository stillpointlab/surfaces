---
created: 2026-12-20T16:53:00-07:00
tags: [local-host, feature, git]
---

# A served folder that holds several repositories

Jamie, 2026-12-20, answering the spec
[the files git ignores, shown in the tree](../specs/the-files-git-ignores-shown-in-the-tree.md):
"Just want to confirm we are considering the nested case, e.g. where I open in
~/Projects/stillpointlab/jamie and there are separate context menus for each repo contained
within".

It was not considered, and the local host has nothing for it. The host knows one served folder
and at most one repository: the one the served folder is in.

## What happens today

- **The served folder is not in a repository, and holds some.** It is walked: every file but
  `.git` and `node_modules`. No repository's ignore rules are read, and there is no Changes view,
  no marks, no commit and no review. Each repository is an ordinary folder row, and the one menu
  is the served folder's. Counted for a folder of five repositories: 10,410 files listed where
  git would list 3,971 across the five.
- **The served folder is a repository, and holds another** (a submodule, or a nested one). The
  inner one is one row with nothing under it. Its menu's writes are off, and the reason given is
  "A separate repository (a submodule or a nested one): change it there."

## What it could be, smallest first

1. **Each repository listed by its own rules.** Where the walk meets a repository, that folder's
   listing is git's. Ignored files are then left out as they are when the repository is served
   alone, and a "Show ignored files" switch has something to do. No git beyond the listing.
2. **A repository inside a repository opened**, in place of one row with nothing under it. This
   wants a folder that is read when it is opened, which the tree does not have: `GET /api/list`
   answers the whole tree at once.
3. **Git for each repository**: its own Changes, marks, commit, review and menu. This touches the
   status, the Changes view, commit, the review and the watcher, each of which assumes one
   repository. Nearer a phase than a task.

## Questions for a spec

- Which of the three is wanted, and whether the first alone is worth having.
- Where a repository's own things live: a menu on its folder row, as Jamie's words suggest, or
  the served folder's menu with a repository chosen.
- What the watcher watches, and what a listing of many repositories costs. The spike on
  [the listing on a large folder](https://github.com/stillpointlab/surfaces/pull/319) has the
  numbers for one.
- Whether `.git` is ever shown and edited. The port refuses that folder on purpose
  (`paths.ts`): a write there runs code at the next git command, and an app writes through the
  same port a person does. Jamie: "there are valid cases I want to edit files in .git".

## Since (2026-12-21)

Jamie's thinking moved from this case to the whole: git that follows the selected file, found by
walking up to a `.git`, with a menu and a Commit pill that are that repository's. It is on
[git in the local host, revisited](git-in-the-local-host-revisited.md), and this seed is one of
the things that work would answer.
