// What tells this run of the host from another that shares a folder with it: its
// process id, and a tag of the machine and the process namespace it runs in. A
// run's folder of kept files (`port.ts`, `journal-<tag>-<pid>-<random>`) and the
// files a write makes to put in place in the served folder (`paths.ts`,
// `TEMP_NAME`) carry both, so a later run can remove what a run that is over
// left, and nothing else.
//
// A process id says whether a run is over only in the namespace that gave it: a
// host in a container with the home folder mounted, or under `unshare`, or on
// another machine over a shared home folder, finds no process for a running
// host's id. So the tag is a hash of the machine's name, its `/etc/machine-id`
// (two machines may share a name), and, on Linux, the process namespace
// (`readlink /proc/self/ns/pid`); elsewhere the name alone. A run with another
// tag is never judged over, whatever its id. A tag that differs from this run's
// for any other reason (the machine renamed since) leaves the folder too: what
// cannot be placed is left, never removed.

import { createHash } from 'node:crypto';
import { readFileSync, readlinkSync } from 'node:fs';
import { hostname } from 'node:os';

let tag: string | null = null;

/** This run's tag: eight hex digits of the machine and process namespace, read once. */
export function runTag(): string {
  if (tag === null) {
    const parts = [hostname()];
    for (const read of [
      () => readFileSync('/etc/machine-id', 'utf8').trim(),
      () => readlinkSync('/proc/self/ns/pid'),
    ]) {
      try {
        parts.push(read());
      } catch {
        // Not Linux, or not this file: the parts there are.
        parts.push('');
      }
    }
    tag = createHash('sha256').update(parts.join('\0')).digest('hex').slice(0, 8);
  }
  return tag;
}

/** The name part that says which run made something: `<tag>-<process id>`. */
export function runName(): string {
  return `${runTag()}-${process.pid}`;
}

/**
 * Whether the run that `tag` and `pid` name is over: one of this machine and
 * process namespace, not this process, whose process is not running. A run of
 * another tag is not known to be over, and is not.
 */
export function runIsOver(runsTag: string, pid: number): boolean {
  return runsTag === runTag() && pid !== process.pid && !running(pid);
}

/** Whether a process is running: one that exists, whoever's it is. */
function running(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException | null)?.code === 'EPERM';
  }
}
