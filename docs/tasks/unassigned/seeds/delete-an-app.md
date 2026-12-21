---
created: 2026-11-21T15:45:00-07:00
tags: [apps, host-contract, feature]
---

# Delete an app

A person cannot delete an app instance in one action. Jamie asked on 2026-11-21 whether it is
possible now; it is not, and he wants to think about the second-order effects before anything
is built, so this is a seed and not a fix.

What the local host offers today (tried by hand on 2026-11-21, against the built host):

- **Undo,** while the app's create is the journal's latest step.
- **By hand:** "Show files…" on the app's row, then Delete on each file and folder under it in
  the tree. Once the manifest is gone the folder is an ordinary folder. A new task project is
  one file; a board with stages, or an inventory with zones, is many.
- **No entry does it.** A locked app's menu is Open and "Show files…"; unlocked, it is Open,
  "Lock files" and "New file…". The app's own row has no Delete in either state.

What Context Manager offers for removing an app was not looked at for this seed. A spec would
start there.

What a spec would have to settle (the claude agent's list, not Jamie's; the second-order
effects are his to weigh):

- **What is deleted.** The manifest alone (the folder becomes ordinary and every card or zone
  file stays), or every file in the app's scope. At the served root the scope is a list of
  paths among other files, not a folder.
- **Whether it can be undone.** The journal keeps text up to its limit; an app with an image
  or a large file would be a delete that cannot be kept as a step, and asks first today.
- **Uncommitted work.** Files that are new or changed since the last commit are gone for good
  once deleted; a commit keeps the rest in git's history.
- **Who may ask.** A person from the app's row; whether an app's own page offers it; whether an
  agent may (Context Manager's MCP tools refuse a write inside an app unless asked on purpose).
- **Where it lives.** The module's lifecycle could say what an instance's files are (it already
  gives the scope), with each host doing the delete its own way: the local host as one journal
  step, Context Manager through its goods and a check-in.
- **Words.** "Delete" for the files, "Remove" or "Disable" for leaving them: the two should not
  share a word.

**Looked into on 2026-12-20**, the write-up
[what deleting an app does today](../../stage8/phase7/spikes/what-deleting-an-app-does.md): each
way was tried against the built host, and the second-order effects are listed there for Jamie,
each with a recommendation. Two things above have moved since this was written: the journal now
keeps a deleted image by link, so an app with a picture is one step that undo brings back; and
with an app's files shown, Delete… on a folder above the app deletes the app with it, unasked.
Context Manager keeps a record of each instance and offers Remove once its manifest is gone.
Nothing is built.

## Jamie's rulings (2026-12-21)

He weighed the write-up's effects one by one. What a spec starts from:

1. **What Delete takes, in a folder: the whole folder.** "sounds reasonable, but there should be
   a detailed confirmation showing the user what is lost". The confirmation is the condition.
2. **An app at the served root: its own files and nothing else**, listed. "sounds fine".
3. **Undo.** It is one step and it is lost when the server stops. No undo across a restart is
   asked for: "I'm not sure we would support that now". What the write-up recommended is a line
   in the same confirmation: how many of the files are new or changed since the last commit,
   since those are the ones git cannot bring back.
4. **It comes back locked after an undo.** "leave".
5. **A folder's delete that takes an app inside it:** the confirmation names the app. "same as
   1 - it's reasonable as long as we give a detailed confirmation".
6. **The open page stays where it is.** "leave".
7. **Who may ask: a person, from the app's row**, locked or not. "agree".
8. **Where it lives: the local host alone**, with no change to the lifecycle contract; Context
   Manager's delete is its own task. "agree".

So the centre of the build is one confirmation dialog that shows what is lost: the files, which
of them are not the app's own, which are new or changed since the last commit, and any app
inside a folder being deleted.

## A recommended order, not a commitment

Jamie: "we don't have to commit at the seed stage but fine to add as recommendation". The
write-up's three steps, each a small pull request:

1. A folder's confirmation names an app inside it. It stands alone, and it mends the one thing
   that surprises a person today.
2. "Delete…" on an app's row, in a folder: the whole folder as one step, with the detailed
   confirmation.
3. The same for an app at the root, by its own files.
