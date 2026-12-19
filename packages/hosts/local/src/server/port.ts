// The storage port over a folder on disk: the only module besides the watcher,
// git's and the `bin` that touches `node:fs` or runs a program.
//
// In a git repository, `put` stages its own moves and deletes once they are
// written (`git/stage.ts`), and `status()` is git's (`git/repository.ts`). A
// staging that fails leaves the write standing: `put` still succeeds, and warns.
// `index` is what the journal needs of git's index, to put back the entries an
// undone delete removed.
// `commit` is git's commit of chosen paths, run under the same write lock as
// `put`, so a `put` arriving during a commit waits for it, and the reverse.
//
// `put` is all or nothing, in three steps under one lock (two `put`s run one after
// the other, so the second checks its bases against what the first wrote):
//
// 1. Check every change against the disk without writing: paths, bases, what
//    exists. One refusal refuses the call.
// 2. Write each change so that it can be taken back: a new file is placed under
//    its name only if the name is free; a file that is replaced or removed is kept
//    under a temporary name beside it until the end.
// 3. When every change is written, drop the kept files and the folders the moves
//    and deletes left empty. When one fails (a full disk, a folder that cannot be
//    written), take back the ones written, newest first, and answer
//    `HOST_WRITE_FAILED`.
//
// A bytes change (`bytes` in place of `content`) is in a temporary file beside
// its target before the lock is taken, so under the lock it is a check and a
// rename. Its bytes arrive as a `Blob`, which `put` checks the call against
// first and then streams to that file, or as a file the raw route has already
// received there (`receive`, answering `ReceivedBytes`), which is the node
// port's own and not in `common`'s type. Either way `put` takes the file over:
// it is renamed into place, or removed.
//
// A file the port makes to put in place (a received body, a text's temporary
// file) sits in the served folder, where another program that can write there
// may put a link or another file at its name. So it is readable by its owner
// alone until it is in place, it is given its bits through a handle on the file
// the port made and never by its name, and it is known by its device and inode:
// a rename or a link puts in place whatever is at a name, so the name is checked
// before and the target after, and a write that finds another file there is
// taken back whole, `HOST_WRITE_FAILED`. The port holds each such file open
// from when it makes it until its change is done (put in place, refused, or
// taken back) or it is let go: a disk gives a removed file's inode number to
// the next file made (ext4 at once), but never while the removed one is open,
// so no other file can carry that number meanwhile.
//
// The journal's folder (`keep`, with `keepIn`): a file kept for undo by a hard
// link in a folder of this run's own (`journal-<tag>-<pid>-<random>`, made
// `0700` with the first; the tag is the machine's and the process namespace's,
// `run.ts`), so keeping a picture or a film reads nothing. A `create` whose
// bytes are a kept file links it back. A link across file systems cannot be
// made, and such a file is not kept. A keep that finds the run's folder gone
// (removed under the host) makes it again. `closeKept` removes the folder at
// the host's stop; `sweepKept` removes, at a start, the folders of runs that
// are over, and only those it can place.
//
// Its version is the raw route's validator (`validatorOf`), the file's size and
// time from one `stat`, so a picture or a film is never hashed. A `base` of that
// form, on any change, is compared with the file's validator; any other `base`
// with the SHA-256 of its bytes, as a text's always was. A `move` without content
// answers the validator for a file over the text bound (2 MiB), which is never
// read as text, and the SHA-256 for one at or under it.

import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, readFileSync, realpathSync, statSync } from 'node:fs';
import {
  constants,
  copyFile,
  link,
  lstat,
  mkdir,
  open,
  readdir,
  readlink,
  realpath,
  rename,
  rm,
  rmdir,
  stat,
  statfs,
  symlink,
  unlink,
} from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';

import { fail, ok } from '@stillpointlab/common-format/app';

import { validatorOf } from './conditional';
import { createGit } from './git/repository';
import { BODY_IDLE_MS, MAX_TEXT_BYTES } from './limits';
import { gitPaths, toNodes, walkPaths } from './listing';
import {
  intoGit,
  isInside,
  locate,
  outsideRoot,
  pathRefusal,
  tempRunOf,
  whereOpened,
} from './paths';
import { runIsOver, runName } from './run';
import { decodeText } from './text';

import type { HostGitAccess } from './git/repository';
import type { JournalFiles, JournalIndex, JournalKeep, KeptFile } from './journal/journal';
import type { Location } from './paths';
import type { Failure, FolderNode, Result } from '@stillpointlab/common-format/app';
import type {
  BytesChange,
  FileStatus,
  GitState,
  HostCommit,
  HostCommitRequest,
  PortChange,
  StoragePort,
} from '@stillpointlab/common-format/host';
import type { FileHandle } from 'node:fs/promises';

/** How the port lists, decided once at start. */
export interface PortStart {
  listing: 'git' | 'walk';
  /** Whether `git` could be run at all. */
  gitFound: boolean;
  /**
   * When `git` could not be run: whether a `.git` entry (a folder or a file) is in
   * the root or a folder above it. `false` when `git` ran.
   */
  looksLikeRepository: boolean;
  /** Whether the folder is under git, as `GET /api/git` answers it. */
  git: GitState;
}

/**
 * Bytes already in a file the port made: a temporary file beside where they go,
 * from `receive` (how the raw route hands the port a body it could not hold in
 * memory), which `put` renames into place; or a file the journal's folder kept
 * (`keep`), which a `create` links back and leaves where it is. Only the port
 * makes one, so a request body cannot name a file of its choosing.
 */
export interface ReceivedBytes {
  /** The temporary file's path. */
  readonly file: string;
  /** How many bytes it holds. */
  readonly size: number;
}

/** A bytes change whose bytes `receive` has already put beside its target. */
type ReceivedChange<C> = C extends BytesChange
  ? Omit<C, 'bytes'> & { bytes: ReceivedBytes }
  : never;

/** A change the node port takes: the contract's, or a bytes change already received. */
export type NodePortChange = PortChange | ReceivedChange<BytesChange>;

/** What `receive` reads a body under. */
export interface ReceiveOptions {
  /** Past this many bytes the body is refused, `HOST_BODY_TOO_LARGE`. */
  limit: number;
  /** The length the request declared: a body that ends short of it is refused. */
  length?: number;
  /**
   * A body that sends nothing for this long is refused as one that stopped
   * before it was whole (`BODY_IDLE_MS` when absent).
   */
  idleMs?: number;
  /**
   * The request the body is of. Once it has ended (the page's Cancel, a tab
   * closed), the file received is not put in place: `put` checks it under its
   * lock, as the last thing before the rename or the link, and refuses the
   * change, writing nothing.
   */
  signal?: AbortSignal;
}

export interface NodePort extends StoragePort {
  /** The root's real path. */
  readonly root: string;
  /**
   * Write all the changes or none, as `StoragePort.put`; a bytes change may
   * also carry what `receive` answered.
   */
  put(changes: readonly NodePortChange[]): Promise<Result<{ versions: Record<string, string> }>>;
  /**
   * Check the changes as `put` would, against the disk as it is, and write
   * nothing: `null` when `put` would write them now. The raw route asks it
   * before it reads a body; `put` checks again under the write lock.
   */
  check(changes: readonly NodePortChange[]): Promise<Failure | null>;
  /**
   * The folder a body for `path` is received in: the real folder its file is
   * in, or the nearest one that exists. A path the port refuses as written or
   * by where it leads is refused here, before anything else is asked of it.
   */
  receivingFolder(path: string): Promise<Failure | { folder: string }>;
  /** The bytes free for this account on the file system that holds `folder`. */
  freeSpace(folder: string): Promise<number>;
  /**
   * Stream a body into a temporary file in `folder`, named for `path`'s file
   * so the listing and the watcher pass over it, counting as it goes and
   * outside the write lock. `HOST_BODY_TOO_LARGE` past `limit`,
   * `HOST_NO_SPACE` when the disk fills, `HOST_WRITE_FAILED` when the file
   * system refuses the file (a folder that cannot be written),
   * `HOST_BAD_REQUEST` when the body fails, ends short of `length`, or sends
   * nothing for `idleMs` (and is then cancelled); a
   * refusal leaves no file. On a refusal for the size, the space or the file
   * system, the rest of the body is left unread, so the caller may read it
   * away.
   */
  receive(
    folder: string,
    path: string,
    body: ReadableStream<Uint8Array>,
    options: ReceiveOptions
  ): Promise<Result<{ bytes: ReceivedBytes }>>;
  /**
   * Remove a received file that `put` has not taken over (a lock that came
   * while it arrived, a check that threw); one `put` was given is gone already,
   * and this does nothing.
   */
  discard(bytes: ReceivedBytes): Promise<void>;
  /** The folder's git: its state, changes, `HEAD` text and staging. */
  readonly git: HostGitAccess;
  /**
   * git's index, for the journal: the entries a delete will remove, read before
   * it, and putting them back after an undo, under the write lock. Outside a
   * repository it reads none and puts back nothing; a failure to put them back
   * is a warning.
   */
  readonly index: JournalIndex;
  /**
   * What the journal asks of a file beyond its text: its permission bits, or
   * that it is a symbolic link, read before a delete; and setting the bits
   * again after an undo, under the write lock, through a handle on the regular
   * file at the name (never through a link put there since). A failure to set
   * them is a warning.
   */
  readonly files: JournalFiles;
  /**
   * The journal's folder (`keepIn`): a file kept by a hard link in a folder of
   * this run's own, under the write lock, and let go. A `create` whose `bytes`
   * are a kept file links it back, the bytes unread. `null` without `keepIn`.
   */
  readonly keep: JournalKeep | null;
  /** Empty and remove this run's folder of kept files: when the host stops. */
  closeKept(): Promise<void>;
  /**
   * The host stops: a write under way finishes (or is taken back), and none
   * starts after; the files the port is receiving, or has received for a write
   * not yet made, are removed; then `closeKept`. Once it has resolved, the port
   * has left nothing of its own in the served folder.
   */
  close(): Promise<void>;
  /** How the port lists. The first call asks `git`; later calls answer the same. */
  start(): Promise<PortStart>;
  /**
   * Where a path leads once the links on it are followed, relative to the root:
   * the file a write would write. `null` for a path the host does not take. A
   * rule about a place (an app's lock) is asked of this as well as of the path
   * as written, so a link inside the root is not a way round it.
   */
  leadsTo(path: string): Promise<string | null>;
  /**
   * Commit the chosen paths (`git.commit`) under the write lock: never while a
   * `put` writes or stages.
   */
  commit(request: HostCommitRequest): Promise<Result<HostCommit>>;
}

export interface NodePortOptions {
  /** The folder to serve. Must exist and be a folder. */
  root: string;
  /** The environment `git` runs in; the process's own by default. */
  env?: NodeJS.ProcessEnv;
  /** Something the port could not do but worked without (a staging that failed). The default prints it. */
  warn?(message: string): void;
  /** How long a commit may run (`COMMIT_TIMEOUT_MS` by default); a test shortens it. */
  commitTimeoutMs?: number;
  /**
   * The folder that holds the journal's folders (`journalParent`, the person's
   * cache folder), in which this run's own is made when the first file is kept.
   * Without it the port keeps nothing (`keep` is `null`).
   */
  keepIn?: string;
}

/** A SHA-256 of the bytes, as hex: a file's version. */
export function versionOf(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

async function versionOfFile(path: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

/** The raw route's validator, `"<size>-<mtime in ns>"` as hex with its quotes. */
const VALIDATOR = /^"[0-9a-f]+-[0-9a-f]+"$/;

/** Whether a version is of the bytes kind: the raw route's validator, not a SHA-256. */
export function isValidator(version: string): boolean {
  return VALIDATOR.test(version);
}

/** A file's validator, as the raw route sends it for the file. */
async function validatorOfFile(path: string): Promise<string> {
  return validatorOf(await stat(path, { bigint: true }));
}

/**
 * What a `move` without content answers for the file it moved: a file over the
 * text bound is never read as text, so its validator, from one `stat` and with
 * nothing hashed (a rename keeps the time, so it is the validator the file had
 * before); a smaller one its SHA-256, the version a read of its text answers.
 */
async function versionOfMoved(path: string): Promise<string> {
  const info = await stat(path, { bigint: true });
  return info.size > BigInt(MAX_TEXT_BYTES) ? validatorOf(info) : versionOfFile(path);
}

/** Whether the file at `path` is at `base`: by one `stat` for a validator, by its hash otherwise. */
async function atBase(path: string, base: string): Promise<boolean> {
  return isValidator(base)
    ? (await validatorOfFile(path)) === base
    : (await versionOfFile(path)) === base;
}

/**
 * A file the port made itself, known by its device and inode from the open
 * file: a link or another file put at its name since is not it. It is held
 * open (`handle`) for as long as it is known so: a file removed while it is
 * open keeps its inode, so its number is given to no other file meanwhile. A
 * file closed and removed may have its number given to the next file made, and
 * a number alone would then take that file for it.
 */
interface Made {
  readonly dev: bigint;
  readonly ino: bigint;
  /** The file, open: its bits are set through it, and it is read through it. */
  readonly handle: FileHandle;
}

/** A file the port made, at its temporary name. */
type Fresh = Made & {
  readonly file: string;
  /** The request a received file is of: once it has ended, the file is not put in place. */
  readonly signal?: AbortSignal;
};

// What `receive` made, and which file it is, so `put` takes no other file as
// received bytes, nor another file put at its name. Held open until `discard`
// (which `put` calls for each received file it was given, once it is done).
const issued = new WeakMap<object, Made>();
// The request each received file is of, when `receive` was told.
const requestOf = new WeakMap<object, AbortSignal>();

const isReceived = (value: unknown): value is ReceivedBytes =>
  typeof value === 'object' && value !== null && issued.has(value);

/** Whether nothing is at `path` now, or at a folder on the way to it. */
async function isGone(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return false;
  } catch (error) {
    const code = errorCode(error);
    if (code === 'ENOENT' || code === 'ENOTDIR') return true;
    throw error;
  }
}

/**
 * Whether `path` is the file `made` itself: not a link, and not another file
 * put at its name. Sound while `made` is held open, as it is.
 */
async function isMade(path: string, made: Made): Promise<boolean> {
  try {
    const info = await lstat(path, { bigint: true });
    return info.isFile() && info.dev === made.dev && info.ino === made.ino;
  } catch (error) {
    if (errorCode(error) === 'ENOENT') return false;
    throw error;
  }
}

/** The answer for a file the port made that another program took the place of. */
const replaced = (): PortError =>
  new PortError('another program replaced the new file before it was put in place');

let umask: number | null = null;

/**
 * The permission bits a new file is given: `0666` less the process's umask,
 * read once. Linux says the umask in `/proc/self/status`, which leaves it
 * alone; elsewhere `process.umask()` reads it by setting it and setting it
 * back, so a file made in between would be made with no umask, and it is read
 * when the first port is made, before that port makes a file.
 */
function newFileMode(): number {
  if (umask === null) {
    try {
      const said = /^Umask:\s*([0-7]+)$/m.exec(readFileSync('/proc/self/status', 'utf8'));
      if (said) umask = parseInt(said[1], 8);
    } catch {
      // Not Linux: asked below.
    }
    umask ??= process.umask();
  }
  return 0o666 & ~umask;
}

// What `keep` made: a file in the journal's folder, linked back and never moved.
const keptIssued = new WeakSet<object>();

const isKept = (value: unknown): value is ReceivedBytes =>
  typeof value === 'object' && value !== null && keptIssued.has(value);

/**
 * A run's folder of kept files: `journal-<tag>-<process id>-<random>`, the tag
 * the machine and process namespace it ran in (`run.ts`). A folder of the
 * shape before the tag, `journal-<process id>-<random>`, cannot be placed (its
 * process id may be another namespace's), and is never swept: a person may
 * remove one once no host of an older version runs.
 */
const RUN_FOLDER = /^journal-([0-9a-f]{8})-([1-9][0-9]*)-[0-9a-f]+$/;

/** The errors that mean a hard link cannot be made here: another file system, or none at all. */
const NO_LINK = new Set(['EXDEV', 'EPERM', 'ENOTSUP', 'EOPNOTSUPP', 'EMLINK', 'ENOSYS']);

/**
 * Remove the runs' folders in `parent` that are over (`runIsOver`: of this
 * machine and process namespace, and no longer running), and no other: several
 * hosts run at once, each with its own, some perhaps in a container or on
 * another machine that shares the folder. A folder whose process id another
 * program now holds waits for a later start.
 */
export async function sweepKept(parent: string): Promise<void> {
  let names: string[];
  try {
    names = await readdir(parent);
  } catch {
    return;
  }
  for (const name of names) {
    const match = RUN_FOLDER.exec(name);
    if (!match || !runIsOver(match[1], Number(match[2]))) continue;
    await rm(join(parent, name), { recursive: true, force: true }).catch(() => undefined);
  }
}

const isBlob = (value: unknown): value is Blob => value instanceof Blob;

/** The bytes refused for running out of room: the disk is full (`ENOSPC`), not a quota. */
const noSpace = (path: string): Failure =>
  fail(
    'HOST_NO_SPACE',
    `There is no room left on the disk for ${JSON.stringify(path)}; nothing was written.`
  );

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException | null)?.code;
}

/** The most bytes of UTF-8 a name may have: Linux's and a Mac's 255. */
const NAME_MAX = 255;

/** `name` cut to at most `room` bytes of UTF-8, never inside a character. */
export function cutName(name: string, room: number): string {
  if (Buffer.byteLength(name) <= room) return name;
  let cut = '';
  let bytes = 0;
  for (const character of name) {
    const size = Buffer.byteLength(character);
    if (bytes + size > room) break;
    cut += character;
    bytes += size;
  }
  return cut;
}

/**
 * A temporary name beside `name` in `folder`, ending in `ending`: the name cut
 * so the whole is a name the disk allows, whatever the file's own name, and
 * `TEMP_NAME` still finds it by its ending.
 */
function besideName(folder: string, name: string, ending: string): string {
  return join(folder, `.${cutName(name, NAME_MAX - 1 - Buffer.byteLength(ending))}${ending}`);
}

/**
 * The name of a file the port makes to put in place, beside `name` in
 * `folder`: it carries this run (`TEMP_NAME`), so a later run can remove one a
 * host stopped by force left.
 */
function freshName(folder: string, name: string): string {
  return besideName(folder, name, `.surfaces-tmp-${runName()}-${randomBytes(4).toString('hex')}`);
}

/**
 * The name a file is kept aside under during a write: never removed but by the
 * write, since it may hold the file's earlier bytes.
 */
function asideName(folder: string, name: string): string {
  return besideName(folder, name, `.surfaces-tmp-${randomBytes(8).toString('hex')}`);
}

/** A write asked of a host that is stopping. */
const stoppingNow = (): Failure =>
  fail('HOST_CLOSED', 'The host is stopping; nothing was written.');

const notFound = (path: string): Failure =>
  fail('HOST_FILE_NOT_FOUND', `There is no file at ${JSON.stringify(path)}.`);

const exists = (path: string, what = 'a file'): Failure =>
  fail('HOST_PATH_EXISTS', `There is already ${what} at ${JSON.stringify(path)}.`);

const changed = (path: string): Failure =>
  fail(
    'HOST_FILE_CHANGED',
    `${JSON.stringify(path)} changed on disk after it was read; nothing was written.`
  );

const badRequest = (message: string): Failure => fail('HOST_BAD_REQUEST', message);

/** The shape of a change, checked before anything else (a `put` can come from a request body). */
function shapeProblem(change: unknown, index: number): string | null {
  const at = `Change ${index + 1}`;
  if (typeof change !== 'object' || change === null) return `${at} is not an object.`;
  const c = change as Record<string, unknown>;
  if (typeof c.path !== 'string') return `${at} has no path.`;
  if (c.base !== undefined && typeof c.base !== 'string')
    return `${at} has a base that is not a string.`;
  switch (c.kind) {
    case 'write':
    case 'create':
      if (c.bytes !== undefined) {
        if (c.content !== undefined) {
          return `${at} (${c.kind}) has both content and bytes; send one of the two.`;
        }
        if (!isBlob(c.bytes) && !isReceived(c.bytes) && !(c.kind === 'create' && isKept(c.bytes))) {
          return `${at} (${c.kind}) has bytes that are not a Blob.`;
        }
        return null;
      }
      if (typeof c.content !== 'string') return `${at} (${c.kind}) has no content.`;
      return null;
    case 'move':
      if (typeof c.from !== 'string') return `${at} (move) has no "from".`;
      if (c.bytes !== undefined) {
        return `${at} (move) has bytes; only a write or a create carries bytes.`;
      }
      if (c.content !== undefined && typeof c.content !== 'string')
        return `${at} (move) has content that is not a string.`;
      return null;
    case 'delete':
      return null;
    default:
      return `${at} has an unknown kind, ${JSON.stringify(c.kind)}.`;
  }
}

/**
 * What a write or a create writes: a text's bytes, or a file received beside
 * the target. A `Blob` is planned only by `check`, and never written.
 */
type Payload = Buffer | ReceivedBytes | Blob;

/** One change, checked and ready to write. */
type Planned =
  | { kind: 'write'; path: string; real: string; bytes: Payload; mode: number }
  | { kind: 'create'; path: string; base: string; rest: string[]; bytes: Payload }
  | {
      kind: 'move';
      path: string;
      entry: string;
      base: string;
      rest: string[];
      bytes: Buffer | null;
      mode: number;
    }
  | { kind: 'delete'; path: string; entry: string };

/**
 * An error the port throws itself while writing: its message is written to be
 * shown, and names no path.
 */
class PortError extends Error {}

/** What the file system's error codes mean, in words. */
const REASONS = new Map([
  ['EACCES', 'permission denied'],
  ['EPERM', 'not permitted'],
  ['EROFS', 'the disk is read-only'],
  ['ENOSPC', 'no room left on the disk'],
  ['EDQUOT', 'the disk quota is used up'],
  ['EIO', 'the disk could not be read or written'],
  ['ENOENT', 'a file or folder on the way is gone'],
  ['ENOTDIR', 'something on the way is not a folder'],
  ['EISDIR', 'a folder is in the way'],
  ['EEXIST', 'something is already there'],
  ['ENOTEMPTY', 'a folder is not empty'],
  ['EBUSY', 'the file is in use'],
  ['ETXTBSY', 'the file is in use'],
  ['EMFILE', 'too many files are open'],
  ['ENFILE', 'too many files are open'],
  ['ENAMETOOLONG', 'a name is too long'],
  ['ELOOP', 'symbolic links lead round in a loop'],
  ['EXDEV', 'it would cross to another disk'],
]);

/**
 * Why a write failed, in words a person can read: what the error's code means,
 * and the code. Never Node's own message, which names the server's absolute
 * paths and the port's temporary files.
 */
function reasonOf(error: unknown): string {
  if (error instanceof PortError) return error.message;
  const code = errorCode(error);
  if (typeof code === 'string' && /^E[A-Z0-9]+$/.test(code)) {
    return `${REASONS.get(code) ?? 'the file system refused it'}, ${code}`;
  }
  return 'an unexpected error';
}

/** `HOST_WRITE_FAILED` for a write that was taken back whole: the path named, and why. */
const writeFailed = (path: string, reason: string): Failure =>
  fail(
    'HOST_WRITE_FAILED',
    `Could not write ${JSON.stringify(path)} (${reason}); nothing was changed.`
  );

/** A failure while writing, after the checks passed. Its message is why, in words. */
class WriteFailure extends Error {
  constructor(
    readonly path: string,
    readonly cause: unknown,
    readonly refusal?: Failure
  ) {
    super(reasonOf(cause));
  }
}

export function createNodePort(options: NodePortOptions): NodePort {
  const root = realpathSyncChecked(options.root);
  // Before this port makes a file: see `newFileMode`.
  newFileMode();
  const env = options.env;
  const warn = options.warn ?? ((message: string) => console.warn(`surfaces: ${message}`));
  const git = createGit({ root, env, warn, commitTimeoutMs: options.commitTimeoutMs });
  let started: Promise<PortStart> | null = null;
  // Writes run one at a time: each `put` checks against what the one before wrote,
  // and a commit reads the index the last `put` staged.
  let queue: Promise<unknown> = Promise.resolve();

  /** Run `task` once every write before it has finished, and before any after it. */
  function exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  function start(): Promise<PortStart> {
    started ??= (async (): Promise<PortStart> => {
      const at = await git.start();
      if (at.state === 'repository') {
        return { listing: 'git', gitFound: true, looksLikeRepository: false, git: 'repository' };
      }
      if (at.state === 'no-git') {
        return { listing: 'walk', gitFound: false, looksLikeRepository: true, git: 'no-git' };
      }
      return {
        listing: 'walk',
        gitFound: at.gitFound,
        looksLikeRepository: false,
        git: 'no-repository',
      };
    })();
    return started;
  }

  async function list(): Promise<FolderNode[]> {
    const { listing } = await start();
    const temporary: string[] = [];
    const listed =
      (listing === 'git' ? await gitPaths(root, env, temporary) : null) ??
      (await walkPaths(root, temporary));
    await sweepTemporary(temporary);
    return toNodes(listed);
  }

  /**
   * Remove the temporary files the listing passed over that a run now over
   * made (`runIsOver`: of this machine and process namespace, and not
   * running): what a host stopped by force left while it received a body. A
   * name that cannot be placed (another run's, a file kept aside, the shape
   * before the run's part) is left. It rides on the listing, so it reads no
   * folder the listing did not.
   */
  async function sweepTemporary(paths: readonly string[]): Promise<void> {
    for (const path of paths) {
      const run = tempRunOf(path);
      if (run === null || !runIsOver(run.tag, run.pid)) continue;
      try {
        const placed = await place(path);
        if (!('ok' in placed) && placed.at.kind === 'file') await unlink(placed.at.entry);
      } catch {
        // Gone already, or not this host's to remove: the listing stands.
      }
    }
  }

  /**
   * A path's location, or the refusal its text or its place earns. `writing`
   * for a path a write makes a file at (`pathRefusal`'s).
   */
  async function place(
    path: unknown,
    writing = false
  ): Promise<Failure | { path: string; at: Location }> {
    const refused = pathRefusal(path, writing);
    if (refused !== null) return refused;
    const at = await locate(root, path as string);
    if (at.kind === 'outside') {
      return outsideRoot(path as string, 'a symbolic link on the path leads out of it.');
    }
    if (at.kind === 'git') return intoGit(path as string);
    return { path: path as string, at };
  }

  async function leadsTo(path: string): Promise<string | null> {
    const placed = await place(path);
    if ('ok' in placed) return null;
    const { at } = placed;
    const real =
      at.kind === 'file'
        ? at.real
        : at.kind === 'missing'
          ? join(at.base, ...at.rest)
          : at.kind === 'other'
            ? at.entry
            : null;
    return real === null ? null : relative(root, real).split(sep).join('/');
  }

  async function get(path: string): Promise<Result<{ text: string; version: string }>> {
    const placed = await place(path);
    if ('ok' in placed) return placed;
    if (placed.at.kind !== 'file') return notFound(path);
    let bytes: Buffer;
    try {
      // Non-blocking, so a pipe swapped in after the check cannot hang the read.
      const handle = await open(placed.at.real, constants.O_RDONLY | constants.O_NONBLOCK);
      try {
        // The open follows links again: one swapped in since `locate` is caught
        // here, where the platform can say (`whereOpened`).
        const where = await whereOpened(root, handle.fd);
        if (where === 'outside') {
          return outsideRoot(path, 'a symbolic link on the path leads out of it.');
        }
        if (where === 'git') return intoGit(path);
        const info = await handle.stat();
        if (!info.isFile()) return notFound(path);
        if (info.size > MAX_TEXT_BYTES) return tooLarge(path);
        bytes = await handle.readFile();
      } finally {
        await handle.close();
      }
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return notFound(path);
      throw error;
    }
    if (bytes.length > MAX_TEXT_BYTES) return tooLarge(path);
    const text = decodeText(bytes);
    if (text === null) {
      return fail(
        'HOST_NOT_TEXT',
        `${JSON.stringify(path)} is not text (UTF-8 without NUL bytes).`
      );
    }
    return ok({ text, version: versionOf(bytes) });
  }

  function tooLarge(path: string): Failure {
    return fail(
      'HOST_FILE_TOO_LARGE',
      `${JSON.stringify(path)} is over ${MAX_TEXT_BYTES / 1024 / 1024} MiB, too large to open as text.`
    );
  }

  /** Step 1: every change checked against the disk, or the first refusal. One planned per change, in order. */
  async function plan(changes: readonly NodePortChange[]): Promise<Failure | Planned[]> {
    if (!Array.isArray(changes)) return badRequest('The changes must be a list.');
    for (const [index, change] of changes.entries()) {
      const problem = shapeProblem(change, index);
      if (problem !== null) return badRequest(problem);
    }
    // A path is named once per call: as a change's path or a move's source.
    const named = new Set<string>();
    for (const change of changes) {
      for (const path of change.kind === 'move' ? [change.from, change.path] : [change.path]) {
        if (named.has(path)) {
          return badRequest(
            `${JSON.stringify(path)} is named twice; name each path once per call.`
          );
        }
        named.add(path);
      }
    }

    const planned: Planned[] = [];
    for (const change of changes) {
      // A move's source is checked before its target, so a missing source says so.
      const source = change.kind === 'move' ? await place(change.from) : null;
      if (source && 'ok' in source) return source;
      if (source && source.at.kind !== 'file') return notFound((change as { from: string }).from);
      const placed = await place(change.path, change.kind !== 'delete');
      if ('ok' in placed) return placed;
      const { at } = placed;
      const bytes: Payload | null =
        change.bytes !== undefined
          ? change.bytes
          : change.content === undefined
            ? null
            : Buffer.from(change.content, 'utf8');

      if (change.kind === 'create' || change.kind === 'move') {
        if (at.kind === 'blocked') return exists(at.at, 'a file where a folder would go,');
        if (at.kind !== 'missing')
          return exists(change.path, at.kind === 'file' ? 'a file' : 'something');
      }
      const target = at as Extract<Location, { kind: 'missing' }>;

      if (change.kind === 'create') {
        const { base, rest } = target;
        planned.push({ kind: 'create', path: change.path, base, rest, bytes: bytes as Payload });
        continue;
      }

      // The file a write, a move or a delete acts on, and its base.
      const sourcePath = change.kind === 'move' ? change.from : change.path;
      const file = (source ?? placed).at;
      if (file.kind !== 'file') return notFound(sourcePath);
      const info = await stat(file.real);
      if (change.base !== undefined && !(await atBase(file.real, change.base))) {
        return changed(sourcePath);
      }

      if (change.kind === 'write') {
        planned.push({
          kind: 'write',
          path: change.path,
          real: file.real,
          bytes: bytes as Payload,
          mode: info.mode & 0o7777,
        });
      } else if (change.kind === 'move') {
        planned.push({
          kind: 'move',
          path: change.path,
          entry: file.entry,
          base: target.base,
          rest: target.rest,
          bytes: bytes as Buffer | null,
          mode: info.mode & 0o7777,
        });
      } else {
        planned.push({ kind: 'delete', path: change.path, entry: file.entry });
      }
    }

    // A new file cannot sit inside another new file.
    const created = planned
      .filter((p) => p.kind === 'create' || p.kind === 'move')
      .map((p) => p.path);
    for (const path of created) {
      const inside = created.find((other) => other.startsWith(`${path}/`));
      if (inside)
        return exists(path, `a new file whose path is a folder of ${JSON.stringify(inside)},`);
    }
    return planned;
  }

  async function put(
    changes: readonly NodePortChange[]
  ): Promise<Result<{ versions: Record<string, string> }>> {
    // Every received file the call carries, the ones its Blobs make included:
    // each is renamed into place by the write, or removed here.
    const received: ReceivedBytes[] = Array.isArray(changes)
      ? changes.flatMap((change: unknown) => {
          const bytes = (change as { bytes?: unknown } | null)?.bytes;
          return isReceived(bytes) ? [bytes] : [];
        })
      : [];
    try {
      const streamed = await streamBlobs(changes, received);
      if (!Array.isArray(streamed)) return streamed;
      return await exclusive(async () => {
        if (stopping) return stoppingNow();
        const task = (async () => {
          const planned = await plan(streamed);
          if (!Array.isArray(planned)) return planned;
          const written = await write(planned);
          // Inside the lock, so the next call's staging reads the index this one left.
          if (written.ok) await stage(streamed as readonly PortChange[]);
          return written;
        })();
        // A write under way: the stop waits for it.
        writing.add(task);
        try {
          return await task;
        } finally {
          writing.delete(task);
        }
      });
    } finally {
      for (const bytes of received) await discard(bytes);
    }
  }

  /**
   * The changes with each `Blob` streamed to a temporary file beside its
   * target, outside the write lock: a call with none as it is. The call is
   * checked first, so one that would be refused streams nothing. Each file
   * made is added to `received`.
   */
  async function streamBlobs(
    changes: readonly NodePortChange[],
    received: ReceivedBytes[]
  ): Promise<Failure | NodePortChange[]> {
    if (!Array.isArray(changes) || !changes.some((change) => isBlob(change?.bytes))) {
      return changes as NodePortChange[];
    }
    const early = await plan(changes);
    if (!Array.isArray(early)) return early;
    const streamed: NodePortChange[] = [];
    for (const [index, change] of changes.entries()) {
      if (!isBlob(change.bytes)) {
        streamed.push(change);
        continue;
      }
      const planned = early[index];
      const folder =
        planned.kind === 'write'
          ? dirname(planned.real)
          : planned.kind === 'create'
            ? planned.base
            : root;
      const got = await receive(folder, change.path, change.bytes.stream(), {
        limit: Number.POSITIVE_INFINITY,
        length: change.bytes.size,
      });
      if (!got.ok) return got;
      received.push(got.bytes);
      streamed.push({ ...change, bytes: got.bytes } as NodePortChange);
    }
    return streamed;
  }

  async function check(changes: readonly NodePortChange[]): Promise<Failure | null> {
    const planned = await plan(changes);
    return Array.isArray(planned) ? null : planned;
  }

  async function receivingFolder(path: string): Promise<Failure | { folder: string }> {
    const placed = await place(path, true);
    if ('ok' in placed) return placed;
    const { at } = placed;
    if (at.kind === 'file') return { folder: dirname(at.real) };
    if (at.kind === 'missing') return { folder: at.base };
    if (at.kind === 'other') return { folder: dirname(at.entry) };
    // Something that is not a folder stands on the way: the write is refused
    // later, and the root's file system is as good as any to ask about.
    return { folder: root };
  }

  async function freeSpace(folder: string): Promise<number> {
    const info = await statfs(folder);
    return Number(info.bavail) * Number(info.bsize);
  }

  async function receive(
    folder: string,
    path: string,
    body: ReadableStream<Uint8Array>,
    options: ReceiveOptions
  ): Promise<Result<{ bytes: ReceivedBytes }>> {
    if (stopping) return stoppingNow();
    const file = freshName(folder, basename(path));
    // Known before it is made, so a stop meanwhile removes it.
    receiving.set(file, null);
    let handle: FileHandle | null = null;
    const reader = body.getReader();
    let size = 0;
    let kept = false;
    try {
      // Readable by its owner alone while it arrives: it takes its bits when it
      // is put in place, through this handle (`freshFile`), which is held open
      // until `discard` (`Made`). Read as well, for a copy across disks.
      handle = await open(file, 'wx+', 0o600);
      if (stopping) return stoppingNow();
      const { dev, ino } = await handle.stat({ bigint: true });
      const stopped = (): Failure =>
        fail(
          'HOST_BAD_REQUEST',
          `The body of ${JSON.stringify(path)} stopped before it was whole; nothing was written.`
        );
      for (;;) {
        let read: Awaited<ReturnType<typeof reader.read>> | 'idle';
        try {
          read = await readWithin(reader, options.idleMs ?? BODY_IDLE_MS);
        } catch {
          return stopped();
        }
        if (read === 'idle') {
          await reader.cancel().catch(() => undefined);
          return stopped();
        }
        if (read.done) break;
        size += read.value.byteLength;
        if (size > options.limit) {
          return fail(
            'HOST_BODY_TOO_LARGE',
            `The body is over ${formatBytes(options.limit)}; nothing was written.`
          );
        }
        let at = 0;
        while (at < read.value.byteLength) {
          const { bytesWritten } = await handle.write(read.value, at);
          at += bytesWritten;
        }
      }
      if (options.length !== undefined && size !== options.length) {
        return fail(
          'HOST_BAD_REQUEST',
          `The body of ${JSON.stringify(path)} is ${size} bytes, not the ${options.length} it declared; nothing was written.`
        );
      }
      await handle.sync();
      const bytes: ReceivedBytes = { file, size };
      // Open until `discard`: its number is then this file's alone.
      issued.set(bytes, { dev, ino, handle });
      receiving.set(file, handle);
      handle = null;
      if (options.signal) requestOf.set(bytes, options.signal);
      kept = true;
      return ok({ bytes });
    } catch (error) {
      if (errorCode(error) === 'ENOSPC') return noSpace(path);
      // The file system's refusal (a folder that cannot be written): what a
      // text's write answers for it.
      if (typeof (error as NodeJS.ErrnoException | null)?.syscall === 'string') {
        return writeFailed(path, reasonOf(error));
      }
      throw error;
    } finally {
      // The rest of a body refused for its size, the room or the file system is left to the caller.
      reader.releaseLock();
      await handle?.close().catch(() => undefined);
      if (!kept) {
        await unlink(file).catch(() => undefined);
        receiving.delete(file);
      }
    }
  }

  /**
   * Let a received file go: it is removed, if it is still at its name, its
   * handle is closed, and it is received bytes no more, so a second call does
   * nothing.
   */
  async function discard(bytes: ReceivedBytes): Promise<void> {
    const made = issued.get(bytes);
    if (made === undefined) return;
    issued.delete(bytes);
    await unlink(bytes.file).catch(() => undefined);
    await made.handle.close().catch(() => undefined);
    receiving.delete(bytes.file);
  }

  function commit(request: HostCommitRequest): Promise<Result<HostCommit>> {
    return exclusive(() => git.commit(request));
  }

  /**
   * Steps 2 and 3, holding open each file it makes to put in place until the
   * call is done, written or taken back (`Made`); a received file is held
   * until `put` lets it go.
   */
  async function write(planned: Planned[]): Promise<Result<{ versions: Record<string, string> }>> {
    const opened: FileHandle[] = [];
    try {
      return await writeHolding(planned, opened);
    } finally {
      for (const handle of opened) await handle.close().catch(() => undefined);
    }
  }

  /** `write`, with each file it makes held open in `opened`, for `write` to close. */
  async function writeHolding(
    planned: Planned[],
    opened: FileHandle[]
  ): Promise<Result<{ versions: Record<string, string> }>> {
    // Each change written, newest last: how to take it back, and what stays when that fails.
    const undo: Array<{ run: () => Promise<unknown>; left: string }> = [];
    const kept: string[] = [];
    const emptied = new Set<string>();
    const versions: Record<string, string> = {};

    /** A path on disk as a path in the folder, for a message: never the server's own. */
    const shown = (path: string): string => relative(root, path).split(sep).join('/');

    const newFileLeft = (path: string): string =>
      `the new file ${JSON.stringify(path)} is still there`;

    /** Make the folders a new path needs, each one undone if the call fails. */
    async function folderFor(base: string, rest: string[]): Promise<string> {
      let folder = base;
      for (const name of rest.slice(0, -1)) {
        folder = join(folder, name);
        try {
          await mkdir(folder);
          const made = folder;
          undo.push({
            run: () => rmdir(made),
            left: `the new folder ${JSON.stringify(shown(made))} is still there`,
          });
        } catch (error) {
          if (errorCode(error) !== 'EEXIST') throw error;
        }
      }
      // A folder made on the way must still be the root's (nothing swapped a link in).
      const real = await realpath(folder);
      if (!isInside(root, real))
        throw new PortError('a folder on the path now leads out of the served folder');
      return real;
    }

    /** What a write of received bytes answers: the file's validator, read once it is in place. */
    const versionAt = (bytes: Payload, at: string): Promise<string> | string => {
      if (Buffer.isBuffer(bytes)) return versionOf(bytes);
      return validatorOfFile(at);
    };

    /**
     * Write bytes to a temporary file in `folder`. Given `mode` (the replaced
     * file's bits), it is readable by its owner alone until it is given them
     * through the open file; without, it is made with a new file's bits. It is
     * left open, in `opened`.
     */
    async function temp(
      folder: string,
      name: string,
      bytes: Buffer,
      mode?: number
    ): Promise<Fresh> {
      const file = freshName(folder, name);
      const handle = await open(file, 'wx+', mode === undefined ? 0o666 : 0o600);
      opened.push(handle);
      try {
        await handle.writeFile(bytes);
        if (mode !== undefined) await handle.chmod(mode);
        await handle.sync();
        const { dev, ino } = await handle.stat({ bigint: true });
        return { file, dev, ino, handle };
      } catch (error) {
        await unlink(file).catch(() => undefined);
        throw error;
      }
    }

    /**
     * The file to put in place: a text's bytes written to a temporary file in
     * `folder`, or the file received for it, given the replaced file's bits (a
     * new file's for a create) through a handle on that file, never by its name.
     */
    async function freshFile(
      folder: string,
      name: string,
      bytes: Payload,
      mode?: number
    ): Promise<Fresh> {
      if (Buffer.isBuffer(bytes)) return temp(folder, name, bytes, mode);
      if (!isReceived(bytes)) {
        throw new PortError('a Blob reached the write without being received');
      }
      const fresh: Fresh = {
        file: bytes.file,
        ...(issued.get(bytes) as Made),
        signal: requestOf.get(bytes),
      };
      // Not a file moved away from its name, and another put there since.
      if (!(await isMade(fresh.file, fresh))) throw replaced();
      await fresh.handle.chmod(mode ?? newFileMode());
      return fresh;
    }

    /**
     * Throw, so the call is taken back whole, when the request a received file
     * is of has ended: asked in the same turn of the event loop as the rename or
     * the link that puts the file in place, so only a request that ends while
     * that call runs (microseconds; a copy across disks, longer) is not caught.
     */
    function stillAsked(fresh: Fresh, path: string): void {
      if (fresh.signal?.aborted) {
        throw new WriteFailure(
          path,
          new PortError('the request ended'),
          fail(
            'HOST_BAD_REQUEST',
            `The request for ${JSON.stringify(path)} ended before its file was put in place; nothing was written.`
          )
        );
      }
    }

    /**
     * A copy at `to` of the file the port made, read through its handle, with
     * its bits: what `placeAt` makes across disks. Answers the copy, left
     * open in `opened`.
     */
    async function copyMade(fresh: Fresh, to: string): Promise<Made> {
      if (!(await isMade(fresh.file, fresh))) throw replaced();
      const copy = await open(to, 'wx', 0o600);
      opened.push(copy);
      try {
        await copy.writeFile(fresh.handle.createReadStream({ start: 0, autoClose: false }));
        await copy.chmod(Number((await fresh.handle.stat()).mode) & 0o7777);
        await copy.sync();
        const { dev, ino } = await copy.stat({ bigint: true });
        return { dev, ino, handle: copy };
      } catch (error) {
        await unlink(to).catch(() => undefined);
        throw error;
      }
    }

    /**
     * Put the file the port made at `to` as `placeAt` does, if it is still that
     * file. Answers the file now at `to`: itself, or its copy across disks.
     * The caller checks `to` is that file once it has said how to take it back.
     */
    async function placeMade(fresh: Fresh, to: string, path: string): Promise<Made> {
      if (!(await isMade(fresh.file, fresh))) throw replaced();
      stillAsked(fresh, path);
      let placed: Made = fresh;
      await placeAt(fresh.file, to, path, async () => {
        placed = await copyMade(fresh, to);
      });
      return placed;
    }

    /**
     * Move a symbolic link at `from` to `to` only if `to` is free; `from` is
     * gone afterwards. `link(2)` follows symlinks on macOS/BSD (turning a moved
     * link into a hard link to its target), whereas `symlink(2)` fails
     * atomically with `EEXIST` when `to` is taken and preserves the link target
     * on every platform (and across disks).
     */
    async function moveSymlink(from: string, to: string, path: string): Promise<void> {
      const linkTarget = await readlink(from);
      try {
        await symlink(linkTarget, to);
      } catch (error) {
        if (errorCode(error) === 'EEXIST') throw new WriteFailure(path, error, exists(path));
        throw error;
      }
      try {
        await unlink(from);
      } catch (error) {
        await unlink(to).catch(() => undefined);
        throw error;
      }
    }

    /**
     * Give `from` the name `to` only if `to` is free; `from` is gone afterwards.
     * Across disks `copy` makes the copy.
     */
    async function placeAt(
      from: string,
      to: string,
      path: string,
      copy: () => Promise<unknown> = () => copyFile(from, to, constants.COPYFILE_EXCL)
    ): Promise<void> {
      try {
        await link(from, to);
      } catch (error) {
        const c = errorCode(error);
        if (c === 'EEXIST') throw new WriteFailure(path, error, exists(path));
        if (
          c !== 'EPERM' &&
          c !== 'ENOTSUP' &&
          c !== 'EOPNOTSUPP' &&
          c !== 'EXDEV' &&
          c !== 'EMLINK'
        ) {
          throw error;
        }
        // A file system without hard links: check, then rename (or copy across devices).
        const taken = await lstat(to).then(
          () => true,
          () => false
        );
        if (taken) throw new WriteFailure(path, error, exists(path));
        if (c === 'EXDEV') await copy();
        else {
          await rename(from, to);
          return;
        }
      }
      await unlink(from);
    }

    /** Set `entry` aside under a temporary name, put back if the call fails. */
    async function keepAside(entry: string): Promise<void> {
      const aside = asideName(dirname(entry), basename(entry));
      await rename(entry, aside);
      undo.push({
        run: () => rename(aside, entry),
        left: `${JSON.stringify(shown(entry))} is kept as ${JSON.stringify(shown(aside))}`,
      });
      kept.push(aside);
    }

    let current = '';
    try {
      for (const change of planned) {
        current = change.path;
        if (change.kind === 'write') {
          // The old bytes stay under a second name until the end.
          const folder = dirname(change.real);
          const aside = asideName(folder, basename(change.real));
          try {
            await link(change.real, aside);
          } catch {
            await copyFile(change.real, aside, constants.COPYFILE_EXCL);
          }
          kept.push(aside);
          const fresh = await freshFile(folder, basename(change.real), change.bytes, change.mode);
          try {
            if (!(await isMade(fresh.file, fresh))) throw replaced();
            stillAsked(fresh, change.path);
            await rename(fresh.file, change.real);
          } catch (error) {
            await unlink(fresh.file).catch(() => undefined);
            throw error;
          }
          undo.push({
            run: () => rename(aside, change.real),
            left: `${JSON.stringify(change.path)} holds what was written, and its earlier file is kept as ${JSON.stringify(shown(aside))}`,
          });
          // A rename goes by name: what it put there must be the port's file,
          // or the earlier file is put back.
          if (!(await isMade(change.real, fresh))) throw replaced();
          versions[change.path] = await versionAt(change.bytes, change.real);
        } else if (change.kind === 'create') {
          const folder = await folderFor(change.base, change.rest);
          const target = join(folder, change.rest[change.rest.length - 1]);
          if (isKept(change.bytes)) {
            // A kept file comes back as a second link to it: the bytes are not
            // read, and the kept file stays the journal's.
            try {
              await link(change.bytes.file, target);
            } catch (error) {
              if (errorCode(error) === 'EEXIST') {
                throw new WriteFailure(change.path, error, exists(change.path));
              }
              throw error;
            }
            undo.push({ run: () => unlink(target), left: newFileLeft(change.path) });
          } else {
            const fresh = await freshFile(folder, basename(target), change.bytes);
            let placed: Made;
            try {
              placed = await placeMade(fresh, target, change.path);
            } catch (error) {
              await unlink(fresh.file).catch(() => undefined);
              throw error;
            }
            undo.push({ run: () => unlink(target), left: newFileLeft(change.path) });
            if (!(await isMade(target, placed))) throw replaced();
          }
          versions[change.path] = await versionAt(change.bytes, target);
        } else if (change.kind === 'move') {
          const folder = await folderFor(change.base, change.rest);
          const target = join(folder, change.rest[change.rest.length - 1]);
          if (change.bytes === null) {
            // The same bytes under a new name: the entry itself moves (a link stays a link).
            if ((await lstat(change.entry)).isSymbolicLink()) {
              await moveSymlink(change.entry, target, change.path);
            } else {
              await placeAt(change.entry, target, change.path);
            }
            undo.push({
              run: () => rename(target, change.entry),
              left: `${JSON.stringify(shown(change.entry))} is still at ${JSON.stringify(change.path)}`,
            });
            // A relative link moved to another folder may lead nowhere now: no version.
            const version = await versionOfMoved(target).catch(() => null);
            if (version !== null) versions[change.path] = version;
          } else {
            const fresh = await temp(folder, basename(target), change.bytes, change.mode);
            let placed: Made;
            try {
              placed = await placeMade(fresh, target, change.path);
            } catch (error) {
              await unlink(fresh.file).catch(() => undefined);
              throw error;
            }
            undo.push({ run: () => unlink(target), left: newFileLeft(change.path) });
            if (!(await isMade(target, placed))) throw replaced();
            await keepAside(change.entry);
            versions[change.path] = versionOf(change.bytes);
          }
          emptied.add(dirname(change.entry));
        } else {
          await keepAside(change.entry);
          emptied.add(dirname(change.entry));
        }
      }
    } catch (error) {
      const failure = error instanceof WriteFailure ? error : new WriteFailure(current, error);
      // The undo goes by name: the files the call made are let go first, so a
      // disk that keeps a removed file still open under a name of its own (NFS,
      // FUSE) leaves none in a folder the undo removes.
      for (const handle of opened.splice(0)) await handle.close().catch(() => undefined);
      const stuck: string[] = [];
      for (const step of undo.reverse()) {
        await step
          .run()
          .catch((undoError: unknown) => stuck.push(`${step.left} (${reasonOf(undoError)})`));
      }
      if (stuck.length === 0) {
        for (const aside of kept) await unlink(aside).catch(() => undefined);
        return failure.refusal ?? writeFailed(failure.path, failure.message);
      }
      // When something could not be taken back, the kept files stay, for a person
      // to recover: each one named as a path in the folder, never the server's own.
      return fail(
        'HOST_WRITE_FAILED',
        `Could not write ${JSON.stringify(failure.path)} (${failure.message}), and ${stuck.length} of the changes before it could not be taken back: ${stuck.join('; ')}. Other files kept on the way are beside them as .<name>.surfaces-tmp-*.`
      );
    }

    // Done: drop what was kept, and the folders moves and deletes left empty.
    for (const aside of kept) await unlink(aside).catch(() => undefined);
    for (const folder of emptied) await pruneEmpty(root, folder);
    return ok({ versions });
  }

  /** Stage what a successful write moved or deleted; a failure is a warning, never a refusal. */
  async function stage(changes: readonly PortChange[]): Promise<void> {
    if (!changes.some((change) => change.kind === 'move' || change.kind === 'delete')) return;
    try {
      const staged = await git.stage(changes);
      if (!staged.ok) {
        warn(
          `the files were written, but git could not stage the move or delete (${staged.message}); git will show them unstaged.`
        );
      }
    } catch (error) {
      warn(`the files were written, but staging them failed: ${String(error)}`);
    }
  }

  function status(): Promise<Record<string, FileStatus>> {
    return git.status();
  }

  const index: JournalIndex = {
    entries: (paths) => git.indexEntries(paths),
    restore: (entries) =>
      exclusive(async () => {
        try {
          const restored = await git.restoreIndex(entries);
          if (!restored.ok) {
            warn(
              `the files were put back, but git could not stage them as they were (${restored.message}); git will show them unstaged.`
            );
          }
        } catch (error) {
          warn(`the files were put back, but staging them as they were failed: ${String(error)}`);
        }
      }),
  };

  const files: JournalFiles = {
    async kind(path) {
      const placed = await place(path);
      if ('ok' in placed || placed.at.kind !== 'file') return null;
      // The name itself, not what it leads to: a link is a link wherever it points.
      const info = await lstat(placed.at.entry);
      return info.isSymbolicLink() ? 'link' : info.mode & 0o7777;
    },
    setMode: (path, mode) =>
      exclusive(async () => {
        try {
          const placed = await place(path);
          if ('ok' in placed || placed.at.kind !== 'file') return;
          // Through a handle on the file at the name, never by the name: not
          // through a link put there since, and on a regular file alone.
          let handle: FileHandle;
          try {
            handle = await open(
              placed.at.entry,
              constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK
            );
          } catch (error) {
            if (errorCode(error) === 'ELOOP' || errorCode(error) === 'ENOENT') return;
            throw error;
          }
          try {
            if ((await handle.stat()).isFile()) await handle.chmod(mode);
          } finally {
            await handle.close();
          }
        } catch (error) {
          warn(
            `${JSON.stringify(path)} was put back, but its permissions could not be set: ${String(error)}`
          );
        }
      }),
  };

  // What `receive` is receiving, or has received and `put` or `discard` has not
  // done with, with its handle once it is whole: removed at the stop, and closed.
  const receiving = new Map<string, FileHandle | null>();
  // The writes under way, which the stop waits for; none starts once it is `stopping`.
  const writing = new Set<Promise<unknown>>();
  let stopping = false;

  async function close(): Promise<void> {
    stopping = true;
    // A write under way puts its files in place, or takes them back: its own.
    await Promise.allSettled([...writing]);
    for (const [file, handle] of receiving) {
      await unlink(file).catch(() => undefined);
      await handle?.close().catch(() => undefined);
    }
    receiving.clear();
    await closeKept();
  }

  // This run's folder of kept files, made with the first: `null` until then.
  let runFolder: Promise<string> | null = null;
  const keepIn = options.keepIn;
  const forOneself = process.platform === 'win32' ? {} : { mode: 0o700 };

  function folderForKept(parent: string): Promise<string> {
    runFolder ??= (async () => {
      await mkdir(parent, { recursive: true, ...forOneself });
      const made = join(parent, `journal-${runName()}-${randomBytes(6).toString('hex')}`);
      await mkdir(made, forOneself);
      return made;
    })();
    // A failure to make it is asked again at the next keep.
    runFolder.catch(() => {
      runFolder = null;
    });
    return runFolder;
  }

  const keep: JournalKeep | null =
    keepIn === undefined
      ? null
      : {
          keep: (path) =>
            exclusive(async (): Promise<KeptFile | null> => {
              // Its folder is removed at the stop: nothing is kept after.
              if (stopping) return null;
              const placed = await place(path);
              if ('ok' in placed || placed.at.kind !== 'file') return null;
              // The name itself must be the file: a link is not kept as its target.
              if ((await lstat(placed.at.entry)).isSymbolicLink()) return null;
              const id = `${randomBytes(8).toString('hex')}-`;
              const name = id + cutName(basename(path), NAME_MAX - id.length);
              let file: string;
              try {
                let folder = await folderForKept(keepIn);
                try {
                  await link(placed.at.real, join(folder, name));
                } catch (error) {
                  // The run's folder removed under the host (a cache cleaner):
                  // made again, once.
                  if (errorCode(error) !== 'ENOENT' || !(await isGone(folder))) throw error;
                  runFolder = null;
                  folder = await folderForKept(keepIn);
                  await link(placed.at.real, join(folder, name));
                }
                file = join(folder, name);
              } catch (error) {
                if (NO_LINK.has(errorCode(error) ?? '')) return null;
                throw error;
              }
              // The same inode as the file: its validator is the file's.
              const info = await stat(file, { bigint: true });
              const bytes: ReceivedBytes = { file, size: Number(info.size) };
              keptIssued.add(bytes);
              return { bytes, version: validatorOf(info), size: Number(info.size) };
            }),
          has: async (kept) => !isKept(kept.bytes) || !(await isGone(kept.bytes.file)),
          drop: async (kept) => {
            if (isKept(kept.bytes)) await unlink(kept.bytes.file).catch(() => undefined);
          },
        };

  async function closeKept(): Promise<void> {
    if (runFolder === null) return;
    const folder = await runFolder.catch(() => null);
    runFolder = null;
    if (folder !== null) await rm(folder, { recursive: true, force: true }).catch(() => undefined);
  }

  return {
    root,
    git,
    index,
    files,
    keep,
    closeKept,
    close,
    start,
    leadsTo,
    list,
    get,
    put,
    check,
    receivingFolder,
    freeSpace,
    receive,
    discard,
    status,
    commit,
  };
}

/** The next chunk `reader` reads, or `'idle'` when none comes within `ms`. */
async function readWithin<T>(
  reader: ReadableStreamDefaultReader<T>,
  ms: number
): Promise<Awaited<ReturnType<ReadableStreamDefaultReader<T>['read']>> | 'idle'> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      reader.read(),
      new Promise<'idle'>((done) => {
        timer = setTimeout(() => done('idle'), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** A bound in words: whole MiB or GiB, as the refusals say it. */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3 && bytes % 1024 ** 3 === 0) return `${bytes / 1024 ** 3} GiB`;
  if (bytes >= 1024 ** 2 && bytes % 1024 ** 2 === 0) return `${bytes / 1024 ** 2} MiB`;
  return `${bytes} bytes`;
}

/** Remove `folder` and the folders above it while they are empty, up to the root. */
async function pruneEmpty(root: string, folder: string): Promise<void> {
  let at = folder;
  while (at !== root && isInside(root, at)) {
    try {
      await rmdir(at);
    } catch {
      return;
    }
    at = dirname(at);
  }
}

/** Synchronous on purpose: a host knows its root before it answers anything. */
function realpathSyncChecked(root: string): string {
  const real = realpathSync(root);
  if (!statSync(real).isDirectory()) throw new Error(`${root} is not a folder`);
  return real;
}
