---
column: done
pr: 318
created: 2026-12-20T01:52:00-07:00
tags: [apps, host-contract, spike]
---

# What deleting an app does today

An investigation, from the seed [delete an app](../../../unassigned/seeds/delete-an-app.md). Jamie
wants to weigh the second-order effects before anything is built, so this writes them up and
builds nothing. Each was tried against the local host built from `5125d12`, over scratch folders,
by a Playwright driver in Chromium 159 and by the page's own routes. Firefox and Safari were not
tried: nothing here is a browser's doing.

## The short answer

- **Nothing deletes an app in one action, and one thing already does it by accident.** With an
  app's files shown, Delete… on a folder _above_ the app deletes the app with it, and the question
  it asks does not say an app is inside.
- **"The app's files" means three different sets**: the manifest alone, the files the app owns
  (its scope), and everything in its folder. The lock already takes the third: a README in an
  app's folder is refused as "belongs to" the app.
- **An app at the served root is the hard case.** It has no folder, so the lock holds its scope
  alone and a file beside it is not the app's. Whatever Delete takes in a folder, it cannot take
  the same at the root.
- **A delete of everything is one step today, and undo brings all of it back**, a picture too.
  The app comes back locked. The step is gone when the server stops.
- **The seed is out of date in one place.** It says an app with an image would be a delete that
  cannot be kept as a step. The journal now keeps such a file by link; by its own notes it asks
  first only past its bounds, for a symbolic link, or where its folder cannot keep the file.
- **Context Manager has a second thing to delete.** It keeps a record of each instance, and
  offers "Remove" on that record once the manifest is gone.

## What was tried

The fixture: the inventory from `stillpointlab/scratch` (a manifest and three zone files),
committed, with files beside it that the app does not own.

### 1. A locked app

| Asked                                    | Answer                                                                                        |
| ---------------------------------------- | --------------------------------------------------------------------------------------------- |
| The app row's menu                       | Open, "Show files…". No Delete.                                                               |
| Delete the manifest, by the page's route | Refused, `HOST_SCOPE_LOCKED`: "…belongs to Workshop assets…, whose files are locked."         |
| Delete `README.md` in the app's folder   | Refused the same way, though the app does not own it.                                         |
| The menu of a folder above the app       | Rename… and Delete… are off: "This folder holds an app's locked files. Show the files first." |

### 2. With its files shown

"Show files…" asks once ("Changes made to them skip the app's rules, and the app may report
problems until they are fixed."). After it:

| Asked                               | Answer                                                                                              |
| ----------------------------------- | --------------------------------------------------------------------------------------------------- |
| The app row's menu                  | Open, "Lock files", "New file…". Still no Delete.                                                   |
| Delete… on the manifest             | "Delete inventory.yaml?" It does not say the file is an app's manifest.                             |
| Delete… on the folder above the app | "Delete house and the 5 files in it?" Confirmed: the app and all else under `house` gone, one step. |

### 3. The manifest alone

Deleted by the page's route, with the app unlocked and its page open:

- The app is no longer found. Its row becomes an ordinary folder, with a folder's menu (Delete…
  among its entries).
- The open page stays at `#/app/inventory/inventory.yaml` and says "There is no app at this
  address."
- The zone files and everything else stay, as ordinary files.
- Git shows the manifest as a staged delete.
- One undo ("Delete inventory.yaml") brings the manifest back byte for byte, the app is found
  again and the open page shows it again. It comes back **locked**, though it was unlocked: the
  lock is the server's list of unlocked manifests, and one that is gone is forgotten.

### 4. Everything in the folder

Five files in one request, a PNG that was never committed among them:

- The folder itself goes with its last file.
- The journal holds one step, "Delete 5 files in inventory". One undo brings back all five, the
  picture included, and git shows what it showed before the delete.
- A delete addressed to the folder's own path is refused ("There is no file at…"): the route
  deletes files. The page's own folder delete names each (its step read "Delete 5 files in
  house").

### 5. An app at the served root

The same inventory with its manifest at the root, `notes.md` beside it and a stray
`rooms/notes.txt` among the zones:

- The app has no row in the tree. It is a line above the tree, its name and a menu button. That
  menu was not opened.
- Its scope is four paths: the manifest and three zone files.
- **Locked, `notes.md` and `rooms/notes.txt` can both be deleted**: at the root the lock holds
  the scope alone. The manifest is refused.
- The `rooms` folder's Rename… and Delete… are off, with the words a folder above an app has.
- Unlocked, deleting the manifest leaves the three zone files in `rooms/`, ordinary.

### 6. What cannot be undone

- **A restart.** The journal belongs to one run of the server. After the folder's delete in 2
  and a restart there was nothing to undo. A file in the last commit is still in git; one that
  was new, or changed since, is gone.
- **Past the journal's bounds**: 1,000 steps, 256 MB of text, 2 GB of files kept by link. Not
  tried here.
- **A delete by another program.** Removing the manifest outside the page made the app vanish
  from the tree and the open page inside the two seconds waited, and left nothing in the
  journal. Writing it back made the app appear again, locked.

### 7. A task project

Made through "Create a task project here…" with the form as it opens: one file, `tasks.yaml`,
and one step, "Tasks: create", which one undo takes away. So the seed's "Undo, while the app's
create is the journal's latest step" holds. A board with cards was not tried: the tasks app is
stage 8's.

### 8. Context Manager

Read, not run, in a checkout at `2a83d223` (2026-12-19); whether that is its `main` was not
checked. Its tree shows "… is gone — the … view has nothing to open" with a Remove button (armed
by one click, done by a second) for an instance whose manifest is missing. So there an app is its
files and a record, and deleting the files leaves the record to be removed by hand. Nothing else
was looked at, and nothing was changed.

## The second-order effects

For Jamie to weigh. The recommendations are the claude agent's.

1. **What Delete takes.** In a folder there are three candidates:

   | Takes              | Leaves behind                                     | Takes that is not the app's          |
   | ------------------ | ------------------------------------------------- | ------------------------------------ |
   | The manifest alone | Every zone or card, as ordinary files             | Nothing                              |
   | The scope          | A folder of strays: a README, receipts, a picture | Nothing                              |
   | The folder         | Nothing                                           | Whatever a person put beside the app |

   Recommended: **the folder, which is what the lock already calls the app's**, with the question
   saying how many of the files are not the app's own and naming the first few. One rule for
   "belongs to" in both places. The manifest alone stays what it is today, one Delete… with the
   files shown.

2. **The root.** An app at the root has no folder to take. Recommended: **its scope and nothing
   else**, since that is all the lock holds there, and the question lists the paths, because a
   person cannot see them as one folder.

3. **Undo.** It works as one step, and it is lost at a restart. A person who deletes an app and
   stops the server has lost whatever was not committed. Recommended: the question says **how
   many of the files are new or changed since the last commit**, when any are. The host already
   reads that for its Changes list.

4. **It comes back locked.** After an undo the app is locked whatever it was. That is the safe
   side, and the recommendation is to leave it.

5. **The folder above.** Today a folder's delete takes an app inside it without a word, once the
   app's files are shown. Recommended: **the folder's question names any app inside it**. This
   is small, and worth doing whether or not the rest is built.

6. **The open page.** It stays on an address with no app and says so. Recommended: leave it. An
   undo brings the page back where it was, which a move to another address would lose.

7. **Who may ask.** Recommended: **a person, from the app's row**, locked or not, since the
   question is the consent the lock stands for. Not the app's own page: an app does not know the
   files beside it. Not a new route for a program: the page's route already refuses a write to a
   locked app, and unlocking first is the "on purpose".

8. **Where it lives.** The local host needs nothing new from the app: `validateAndScope` already
   gives the scope, and the region is the host's own. Recommended: **the host's alone, with no
   change to the lifecycle contract**, until an app keeps something outside its files. Context
   Manager's delete is its own task: its goods, a check-in, and the record in 8.

9. **Words.** "Delete" for all of this. "Remove" or "Disable" for leaving the files has no use
   yet: deleting the manifest is already that.

10. **Another program.** A delete outside the page cannot be undone from it, and git is the only
    way back. Nothing to build; it is true of every file.

**Ruled 2026-12-21 (Jamie).** The recommendations stand, on one condition for 1 and 5: "a
detailed confirmation showing the user what is lost". On 3 he does not ask for undo across a
restart; the count of uncommitted files is a line of that confirmation. His words on each are on
the pool's seed, [delete an app](../../../unassigned/seeds/delete-an-app.md), with the three
steps below as a recommended order.

## If it is built

One spec, three small steps, each a pull request:

1. The folder's question names an app inside it (effect 5). Stands alone.
2. "Delete…" on an app's row, in a folder: the region, one step, the question with its counts
   (effects 1, 3, 7).
3. The same for an app at the root, by its scope (effect 2).

## Not tried

- A task project with cards, stages and a backlog. Whether a tasks template may sit outside the
  manifest's folder, and so outside what a folder's delete would take, was not looked at.
- A symbolic link or a file past the journal's bounds inside an app.
- Two apps whose regions overlap.
- The menu of an app at the root.
- Context Manager, beyond the reading in 8.
- Firefox and Safari.

## References

- `packages/hosts/local/src/server/apps/discovery.ts` (a region), `app-host.ts` (the lock),
  `src/shared/apps.ts` (`inRegion`), `src/server/journal/journal.ts` and `limits.ts`.
- `packages/apps/inventory/src/lifecycle.ts` and `packages/common/src/app.ts` (`AppLifecycle`).
- The driver and what it saw are not kept in the repository: `try.mjs`, `try2.mjs` and
  `out/observations*.json`, under `~/.cache/claude-scratch/delete-app` on the machine this ran on.
