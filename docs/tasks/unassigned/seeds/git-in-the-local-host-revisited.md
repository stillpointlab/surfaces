---
created: 2026-12-21T18:10:00-07:00
tags: [local-host, feature, git, major-feature]
---

# Git in the local host, revisited

Jamie's thinking on 2026-12-21, at stage 8's close. He is still thinking, and said so; this
keeps what he said. It came from the two questions the spec
[the files git ignores, shown in the tree](../specs/the-files-git-ignores-shown-in-the-tree.md)
left with him: `.git` shown and edited, and
[a served folder that holds several repositories](a-served-folder-that-holds-several-repositories.md).

## His words

"I feel we need to revisit how git integration works in surfaces local host. Right now I believe
(assume) it is tied to the serving directory. But to make this work like I believe I want it
should probably be linked to the currently selected file in the file explorer. So things like the
Commit pill would update based on which folder we are inside, probably doing some file-system
parent walk until it finds a .git"

"I also want, in general, better git tools - like seeing what branch I am on, switching branches,
etc. Not a full git client but some reasonable range of git features."

"I think once I work on that, the hidden files will kind of come along for the ride. And I can
live with how it works for now and use other means than surface if I really need to edit files
that currently get hidden"

## What that says

- **Git follows the selected file, not the served folder.** The repository is found by walking up
  from the file chosen in the explorer until a `.git` is met. The Commit pill, and with it the
  Changes view and the marks, are then that repository's.
- **A reasonable range of git, not a client.** The branch in view, and switching branches, are
  the two he named.
- **The hidden files wait for this.** The spec for ignored files, `.git` and the folder of
  several repositories are not ruled on their own: they are expected to fall out of this work.
- **No hurry.** He can live with today's behaviour.

## What is there today

His assumption holds. The host knows one served folder and at most one repository, the one the
served folder is in, decided when the host starts (`createGit` in
`packages/hosts/local/src/server/git/repository.ts`). Looked at on 2026-12-21:

- The branch is read each time it is asked for, and the commit's review says "On <branch>". A
  commit goes on the current branch or a new one. Nothing switches branches.
- Status, the Changes view, commit, the review and the watcher each assume one repository. The
  several-repositories seed counted that as "nearer a phase than a task".
- A served folder that is not in a repository gets no git at all, though the repositories inside
  it each have one.
- `.git` is behind a guard, for a read and for a write, because an app writes through the same
  port a person does.

## For whoever picks this up

It is the size of a stage's theme, or a phase at the least: a brief first, then specs. Things a
brief would have to settle, none of them asked of Jamie yet:

- What "inside" means when nothing is selected, or when a file outside any repository is.
- Whether two repositories' changes can be seen at once, or only the selected one's.
- What switching a branch does to open files with unsaved edits, and to the undo journal.
- Which git features are in the "reasonable range" beyond the two named.
- How the guard on `.git` fits a host whose git follows the file.

## Relationship to Stage 9 Tasks card editing & PR flow (2026-12-22)

Stage 9 ([in_app_editing_and_git](../../stage9/phase1/briefs/in_app_editing_and_git.md) and
[git-pr-amendment-flow](../../stage9/phase1/spikes/git-pr-amendment-flow.md)) builds per-card
commits, PR-grouped check-in, and open-PR amendment against Context Manager while intentionally
deferring Local Runner git changes. When this local-host git work is picked up, keep the Tasks app's
git needs in mind:

- Per-card quick commits from the Tasks inline editor without sweeping unrelated local board edits.
- Branch visibility and switching so amending an agent's or existing PR's branch locally feels
  natural alongside Context Manager's PR-amendment flow.
