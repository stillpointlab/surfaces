---
created: 2026-11-28T17:00:00-07:00
tags: [apps, host-contract]
---

# A swapped link where there is no `/proc`

The local host finds where a path really is, checks that it is inside the served folder, and
then opens it. Between the check and the open, a name on the path can be swapped for a symbolic
link, and the open follows it: a read of a file outside the folder. It needs the run's secret and
a hand in the folder, which is the sandboxed agent of the token's spec. The stage 6 release
review found it (L10); it is older than that stage.

On Linux it is closed for the two reads that open a file
([#218](https://github.com/stillpointlab/surfaces/pull/218)): after the open, where the
descriptor really is gets read from `/proc/self/fd`, and a file outside is refused. Where there
is no `/proc/self/fd`, macOS first, the reads are as they were, and the code says so.

Jamie, 2026-11-28: "we can fix for linux, but it seems like an unlikely edge case so if we seed
for macos it should be low". So this is low, and it waits for the local host to be run on a Mac
at all.

## What it would take

- On macOS, `fcntl(fd, F_GETPATH)` says where an open file is. Node does not offer it, so it is
  a small native piece, or a different shape: open each folder of the path in turn without
  following links (`O_NOFOLLOW`, `openat`), which Node does not offer either.
- Two more places have the same gap on every platform, found by the build of #218 and left: the
  version check before a save reads a located path by name, and a write renames its temporary
  file into a located folder. They are in the stage's log.
