---
created: 2026-12-08T14:40:00-07:00
tags: [local-host, feature]
---

# Files the tree hides, shown

A person can ask the local host's tree to show the files it normally leaves out, and tell them
from the rest. Jamie, 2026-12-08, on the stage 7
[release review](../../stage7/phase5/reviews/stage-7-release-review.md)'s L15: "let's build, but
also have a seed for "show hidden files" feature so we can see things normally hidden".

## Where it came from

A file brought into a repository that ignores its name (`debug.log` under `*.log`) lands and
opens, and has no row in the tree. The review's fix is a line in the notice that says git
ignores it. That tells a person why the row is missing. It does not let them see the file
again, rename it or delete it from the page.

## What the tree leaves out today

- **Files git ignores,** in a folder that is a repository: the listing is git's own, of tracked
  and untracked files, with `--exclude-standard`.
- **What is inside a nested repository or a submodule:** each is one folder with nothing under
  it.
- **Git's own folder,** `.git`.
- **The host's temporary files,** `.<name>.surfaces-tmp-…`, while a write is on its way.
- **An empty folder:** the listing is of files, and folders come from their paths.

## Questions for a spec

- Which of these a switch shows. Ignored files are the case here. `.git` and the host's
  temporary files are left out for safety, and may stay out whatever the switch says.
- How a shown file is told from the rest (dimmed, as editors do), and whether it can be
  edited, renamed and deleted as any other.
- The cost: `node_modules` and a build's output are ignored files, and may be tens of
  thousands. The listing walks nothing git does not list today.
- Where the switch lives, whether it is kept between visits, and whether the Changes view and
  the Commit count stay as they are (an ignored file is no change).
- A folder with no repository lists every file already: what the switch means there.

A spec was written on 2026-12-20, not built:
[the files git ignores, shown in the tree](../specs/the-files-git-ignores-shown-in-the-tree.md).
It answers the questions above with ignored files and whole ignored folders as one row each and a
switch in the served folder's menu. Jamie's answers the same day opened two larger questions:
he would show `.git` too, to edit in it, and the port refuses that folder on purpose; and a served
folder that holds several repositories has no git at all today. He wants time to think, so the
spec is in the pool beside this seed, with what was said and found at its top. The second
question has a seed of its own:
[a served folder that holds several repositories](a-served-folder-that-holds-several-repositories.md).
