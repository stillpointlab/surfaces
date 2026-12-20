---
column: todo
blocked: Jamie's answers to the five questions under "Questions for Jamie"
created: 2026-12-19T23:40:00-07:00
tags: [dev-tooling, feature, code]
---

# Spec: revert a changed file in the local host

_One of stage 8's backlog tasks, third in the order Jamie agreed on 2026-12-19. From the seed
[revert a changed file](../seeds/revert-a-changed-file.md) (Jamie, 2026-11-14: "a
modified file needs a revert option, for example in the row's right-click menu"). Nothing is
built yet: the five questions below are Jamie's, each with the answer this spec recommends and
is written to. A different answer changes the text under it, and the build waits for them._

_Back in the pool on 2026-12-20 (Jamie): not built in stage 8. Its questions are still open._

## High-level goal

In the local host, a file that differs from the last commit can be put back as the commit has
it, from its row's menu and from its Changes view. The host asks first, and Undo takes the revert
back.

## Questions for Jamie

1. **A moved file.** Recommended: the whole change goes back. The file returns to its old path
   with the text the last commit has, so the move and any edit since are both undone and the row
   is unmarked. Keeping the move and dropping only the edit is not offered: a person who wants
   that reverts and renames again. When another file has taken the old path, the revert is
   refused and names it.
2. **A deleted file.** Recommended: not in the first build. A deleted file has no row to hold a
   menu, and a row for a file that is not on disk is a change to the tree with its own questions
   (where it sorts, what opening it shows). A delete the host made is already taken back by Undo.
   What is left is a file deleted outside the host, or deleted before the server was started
   again, and for that the seed stays in the pool with this slice named. If you want it in the
   first build, the smallest place is an entry on the folder's menu, "Restore deleted files…",
   that lists the folder's deleted files with a check beside each.
3. **Is a revert a step Undo can take back?** Recommended: yes. A revert discards work that is
   nowhere else, which is what the journal is for, and "Undo: Revert notes.md" reads as it
   should. It is asked about first all the same, as a delete is. A file the journal cannot keep
   is reverted only after the question the explorer already asks ("this cannot be undone"), which
   in the first step is every file that is not text: see question 5.
4. **A folder's row.** Recommended: no entry in the first build. Reverting everything under a
   folder is many files lost on one click, and the commit dialog is the place that already lists
   them. A `new` file has no entry either: it has nothing to go back to, and Delete is its revert.
5. **A picture.** Recommended: a changed picture can be reverted, and in the build's first step
   the host says before it does that the revert cannot be undone. The journal does not keep a
   write of bytes today ("undo of an editor's save of bytes is not the journal's"). The second
   step has it keep the replaced file by link, as it keeps a deleted picture, so the revert of a
   picture is a step too. Say if the second step should wait.

## Related context

- Stage 4's [git spec](../../stage4/phase3/specs/git-in-the-host.md) lists "discard a change"
  among its non-goals. It built the statuses, the Changes view and `GET /api/base`.
- Stage 5's [undo journal](../../stage5/phase5/specs/undo-journal.md) lists "returning a file
  to the last commit" among its non-goals and names the seed. It built the steps, the index kept
  with a delete, and the question for a step that cannot be kept.
- Main files: `packages/hosts/local/src/server/git/` (a new `revert.ts`, `repository.ts`),
  `server/host.ts` (the route), `server/journal/journal.ts` (the index kept with a revert, and in
  the second step a kept bytes write), `client/file-ops/file-ops.ts` and `client/words.ts` (the
  entry and the question), `client/pane.ts` (the Changes view's button), `client/host-client.ts`.
- Nothing here touches `packages/common`'s port contract, a format, an app or Context Manager.
  The revert is git's, so it lives beside the host's other git code.

## Technical requirement

### What a revert writes

`POST /api/revert` with `{ path }`. Under the port's write lock, the server reads the path's
status again and answers by it:

| Status                    | What is written                                         |
| ------------------------- | ------------------------------------------------------- |
| `changed`                 | a `write` of the file's content at `HEAD`               |
| `moved`                   | a `move` back to `from`, carrying the content at `HEAD` |
| `new`, or not changed     | nothing: `HOST_NOT_CHANGED`                             |
| `deleted`                 | nothing: `HOST_NOT_CHANGED` (question 2)                |
| in conflict (unmerged)    | nothing: `HOST_PATH_CONFLICTED`                         |
| a merge, rebase under way | nothing: `HOST_GIT_IN_PROGRESS`, as a commit is refused |

- **The write is one journal step,** labelled "Revert notes.md" and made as the explorer's writes
  are, through `journal.port` with `unkept: 'refuse'`. The journal reads the old text for the
  inverse and sends the write at the version it read, so a file that changes between the read and
  the write refuses the step rather than losing a version nobody saw.
- **The content at `HEAD` is read as `base()` reads it** (`ls-tree`, then `cat-file`), so its
  size is known first and no filter runs. A file that is text is written as text. One that is not
  (a picture, a file over the text limit) is written as bytes.
- **The permission bits come back too.** A file whose only change is its executable bit is
  `changed`. After the write the server sets the mode `HEAD` has (`JournalFiles.setMode`), and
  the step keeps the mode it had for undo, which widens the step's `modes` field from the files it
  deleted to the files it wrote.
- **The index is set to `HEAD`'s entry** for the path, with the command staging uses
  (`git update-index -z --index-info`): for a moved file, `HEAD`'s entry at the old path and none
  at the new one. Without this a file with a staged edit still reads as changed after its text
  is back. The step keeps the entries it replaced, and undo puts them back, so a staged edit is
  staged again. This widens the step's `index` field from "what its deletes removed" to "what it
  replaced".
- **Refused, with a new code `HOST_CANNOT_REVERT` (409) and the reason in words:**
  - the file at `HEAD` is a symbolic link or a submodule;
  - a filter is set for the path (`git check-attr filter`: Git LFS and the like), since the blob
    is not what belongs on disk;
  - a moved file that is not text and whose content also changed: a `move` carries text or
    nothing, so there is no one change for it. The words say to rename it back and then revert;
  - a moved file's old path is taken (the port's own `HOST_PATH_EXISTS`, passed on).
- **The answer** is the shape undo's has, `{ label, moved: [{ from, path }], deleted: [] }`, so
  the page's open file follows it the same way.

### A file the journal cannot keep

The route takes the explorer's second argument, a write the person agreed cannot be undone.
Without it, a step that cannot be kept is refused with `HOST_CANNOT_UNDO` and its reason, and
the page asks, in words after the delete's ("An image or a large file cannot be kept, so this
revert cannot be undone. Revert anyway?"). In the first step that is every file written as bytes.
A write with no step empties the journal, as it does today.

The second step: the journal keeps a bytes `write` when it is asked to. Before the write the
folder keeps the file by link (`JournalKeep.keep`), and after it keeps the new one for redo; the
inverse is a bytes `write` of what was kept. Only the revert asks for this. An editor's save of
bytes stays outside the journal, as now.

### In the page

- **The row's menu** gains **Revert…** between Rename… and Delete…, on a file whose mark is
  `changed` or `moved`. No entry on any other row.
- **The Changes view** gains a **Revert…** button beside its whitespace control, since that is
  where a person is looking at what would be lost.
- **The question,** in the explorer's dialog, with Revert and Cancel:
  - changed: "Revert notes.md to the last commit? Your changes to it are discarded."
  - moved: "Revert notes/new.md? It goes back to notes/old.md as the last commit has it."
  - with unsaved edits in the open file, one more line: "Its unsaved edits are discarded too."
- **The open file follows the revert** through `FilePane.followWrite`, as it follows an undo: its
  unsaved edits are dropped, it shows the reverted text, a moved file's address becomes the old
  path, and no banner shows. A Changes view on a file that is no longer changed asks for the
  preview, as it does today.
- **Undo and Redo** show the step by its label. Nothing else is new: the marks, the commit
  button's count and the list follow the events the page already handles.
- `HostClient` gains `revert(path, options?)`.

## Clarifications

- **Why not `git restore`.** `git restore --source=HEAD --staged --worktree -- <paths>` does the
  whole of it for every status (tried, below), and is not used: it runs outside the journal, so
  nothing could be undone, and it has no check that the file is still the one the journal read.
- **Line endings under `core.autocrlf`.** The file is written with the blob's endings, where a
  checkout would convert them. With the index entry set, git reports the file as unchanged
  (tried, below). The next checkout that touches the file converts it.
- **A file an app has locked** follows the rule Rename and Delete follow on that row.
- **A file in a submodule or a nested repository** has no mark here, so it has no entry.
- **A commit does not clear the step,** as with any step: undoing a revert after a commit makes
  an uncommitted change again.
- **A revert is not a commit.** `git revert` makes a commit that undoes another. This is what
  git calls restoring a file. The page says "Revert" because that is the word Jamie used, and
  what other editors call it.

## Non-goals

- A deleted file (question 2), a folder, and a `new` file (question 4).
- Reverting part of a file: one change among several.
- Going back to any commit but the last.
- Staging and unstaging by hand, still outside the host.
- Anything in Context Manager.

## What was tried

In a scratch repository, git 2.56.1 on Fedora 44, 2026-12-19, on a file with a staged edit and an
unstaged one, a file moved as the host stages a move and then edited, a file deleted as the host
stages a delete, a file whose executable bit was set, and a changed file that is not text:

- `git restore --source=HEAD --staged --worktree` on each left `git status` clean. On an
  untracked file it exits 1 ("did not match any file(s) known to git").
- The way this spec builds it: the files written from `git cat-file blob HEAD:<path>`, then
  `git ls-tree -z HEAD -- <paths>` piped to `git update-index -z --index-info`, with a zero entry
  for a moved file's new path. `git status` was clean. Putting the files back and the entries
  `git ls-files -s` had read before left `git status` reading exactly as it had: `MM` for the
  twice-edited file, `RM` for the moved one, `D.` for the deleted one.
- Under `core.autocrlf true`, a file written with the blob's LF endings read as changed until its
  index entry was set, and as unchanged after.
- `git check-attr -z filter -- <path>` answers `lfs` for a path an attribute gives a filter, and
  `unspecified` for one without.

Not tried: the journal and the port with these writes (the build's tests), Windows, and a
repository with Git LFS installed.

## Acceptance / completion checklist

- [ ] A changed file's revert leaves its text, its permission bits and `git status` as the last
      commit has them, with a staged edit of the person's own among the cases.
- [ ] A moved file's revert puts it back at its old path with its old text, and `git status`
      shows no rename.
- [ ] Undo after each leaves the file, its mode and `git status` exactly as before the revert,
      and Redo reverts again.
- [ ] Every refusal in the table writes nothing, and so does a file that changed on disk between
      the journal's read and its write.
- [ ] A file that is not text is reverted after the "cannot be undone" question (step 1), and as
      a step Undo takes back (step 2).
- [ ] The open file with unsaved edits: the question says they are discarded, and after the
      revert the pane shows the reverted text with no banner.
- [ ] The entry shows only on a `changed` or `moved` file's row, and the button only in a Changes
      view.
- [ ] By hand in the built host, Chromium and Firefox, light and dark: revert a changed file
      from the menu and from the Changes view, revert a moved file, undo and redo each.

## Implementation plan

1. The server: `git/revert.ts` (what to write for a status, pure and tested without a
   repository), the route, the index kept in the step, the refusals; tests against a scratch
   repository as `repository.test.ts` has them.
2. The page: the entry, the button, the question, the client call; and by hand.
3. The journal's kept bytes write, and the picture's revert as a step.

One pull request for 1 and 2 together, since neither is of use alone, and one for 3.
