---
column: done
pr: 319
created: 2026-12-20T01:59:00-07:00
tags: [apps, host-contract, spike]
---

# The local host's listing on a large folder

A spike, from the seed
[the local host keeps its listing between changes](../../../unassigned/seeds/the-local-host-keeps-its-listing.md),
which asked for numbers before a spec: `list` and discovery on a folder of 10,000 and 50,000
files, in and out of a repository. It wrote no product code. A scratch script made the folders,
started the built host (`5125d12`) in its own process, and timed the host's own routes.

## The short answer

- **A listing costs what the seed guessed.** In a repository, 77 ms at 10,000 files and about
  400 ms at 50,000. Outside one, 23 ms and 117 ms.
- **One action pays for several.** A page of an app lists twice. A write lists once before it
  answers and sets off two more after. An op on an app lists three times itself, and the two it
  sets off begin while it is still working: five.
- **So an app's op takes 0.5 s at 10,000 files and 2.0 s at 50,000, in a repository.** With the
  listing kept, the same op takes 76 ms and 147 ms. Nearly all of the time is listing.
- **In a repository, most of a listing is not git.** At 50,000 files git answers in 25 ms. The
  host then asks the file system about each file, which takes ten times as long.
- **Three of the five listings can go with no risk to the lock**, by listing once a request.
  Keeping the listing between changes, which is what the seed asks, is the larger gain and the
  one that needs a spec.

## How it was measured

- **The folders:** files of 25 bytes, a hundred to a folder, the folders ten to a group; one
  inventory (the fixture in `stillpointlab/scratch`) and a `notes.md` at the top. Made once
  each, at 1,000, 10,000 and 50,000 files, as a git repository with everything committed and as
  a plain folder.
- **The host:** `createHost` from the built package, in the script's own process, each route
  asked through the host's `fetch` with no network between. The port's `list` was wrapped to
  count each call and time it, whoever asked.
- **The figures:** the middle of nine runs after one that is not counted, in milliseconds.
- **The machine:** an i9-9900K, an NVMe disk with btrfs, Linux 7.3, Node 24.21, git 2.56. The
  files were in the system's cache. Two browser walks were running beside it, on a machine of
  sixteen threads.

## Findings

### 1. What a listing costs

|                                 | 1,000 files | 10,000 | 50,000 |
| ------------------------------- | ----------- | ------ | ------ |
| `list`, in a repository         | 10          | 77     | 434    |
| `list`, a plain folder          | 3           | 23     | 117    |
| Discovery, in a repository      | 12          | 82     | 402    |
| Discovery, a plain folder       | 5           | 29     | 128    |
| The host ready, in a repository | 55          | 210    | 870    |
| The host ready, a plain folder  | 37          | 89     | 324    |

Discovery is one listing and a few milliseconds for its one manifest. With twenty inventories in
the 10,000-file repository it was 124 ms against 82: about 2 ms a manifest, each of which reads
its file and looks through the whole listing.

`GET /api/list` gives the page at most 20,000 entries and says the list was cut. Discovery reads
all of them: 50,558 here.

### 2. Who lists, and how often

Each action alone, after a quiet two and a half seconds, in the 10,000-file repository:

| Action                            | Listings before it answers                   | Listings after                      |
| --------------------------------- | -------------------------------------------- | ----------------------------------- |
| A page of an app                  | 2: the instances, then the instance's files  | 0                                   |
| A write of a file outside any app | 1: the lock's check                          | 2: the watcher, then the instances  |
| An op on an app                   | 3: the instances, the files before and after | 2, begun while it was still working |
| A file written by another program |                                              | 2: the watcher, then the instances  |

- After any change, the watcher lists the folder to tell the page what changed, and the apps'
  server then finds the instances again to tell it whether the apps did. These two run one after
  the other, a tenth of a second after the change.
- At 1,000 files a write or an op answers before those two begin. At 10,000 files an op is
  still running when the first starts, at 50,000 when both do, and the listings slow each other: at 50,000 files two that
  overlapped took 716 and 661 ms where one alone takes 380.

### 3. What an action costs, and what is left when no listing is paid

In a repository. "Kept" is the same run with one listing handed back to every caller, which is a
floor and not a design: nothing dropped it.

| Action                            | 10,000 files | Kept | 50,000 files | Kept |
| --------------------------------- | ------------ | ---- | ------------ | ---- |
| `GET /api/apps`                   | 82           | 5    | 402          | 15   |
| A page of an inventory            | 197          | 39   | 833          | 78   |
| A write of a new small file       | 229          | 6    | 1,190        | 16   |
| An op on an inventory, add a zone | 478          | 76   | 2,003        | 147  |
| Undo                              | 27           | 7    | 38           | 14   |

- The writes and the ops were run back to back, so each also waited behind the two listings the
  one before it set off. A write alone at 10,000 files answered in 135 ms.
- In a plain folder of 50,000 files the op took 538 ms, and 70 with the listing kept.
- Undo lists nothing, and reading a file lists nothing.

### 4. Where a repository's listing goes

The port asks git for the names, then asks the file system about each one, 256 at a time, to
tell a file from a folder and to leave out a file that is gone.

|                                          | 10,000 files | 50,000 |
| ---------------------------------------- | ------------ | ------ |
| `git ls-files`, the port's own arguments | 6            | 25     |
| One `lstat` a name, 256 at once          | 49           | 255    |
| One `lstat` a name, one after another    | 25           | 118    |
| `git ls-files --deleted`                 | 12           | 54     |
| The whole `list`                         | 77           | 434    |

- Git is under a tenth of the listing. The per-file question is more than half.
- Asked one after another and blocking, the same questions take half as long as asked 256 at
  once. Blocking is no answer in a server, but it shows the cost is in the asking and not the
  disk.
- Git can say itself which tracked files are gone (`--deleted`), in a fifth of the time. Whether
  git's own answers cover everything the per-file question is there for (a submodule, a nested
  repository, a path that became a folder) was not worked through.

## Recommendation

A spec, in this order. The first two change no answer the host gives, so the lock is exactly as
fresh as it is today.

1. **List once a request.** An op lists three times before it answers and a page twice, each for
   the same folder a few milliseconds apart. `discover` already takes a listing handed to it.
   One listing a request takes an op from three to one. Not measured as a change; by the tables
   above an op at 50,000 files would be about 0.55 s (0.15 s and one listing of 0.4 s), not
   2.0 s.
2. **One listing after a change, not two.** The watcher's listing and the instances' are the
   same folder a moment apart. The second can use the first's.
3. **Keep the listing between changes**, in the port, dropped by each of the host's own writes
   and by the watcher. This is the seed's question, and its cautions stand: a kept answer older
   than a manifest that just appeared weakens the lock, and a change from outside has the
   watcher's delay whatever is done. After 1 and 2 it is worth less than it looks today: it
   would save each action the one listing it has left.
4. **A cheaper listing in a repository**, apart from the rest: let git say what is gone, and ask
   the file system only where git cannot answer. Worth a small spike of its own first, on the
   cases in finding 4.

For Jamie to rule: whether 1 and 2 go ahead as plain fixes with no spec, since they change no
behaviour, and 3 waits until a folder this large is someone's real one.

**Ruled 2026-12-21 (Jamie):** yes to 1 and 2, as plain fixes, in the next stage and not this
one: "I am draining to try and close out this stage". They are a seed at the top of the pool,
[the local host lists once a request](../../../unassigned/tweaks/the-local-host-lists-once-a-request.md).
Step 3 stays apart, "since it requires spec", on
[the local host keeps its listing](../../../unassigned/seeds/the-local-host-keeps-its-listing.md),
with step 4.

## Not measured

- A cold cache, a spinning disk, a network folder, a Mac or Windows.
- A repository with a large ignored folder (`node_modules`), or with many untracked files.
- The tasks app, whose discovery looks through the listing for boards and cards.
- The page: what the tree does with 20,000 rows was not looked at.
- Files of a real size. Listing does not read them, so it should not matter, and it was not
  tried.
- Past the plain folder's limit of 100,000 files.

## References

- `packages/hosts/local/src/server/listing.ts` (`gitPaths`, `walkPaths`), `port.ts` (`list`),
  `apps/app-host.ts` (`instances`, `checkWrite`, `findAgainSoon`), `apps/discovery.ts`,
  `limits.ts` (`LIST_LIMIT`, `WALK_LIMIT`).
- The scripts and their results are not kept in the repository: `measure.mjs`, `who.mjs`,
  `lstat.mjs` and `result-*.json`, under `~/.cache/claude-scratch/listing-spike` on the machine
  this ran on.
