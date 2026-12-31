---
created: 2026-12-21T16:30:00-07:00
tags: [local-host, code, quick-win]
---

# The local host lists once a request

Jamie, 2026-12-21, on the spike
[the local host's listing on a large folder](../../stage8/phase7/spikes/the-local-hosts-listing-on-a-large-folder.md):
"I want to do 1&2 but let's wait for now since I am draining to try and close out this stage. Put
them into a seed … at top of order since that seems like a small change with nice return which
can slot into next stage."

## What it is

The local host lists the whole served folder to answer almost anything about an app, and one
action pays for several listings of the same folder, a few milliseconds apart:

| Action                            | Listings before it answers                   | Listings after it                   |
| --------------------------------- | -------------------------------------------- | ----------------------------------- |
| A page of an app                  | 2: the instances, then the instance's files  | 0                                   |
| A write of a file outside any app | 1: the lock's check                          | 2: the watcher, then the instances  |
| An op on an app                   | 3: the instances, the files before and after | 2, begun while it was still working |
| A file written by another program |                                              | 2: the watcher, then the instances  |

In a repository one listing is 77 ms at 10,000 files and about 400 ms at 50,000, so an op on an
app takes 0.5 s and 2.0 s. Nearly all of that is listing.

## The two fixes

Neither changes an answer the host gives, so the lock is exactly as fresh as it is today. No
spec: two small pull requests.

1. **List once a request.** An op lists three times before it answers, and a page twice.
   `discover` already takes a listing handed to it, so the request makes one and hands it on. An
   op goes from three listings to one. Not measured as a change; by the spike's tables an op at
   50,000 files would be about 0.55 s, not 2.0 s.
2. **One listing after a change, not two.** The watcher lists the folder to tell the page what
   changed, and the apps' server then finds the instances again. The second can use the first's.

## What to check when it is built

- The spike's own timings, run again before and after, at 10,000 and 50,000 files.
- That nothing between an op's "before" and "after" listings relied on the second being fresh:
  the op's own write happens between them.

## Not this seed

Keeping the listing between changes needs a spec and is its own seed,
[the local host keeps its listing](../seeds/the-local-host-keeps-its-listing.md). After these two fixes it
would save each action the one listing it has left.
