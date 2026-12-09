// Confinement: which paths the port answers, and where on disk they lead.
//
// Two checks, in order. The first reads the path alone: it must be relative, with
// `/` separators, and name no `..`, `.`, empty or NUL segment, no backslash, and
// nothing git would take for its own folder. A path that would leave the root (an
// absolute one, a `..`) is refused as outside it, `HOST_PATH_OUTSIDE_ROOT`; one
// that is only written wrong, or names git's folder, as `HOST_PATH_INVALID`. The
// second asks the disk: the real
// path of the nearest thing that exists along the path (the file, or the folder
// that would hold it) must be inside the real path of the root. A symbolic link
// that leaves the root fails the second check wherever it stands on the path, so
// it is listed and cannot be opened, written through, moved or deleted.
//
// A path a write makes a file at (a create, a move's target, a write) may not
// end in the name the host gives a file while it writes (`TEMP_NAME`), which
// the listing, the changes and the watcher pass over: such a file would be on
// disk and never shown. Reading one, deleting one and listing are as for any
// other name.

import { lstat, readlink, realpath, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { fail } from '@stillpointlab/common-format/app';

import type { Failure } from '@stillpointlab/common-format/app';

// Code points HFS+ ignores in a name, so `.g` U+200C `it` is `.git` there (git's own list).
const IGNORABLE = /[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g;

/**
 * Whether a name is, or on some file system would be, git's folder: `.git` in any
 * case, with the code points HFS+ ignores, and with the trailing dots and spaces
 * Windows drops, plus its short name `git~1`. A look-alike made of other letters
 * (a Cyrillic `і`) is a different name everywhere, and is allowed.
 */
export function isGitName(name: string): boolean {
  const folded = name
    .normalize('NFC')
    .replace(IGNORABLE, '')
    .replace(/[. ]+$/, '')
    .toLowerCase();
  return folded === '.git' || folded === 'git~1';
}

/** What the first check found: why, and whether the path would leave the root. */
interface Problem {
  why: string;
  leaves: boolean;
}

/**
 * The name a write's temporary file has: `.<name>.surfaces-tmp-` and its own
 * part, in one of two shapes. A file the port makes to put in place (a body it
 * receives, a text's new bytes) is `<tag>-<pid>-<8 hex>`, the run that made it
 * (`run.ts`), so a later run can remove one that a host stopped by force left
 * (`tempRunOf`). A file kept aside during a write (it may hold a file's earlier
 * bytes, for a person to recover), and any file of the shape before the run's
 * part, is `<16 hex>`, and is never removed but by the write that made it. The
 * listing, the changes and the watcher pass over both, and a write may not make
 * a file so named (`pathRefusal`'s `writing`).
 */
export const TEMP_NAME = /\.surfaces-tmp-(?:[0-9a-f]{16}|[0-9a-f]{8}-[1-9][0-9]*-[0-9a-f]{8})$/;

/** The shape of a file the port makes to put in place: the run that made it. */
const FRESH_NAME = /\.surfaces-tmp-([0-9a-f]{8})-([1-9][0-9]*)-[0-9a-f]{8}$/;

/**
 * The run that made the temporary file at `path` (its tag and process id), for
 * a file the port made to put in place; `null` for any other name.
 */
export function tempRunOf(path: string): { tag: string; pid: number } | null {
  const match = FRESH_NAME.exec(path);
  return match ? { tag: match[1], pid: Number(match[2]) } : null;
}

const written = (why: string): Problem => ({ why, leaves: false });
const leaving = (why: string): Problem => ({ why, leaves: true });

function problemOf(path: unknown): Problem | null {
  if (typeof path !== 'string') return written('A path must be a string.');
  if (path === '') return written('The path is empty.');
  if (path.includes('\0')) return written('The path has a NUL character.');
  if (path.includes('\\')) {
    return written('The path has a backslash; separate folders with "/".');
  }
  if (path.startsWith('/') || isAbsolute(path)) return leaving('The path is absolute.');
  for (const segment of path.split('/')) {
    if (segment === '') return written('The path has an empty segment.');
    if (segment === '..') return leaving('The path has a ".." segment.');
    if (segment === '.') return written('The path has a "." segment.');
    if (isGitName(segment)) return written("The path names git's own folder.");
  }
  return null;
}

/** The first check: what is wrong with the path as written, or `null` for nothing. */
export function pathProblem(path: unknown): string | null {
  return problemOf(path)?.why ?? null;
}

/** A refusal for a path outside the root. */
export function outsideRoot(path: string, why: string): Failure {
  return fail(
    'HOST_PATH_OUTSIDE_ROOT',
    `${JSON.stringify(path)} is outside the served folder: ${why}`
  );
}

/**
 * The first check as a refusal, or `null` for a path that passes it:
 * `HOST_PATH_OUTSIDE_ROOT` for a path that would leave the root, and
 * `HOST_PATH_INVALID` for one that stays inside and is not a path the host takes.
 * With `writing`, for a path a write makes a file at, a name of the host's
 * temporary files is `HOST_PATH_INVALID` too.
 */
export function pathRefusal(path: unknown, writing = false): Failure | null {
  const problem =
    problemOf(path) ??
    (writing && TEMP_NAME.test(path as string)
      ? written('The name is the one the host gives a file while it writes it.')
      : null);
  if (problem === null) return null;
  const shown = typeof path === 'string' ? path : String(path);
  if (problem.leaves) return outsideRoot(shown, problem.why);
  return fail('HOST_PATH_INVALID', `${JSON.stringify(shown)} is not a usable path: ${problem.why}`);
}

/**
 * Whether `path` (a real path inside the root) is in git's own folder: the first
 * check reads a path as written, and a link inside the root (`cfg.md` to
 * `.git/config`, which git checks out of a cloned repository) leads there under
 * another name.
 */
export function isInGit(root: string, path: string): boolean {
  return relative(root, path).split(sep).some(isGitName);
}

/** The refusal for a path a link takes into git's own folder. */
export function intoGit(path: string): Failure {
  return fail(
    'HOST_PATH_INVALID',
    `${JSON.stringify(path)} is not a usable path: a symbolic link on it leads into git's own folder.`
  );
}

/** Whether `path` (a real path) is the root or under it. */
export function isInside(root: string, path: string): boolean {
  return path === root || path.startsWith(root.endsWith(sep) ? root : root + sep);
}

/**
 * Where a path leads, on disk. Every path in it is real (no link left to follow)
 * except `entry`, the name itself, which a move or a delete acts on.
 */
export type Location =
  /** A link along the path, or the name itself, leads outside the root. */
  | { kind: 'outside' }
  /** A link along the path, or the name itself, leads into git's own folder. */
  | { kind: 'git' }
  /** A file: `real` is where its bytes are, `entry` the name in its real folder (maybe a link). */
  | { kind: 'file'; real: string; entry: string }
  /** Something that is not a file: a folder, a link that leads nowhere, a socket. */
  | { kind: 'other'; entry: string }
  /** Nothing there yet: `base` is the real folder that exists, `rest` the names to make under it. */
  | { kind: 'missing'; base: string; rest: string[] }
  /** Something that is not a folder stands where a folder would have to be. */
  | { kind: 'blocked'; at: string };

const MAX_LINKS = 40;

function code(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | null)?.code;
}

function isMissing(error: unknown): boolean {
  const c = code(error);
  return c === 'ENOENT' || c === 'ENOTDIR';
}

/**
 * The real path of the nearest thing along `path` (absolute) that exists, after
 * every link, including links that lead nowhere: where those would lead decides.
 * `null` when the links loop or run past `MAX_LINKS`.
 */
async function nearestReal(path: string, hops = 0): Promise<string | null> {
  if (hops > MAX_LINKS) return null;
  let at = path;
  for (;;) {
    try {
      return await realpath(at);
    } catch (error) {
      if (!isMissing(error) && code(error) !== 'ELOOP') throw error;
    }
    // `at` does not resolve: either it is not there, or it is a link that leads
    // nowhere (or loops). Follow such a link by hand; otherwise go up.
    let isLink = false;
    try {
      isLink = (await lstat(at)).isSymbolicLink();
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
    if (isLink) {
      const folder = await nearestReal(dirname(at), hops + 1);
      if (folder === null) return null;
      return nearestReal(resolve(folder, await readlink(at)), hops + 1);
    }
    const up = dirname(at);
    if (up === at) return null;
    at = up;
  }
}

/**
 * The second check, and where the path leads. `root` must be a real path, and
 * `path` must have passed `pathProblem`.
 */
export async function locate(root: string, path: string): Promise<Location> {
  const segments = path.split('/');
  const lexical = join(root, ...segments);

  // The folder that holds the name, as a real path. Every link on the way is
  // followed, so a link to a folder outside fails here wherever it stands.
  const folder = await nearestReal(dirname(lexical));
  if (folder === null || !isInside(root, folder)) return { kind: 'outside' };
  if (isInGit(root, folder)) return { kind: 'git' };

  let exists = true;
  try {
    await lstat(lexical);
  } catch (error) {
    if (!isMissing(error)) throw error;
    exists = false;
  }

  if (exists) {
    const entry = join(folder, segments[segments.length - 1]);
    const real = await nearestReal(lexical);
    if (real === null || !isInside(root, real)) return { kind: 'outside' };
    if (isInGit(root, real)) return { kind: 'git' };
    try {
      if ((await stat(real)).isFile() && real === (await realpath(lexical))) {
        return { kind: 'file', real, entry };
      }
    } catch (error) {
      if (!isMissing(error) && code(error) !== 'ELOOP') throw error;
    }
    return { kind: 'other', entry };
  }

  // Nothing at the path: find the deepest folder along it that exists.
  for (let depth = segments.length - 1; depth >= 0; depth -= 1) {
    const at = join(root, ...segments.slice(0, depth));
    let found: Awaited<ReturnType<typeof lstat>>;
    try {
      found = await lstat(at);
    } catch (error) {
      if (!isMissing(error)) throw error;
      continue;
    }
    const real = await nearestReal(at);
    if (real === null || !isInside(root, real)) return { kind: 'outside' };
    if (isInGit(root, real)) return { kind: 'git' };
    // It must itself resolve to a folder: a link that leads nowhere is in the way,
    // even when where it would lead is inside the root.
    let folderReal: string | null = null;
    try {
      const resolved = await realpath(at);
      if (found.isDirectory() || (await stat(resolved)).isDirectory()) folderReal = resolved;
    } catch (error) {
      if (!isMissing(error) && code(error) !== 'ELOOP') throw error;
    }
    if (folderReal === null) return { kind: 'blocked', at: segments.slice(0, depth).join('/') };
    return { kind: 'missing', base: folderReal, rest: segments.slice(depth) };
  }
  return { kind: 'missing', base: root, rest: segments };
}

/** Where Linux says each of the process's open files is, one link per descriptor. */
const FD_LINKS = '/proc/self/fd';

/**
 * The second check again, on a file the caller has opened at what `locate` found:
 * where the open descriptor really is, by `/proc/self/fd/<fd>`. Between `locate`
 * and the open, a name on the path may have been swapped for a symbolic link,
 * which the open follows; this finds where it led. `'unknown'` where there is no
 * `/proc/self/fd` (macOS, and Linux without `/proc`): there such a swap is not
 * caught, and the file it leads to is read, outside the root or in git's folder.
 */
export async function whereOpened(
  root: string,
  fd: number
): Promise<'inside' | 'outside' | 'git' | 'unknown'> {
  let at: string;
  try {
    at = await readlink(`${FD_LINKS}/${fd}`);
  } catch {
    const linux = await stat(FD_LINKS).then(
      (info) => info.isDirectory(),
      () => false
    );
    // With `/proc/self/fd` there and the descriptor's link not read, nothing says where it is.
    return linux ? 'outside' : 'unknown';
  }
  // A file deleted since it was opened reads as `<path> (deleted)`, still under its folder.
  if (!isInside(root, at)) return 'outside';
  return isInGit(root, at) ? 'git' : 'inside';
}
