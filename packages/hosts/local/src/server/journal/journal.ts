// The journal: undo and redo of what the host writes, in the server's memory for
// the run. A wrapper around a `StoragePort` and two optional capabilities, git's
// index (`JournalIndex`) and what a folder knows of a file beyond its text
// (`JournalFiles`), and nothing else, so its tests run over the memory port.
//
// A writer asks `journal.port(label)` for a port whose `put` is one step. Before
// that `put` the journal reads what the step's inverse needs: the old text of a
// `write`, of a `delete` and of a `move` with content, and the index entries and
// the permission bits of the paths it deletes. The change is sent at the version
// the journal read, so a file that changed between the read and the write
// refuses the step rather than leaving a wrong inverse. A writer's own `base` of
// the text kind (a SHA-256) must be that version (for a `move`, its source's),
// or the step is refused as a conflict and nothing is written. One of the bytes
// kind (a validator, which a writer may give for a file the port reads as text)
// cannot be compared with a text read, and is sent as it is: the port checks it,
// but a file put back at it between the read and the write is written over with
// an inverse that was never the file, a race this one case leaves open. The
// step keeps its inverse, its forward changes, each touched path's version after
// it (from the `put`'s answer) and its size. A new step empties the redo side.
//
// The inverses: a `write` is a `write` of the old text; a `create` is a
// `delete`; a `move` is a `move` back, with the old text when it carried new
// text; a `delete` is a `create` of the old text.
//
// A file is kept by link (`JournalKeep`, the folder's side, which the node port
// gives) rather than read, so keeping one costs no time and no memory:
//
// - a `delete` of a file the port cannot read as text (a picture, a file over
//   2 MiB). Before the delete the folder keeps the file, and the delete is sent
//   at the kept file's bytes version, so a file replaced between the two refuses
//   the step. A writer's own `base` of the bytes kind must be the kept file's
//   version, or the step is refused as a conflict and nothing is kept; one of the
//   text kind (a SHA-256) cannot be compared with a file never read, and is sent
//   as it is. The inverse is a bytes `create` of what was kept.
// - a bytes `create`. After the write the folder keeps the new file, and the
//   step's forward change makes it again from what was kept, for redo. The
//   inverse is a `delete`, at the version the step left. A kept file whose
//   version is not the one the write answered (the file was replaced between
//   the two) is let go, and the create stands with no step, as one that cannot
//   be kept does.
//
// A kept file is the step's until the step is dropped (by the bounds, by a new
// step emptying the redo side, or by the journal emptying), and then let go. Its
// size counts against `maxKeptBytes`, and nothing against the text's bound. A
// bytes `write` is not a step: undo of an editor's save of bytes is not the
// journal's.
//
// A step that cannot be kept: one whose kept text is over `maxBytes`, or whose
// kept files are over `maxKeptBytes` (`too-large`); one with a file the port
// cannot read as text and the folder cannot keep (no capability, another file
// system), or a bytes `write` (`not-text`); or one that deletes a symbolic link
// (the port has no change that makes a link; a rename keeps it) (`link`). A rename
// of a file that is not text carries no text and is kept. A port made with
// `unkept: 'refuse'` refuses it with `HOST_CANNOT_UNDO` and its `reason`, and
// writes nothing; one made with `unkept: 'write'` writes it with no step and says
// why in `unkept`. A write with no step empties the journal, since an older step
// could no longer be undone in order (`write` is the same, for a write the
// person agreed cannot be undone). A file the read finds gone or not usable is
// the port's to refuse: one made with `unkept: 'write'` sends the call on, and
// should the file be back by then (a `git checkout` under way) it is written
// with no step; one made with `unkept: 'refuse'` answers the read's refusal
// and writes nothing.
//
// Undo writes the newest step's inverse in one `put`, each change at the version
// the step left (a `create` needs none: a path that exists refuses it), then
// gives each file it brought back the permission bits it had, and puts back the
// index entries the step's deletes removed. A refusal that means the
// file moved on (`HOST_FILE_CHANGED`, `HOST_PATH_EXISTS`, `HOST_FILE_NOT_FOUND`)
// is `HOST_UNDO_CONFLICT` with the file named; the step stays and nothing is
// written. Redo is the same with the forward changes, at the versions the undo
// left. Undo's and redo's writes go to the port itself and add no step. A step
// whose undo or redo makes a file again from one the folder kept, and that file
// is gone (removed under the host: a cache cleaner), is dropped, and answered
// `HOST_UNDO_CONFLICT` saying so with nothing written: the steps before it stay
// within reach.
//
// Every step, undo and redo runs one at a time, so a step's read and its write
// are never split by another of the journal's own.

import { fail, ok } from '@stillpointlab/common-format/app';

import { JOURNAL_MAX_BYTES, JOURNAL_MAX_KEPT_BYTES, JOURNAL_MAX_STEPS } from '../limits';

import type { JournalLabels, JournalMove, UnkeptReason } from '../../shared/journal';
import type { IndexEntry } from '../git/stage';
import type { Failure, FolderNode, Result } from '@stillpointlab/common-format/app';
import type { BytesChange, PortChange, StoragePort } from '@stillpointlab/common-format/host';

export type { IndexEntry } from '../git/stage';
export type { JournalLabels, JournalMove, UnkeptReason } from '../../shared/journal';

/**
 * Bytes a port holds itself, and not as a `Blob`: a body the node port
 * received, a file the journal's folder kept. The journal passes them to the
 * port unread, and reads only their size.
 */
export interface PortBytes {
  readonly size: number;
}

/** A bytes change whose bytes are the port's own. */
type HeldChange<C> = C extends BytesChange ? Omit<C, 'bytes'> & { bytes: PortBytes } : never;

/**
 * A change the journal passes to its port: the contract's, or a bytes change
 * whose bytes the port holds (what `receive` answered, what the folder kept).
 */
export type JournalChange = PortChange | HeldChange<BytesChange>;

/** The port the journal wraps: a `StoragePort` whose `put` also takes bytes it holds itself. */
export interface JournalStorage extends Omit<StoragePort, 'put'> {
  put(changes: readonly JournalChange[]): Promise<Result<{ versions: Record<string, string> }>>;
}

/** A file the journal's folder keeps: the same bytes, by a link, never read. */
export interface KeptFile {
  /** What a bytes `create` makes the file again from, given to the port as its `bytes`. */
  readonly bytes: PortBytes;
  /** The bytes version of the file when it was kept: what a `delete` of it is sent at. */
  readonly version: string;
  /** Its size, counted against `maxKeptBytes`. */
  readonly size: number;
}

/**
 * The folder's side of the journal: keep a file and let it go. The node port
 * gives one over a folder of the run's own, by hard link; over the memory port
 * a test gives one that keeps bytes in memory. A file is made again from one
 * kept by the port's `put`, as a `create` whose `bytes` are the kept file's.
 */
export interface JournalKeep {
  /**
   * Keep the file at `path`: `null` when it cannot be kept here (it is not a
   * file, or the link cannot be made: another file system, one with no hard
   * links).
   */
  keep(path: string): Promise<KeptFile | null>;
  /**
   * Whether a kept file is still there: `false` once it has been removed under
   * the journal (a cache cleaner), so the step that needs it cannot be taken.
   */
  has(kept: KeptFile): Promise<boolean>;
  /** Let a kept file go. */
  drop(kept: KeptFile): Promise<void>;
}

/** One write the journal can take back. */
export interface JournalStep {
  /** What the page shows: "Delete notes.md", "Inventory: add-item". */
  label: string;
  /** What undo writes. */
  inverse: JournalChange[];
  /** What redo writes. */
  forward: JournalChange[];
  /** Each touched path's version after the step (`null`: no file there). */
  after: Record<string, string | null>;
  /** The index entries the step's deletes removed, for undo to put back. */
  index?: IndexEntry[];
  /** The permission bits of the files the step deleted, for undo to set again. */
  modes?: Record<string, number>;
  /** The size, as UTF-8, of the text the step keeps (its inverse's and its forward's). */
  bytes: number;
  /** The files the step keeps by link, let go when the step is dropped. */
  kept?: KeptFile[];
  /** Their sizes, added. */
  keptBytes?: number;
}

/** What the journal needs of git's index. The node port's git supplies it. */
export interface JournalIndex {
  /** The entries a staged delete of `paths` would remove. */
  entries(paths: readonly string[]): Promise<IndexEntry[]>;
  /** Put entries back as `entries` read them. */
  restore(entries: readonly IndexEntry[]): Promise<void>;
}

/**
 * What the journal needs to know of a file that a `StoragePort` does not say.
 * The node port supplies it; without it a deleted file comes back with the
 * mode a new file gets, and a link's delete is kept as its target's text.
 */
export interface JournalFiles {
  /** A file's permission bits, `'link'` for a symbolic link, or `null` when no file is there. */
  kind(path: string): Promise<number | 'link' | null>;
  /** Set a file's permission bits; a failure is the capability's own to warn of. */
  setMode(path: string, mode: number): Promise<void>;
}

/** `HOST_CANNOT_UNDO`, with its reason. */
export type CannotUndo = Failure & { reason: UnkeptReason };

/** `HOST_UNDO_CONFLICT`, with the file that moved on, when it can be told. */
export type UndoConflict = Failure & { path?: string };

export interface JournalPortOptions {
  /**
   * A step that cannot be kept: `refuse` answers `HOST_CANNOT_UNDO` and writes
   * nothing (the explorer, which asks); `write` writes it with no step (an app's
   * op, which says so after). `write` by default.
   */
  unkept?: 'refuse' | 'write';
}

/** A port whose `put` is one step. */
export interface JournalPort extends JournalStorage {
  /** Why the last `put` was written with no step, or `null` when it was kept (or refused). */
  readonly unkept: UnkeptReason | null;
}

export interface Journal {
  /** A port whose `put` is one step, labelled `label`. */
  port(label: string, options?: JournalPortOptions): JournalPort;
  /** Write with no step, and empty the journal once it lands: a write the person agreed cannot be undone. */
  write(changes: readonly JournalChange[]): Promise<Result<{ versions: Record<string, string> }>>;
  undo(): Promise<Result<JournalMove>>;
  redo(): Promise<Result<JournalMove>>;
  labels(): JournalLabels;
  /** The steps, oldest first, and the redo side, the next to redo last: for tests. */
  steps(): { undo: readonly JournalStep[]; redo: readonly JournalStep[] };
  /** Drop every step. */
  clear(): void;
  /**
   * Run `task` between steps: after every step, undo and redo asked before it
   * has finished, and before any asked after. A commit runs here, so it never
   * lands between an undo's write and the putting back of git's index, which
   * take the port's own lock one after the other.
   */
  exclusive<T>(task: () => Promise<T>): Promise<T>;
}

export interface JournalOptions {
  port: JournalStorage;
  /** git's index, in a repository. */
  index?: JournalIndex;
  /** A file's mode and whether it is a link, over a folder. */
  files?: JournalFiles;
  /** The folder that keeps files by link: without it a file that is not text is not kept. */
  keep?: JournalKeep;
  /** The steps kept; past it the oldest go (`JOURNAL_MAX_STEPS`). */
  maxSteps?: number;
  /** The text kept, as UTF-8; past it the oldest go, and one step over it is not kept (`JOURNAL_MAX_BYTES`). */
  maxBytes?: number;
  /** The sizes of the files kept by link; past it the oldest go, and one step over it is not kept (`JOURNAL_MAX_KEPT_BYTES`). */
  maxKeptBytes?: number;
  /** The steps changed: the labels may have. */
  onChange?(): void;
}

/**
 * Whether a version is of the bytes kind: both ports quote a bytes version
 * (the node port's validator, the memory port's size and digest), and a
 * text's is bare hex.
 */
const isBytesVersion = (version: string): boolean => version.startsWith('"');

/** The refusal of a change whose file is not at the writer's base: the port's own words. */
const changedSince = (path: string): Failure =>
  fail(
    'HOST_FILE_CHANGED',
    `${JSON.stringify(path)} changed on disk after it was read; nothing was written.`
  );

/** The codes that mean a file moved on since the step. */
const CONFLICTS = new Set(['HOST_FILE_CHANGED', 'HOST_PATH_EXISTS', 'HOST_FILE_NOT_FOUND']);

/** The codes that mean a file cannot be read into the journal. */
const NOT_TEXT = new Set(['HOST_NOT_TEXT', 'HOST_FILE_TOO_LARGE']);

const KINDS = new Set(['write', 'create', 'move', 'delete']);

/** Whether each change has the shape the port takes; the port refuses one that does not. */
function wellFormed(changes: unknown): changes is readonly JournalChange[] {
  if (!Array.isArray(changes)) return false;
  return changes.every((change: unknown) => {
    if (typeof change !== 'object' || change === null) return false;
    const c = change as Record<string, unknown>;
    if (typeof c.path !== 'string' || !KINDS.has(c.kind as string)) return false;
    if (c.base !== undefined && typeof c.base !== 'string') return false;
    if (c.kind === 'write' || c.kind === 'create') {
      // Text, or bytes whose shape is the port's to check: one of the two.
      if (c.bytes === undefined) return typeof c.content === 'string';
      return c.content === undefined && typeof c.bytes === 'object' && c.bytes !== null;
    }
    if (c.kind === 'move') {
      return (
        typeof c.from === 'string' && (c.content === undefined || typeof c.content === 'string')
      );
    }
    return true;
  });
}

/** The bytes a text takes as UTF-8. */
function utf8Length(text: string): number {
  let bytes = 0;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    if (unit < 0x80) bytes += 1;
    else if (unit < 0x800) bytes += 2;
    else if (
      unit >= 0xd800 &&
      unit <= 0xdbff &&
      i + 1 < text.length &&
      (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00
    ) {
      bytes += 4;
      i += 1;
    } else bytes += 3;
  }
  return bytes;
}

const contentBytes = (changes: readonly JournalChange[]): number =>
  changes.reduce(
    (sum, change) =>
      sum + (change.kind !== 'delete' && change.content ? utf8Length(change.content) : 0),
    0
  );

/** The path a change reads its file from: a move's source, or its path. */
const sourceOf = (change: JournalChange): string =>
  change.kind === 'move' ? change.from : change.path;

/** A change without its `base`: what a step keeps, the base given when it is written. */
function bare(change: JournalChange): JournalChange {
  const { base: _base, ...rest } = change;
  return rest as JournalChange;
}

/** The changes, each at the version `versions` holds for the file it acts on (a create at none). */
function atVersions(
  changes: readonly JournalChange[],
  versions: Readonly<Record<string, string | null>>
): JournalChange[] {
  return changes.map((change) => {
    if (change.kind === 'create') return change;
    const version = versions[sourceOf(change)];
    return typeof version === 'string' ? { ...change, base: version } : change;
  });
}

/** Each touched path's version after a write: a source moved or deleted has none. */
function versionsAfter(
  changes: readonly JournalChange[],
  versions: Readonly<Record<string, string>>
): Record<string, string | null> {
  const after: Record<string, string | null> = {};
  for (const change of changes) {
    if (change.kind === 'delete') after[change.path] = null;
    else {
      if (change.kind === 'move') after[change.from] = null;
      // A moved link that leads nowhere has no version: the undo goes without a base.
      if (Object.hasOwn(versions, change.path)) after[change.path] = versions[change.path];
    }
  }
  return after;
}

/** What an undo or a redo moved and deleted, from the changes it wrote. */
function movesOf(label: string, changes: readonly JournalChange[]): JournalMove {
  return {
    label,
    moved: changes.flatMap((change) =>
      change.kind === 'move' ? [{ from: change.from, path: change.path }] : []
    ),
    deleted: changes.flatMap((change) => (change.kind === 'delete' ? [change.path] : [])),
  };
}

const deletedPaths = (changes: readonly JournalChange[]): string[] =>
  changes.flatMap((change) => (change.kind === 'delete' ? [change.path] : []));

/** The folders above a path, nearest the root first. */
function foldersOf(path: string): string[] {
  const segments = path.split('/');
  return segments.slice(1).map((_, i) => segments.slice(0, i + 1).join('/'));
}

/** The first JSON string in a message: the path a port's refusal names first. */
function quotedPath(message: string): string | undefined {
  const match = /"(?:[^"\\]|\\.)*"/.exec(message);
  if (!match) return undefined;
  try {
    return JSON.parse(match[0]) as string;
  } catch {
    return undefined;
  }
}

/** A step on the redo side: the versions and the index entries its undo left. */
interface Undone {
  step: JournalStep;
  /** Each touched path's version after the undo. */
  before: Record<string, string | null>;
  /** The index entries the undo's deletes removed (an undone create's), for redo to put back. */
  removed: IndexEntry[];
}

export function createJournal(options: JournalOptions): Journal {
  const { port, index, files, keep } = options;
  const maxSteps = options.maxSteps ?? JOURNAL_MAX_STEPS;
  const maxBytes = options.maxBytes ?? JOURNAL_MAX_BYTES;
  const maxKeptBytes = options.maxKeptBytes ?? JOURNAL_MAX_KEPT_BYTES;
  const done: JournalStep[] = [];
  const undone: Undone[] = [];
  let queue: Promise<unknown> = Promise.resolve();

  /** Run `task` after every step, undo and redo before it. */
  function exclusive<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task);
    queue = run.catch(() => undefined);
    return run;
  }

  const changed = () => options.onChange?.();

  /** Let kept files go; a failure is the folder's (it empties at the host's stop). */
  function dropKept(kept: readonly KeptFile[] | undefined): void {
    if (!keep || !kept) return;
    for (const file of kept) void keep.drop(file).catch(() => undefined);
  }

  /** Empty the redo side, letting its kept files go. */
  function clearUndone(): void {
    for (const entry of undone.splice(0)) dropKept(entry.step.kept);
  }

  function clear(): void {
    if (done.length === 0 && undone.length === 0) return;
    for (const dropped of done.splice(0)) dropKept(dropped.kept);
    clearUndone();
    changed();
  }

  /** Drop the oldest steps past any limit, and their kept files. */
  function trim(): void {
    let bytes = done.reduce((sum, step) => sum + step.bytes, 0);
    let keptBytes = done.reduce((sum, step) => sum + (step.keptBytes ?? 0), 0);
    while (
      done.length > 0 &&
      (done.length > maxSteps || bytes > maxBytes || keptBytes > maxKeptBytes)
    ) {
      const dropped = done.shift()!;
      bytes -= dropped.bytes;
      keptBytes -= dropped.keptBytes ?? 0;
      dropKept(dropped.kept);
    }
  }

  /** Keep a file by link; `null` without the folder, or when it cannot (another file system). */
  async function keepFile(path: string): Promise<KeptFile | null> {
    if (!keep) return null;
    try {
      return await keep.keep(path);
    } catch {
      return null;
    }
  }

  /**
   * The index entries a write's deletes will remove; none without an index. A
   * read that fails keeps none: the write still lands, and undo leaves those
   * files untracked.
   */
  async function entriesFor(changes: readonly JournalChange[]): Promise<IndexEntry[]> {
    const paths = deletedPaths(changes);
    if (!index || paths.length === 0) return [];
    try {
      return await index.entries(paths);
    } catch {
      return [];
    }
  }

  /** Put entries back; the index says why when it cannot (the write stands either way). */
  async function restore(entries: readonly IndexEntry[]): Promise<void> {
    if (!index || entries.length === 0) return;
    try {
      await index.restore(entries);
    } catch {
      // the index's own warning says so
    }
  }

  /** What `files` says of a path; `null` without the capability, or when it cannot say. */
  async function kindOf(path: string): Promise<number | 'link' | null> {
    if (!files) return null;
    try {
      return await files.kind(path);
    } catch {
      return null;
    }
  }

  /** Give the files an undo's creates brought back the modes the step kept. */
  async function setModes(
    created: readonly JournalChange[],
    modes: Readonly<Record<string, number>> | undefined
  ): Promise<void> {
    if (!files || !modes) return;
    for (const change of created) {
      if (change.kind !== 'create' || !Object.hasOwn(modes, change.path)) continue;
      try {
        await files.setMode(change.path, modes[change.path]);
      } catch {
        // the capability's own warning says so; the text is back either way
      }
    }
  }

  /** A write with no step: the journal empties once it lands. */
  async function unjournaled(
    changes: readonly JournalChange[]
  ): Promise<Result<{ versions: Record<string, string> }>> {
    const written = await port.put(changes);
    if (written.ok) clear();
    return written;
  }

  /**
   * What a step's inverse needs, read (or kept by link); or why the step cannot
   * be kept, or `port` to let the port refuse. On any answer but a step, what
   * was kept on the way is let go.
   */
  async function plan(changes: readonly JournalChange[]): Promise<
    | {
        kind: 'step';
        forward: JournalChange[];
        sent: JournalChange[];
        inverse: JournalChange[];
        modes: Record<string, number>;
        kept: KeptFile[];
        keptBytes: number;
        /** The paths a bytes `create` writes, kept once written. */
        keepAfter: string[];
      }
    | { kind: 'unkept'; reason: UnkeptReason; path?: string }
    | { kind: 'port'; failure: Failure }
    | { kind: 'refused'; failure: Failure }
  > {
    const sent: JournalChange[] = [];
    const inverse: JournalChange[] = [];
    const modes: Record<string, number> = {};
    const kept: KeptFile[] = [];
    const keepAfter: string[] = [];
    let keptBytes = 0;
    const giveUp = <T>(answer: T): T => {
      dropKept(kept);
      return answer;
    };
    for (const change of changes) {
      if (change.kind === 'create') {
        sent.push(change);
        inverse.unshift({ kind: 'delete', path: change.path });
        if (change.bytes !== undefined) {
          keepAfter.push(change.path);
          keptBytes += change.bytes.size;
        }
        continue;
      }
      if (change.kind === 'move' && change.content === undefined) {
        sent.push(change);
        inverse.unshift({ kind: 'move', from: change.path, path: change.from });
        continue;
      }
      // An editor's save of bytes is not undone here: no step.
      if (change.kind === 'write' && change.bytes !== undefined) {
        return giveUp({ kind: 'unkept', reason: 'not-text', path: change.path });
      }
      if (change.kind === 'delete') {
        // A link cannot be made again, and its target's text is not the link.
        const kind = await kindOf(change.path);
        if (kind === 'link') return giveUp({ kind: 'unkept', reason: 'link', path: change.path });
        if (kind !== null) modes[change.path] = kind;
      }
      // A write, a delete, or a move with new text: the old text is read first.
      let read: Awaited<ReturnType<StoragePort['get']>>;
      try {
        read = await port.get(sourceOf(change));
      } catch {
        // A file the port cannot open (no permission to read it) cannot be kept
        // either. Whether it can be written is the port's to say.
        return giveUp({ kind: 'unkept', reason: 'not-text', path: sourceOf(change) });
      }
      if (!read.ok) {
        if (NOT_TEXT.has(read.code)) {
          // A delete of a file that is not text: the folder keeps it by link,
          // and the delete goes at the kept file's version, so a file replaced
          // between the two refuses the step.
          const file = change.kind === 'delete' ? await keepFile(change.path) : null;
          if (file === null) {
            return giveUp({ kind: 'unkept', reason: 'not-text', path: sourceOf(change) });
          }
          kept.push(file);
          keptBytes += file.size;
          // A writer's base of the bytes kind must be what was kept: the delete
          // is sent at it, and a file at that version put there after the keep
          // would be deleted with another file kept for its undo.
          if (
            change.base !== undefined &&
            isBytesVersion(change.base) &&
            change.base !== file.version
          ) {
            return giveUp({ kind: 'refused', failure: changedSince(change.path) });
          }
          sent.push({ ...change, base: change.base ?? file.version } as JournalChange);
          inverse.unshift({ kind: 'create', path: change.path, bytes: file.bytes });
          continue;
        }
        // Missing, or not a usable path: the port refuses the call as it would anyway.
        return giveUp({ kind: 'port', failure: read });
      }
      // A writer's base of the text kind must be what was read: sent at it, a
      // file put back at that version after the read would be written over with
      // an inverse that was never the file. A move's base is its source's, the
      // path read. One of the bytes kind (a validator, which a writer may give
      // for a file the port reads as text) cannot be compared with a text read,
      // and is sent as it is: the port checks it, and the race stays open there.
      const base = change.base;
      if (base !== undefined && !isBytesVersion(base) && base !== read.version) {
        return giveUp({ kind: 'refused', failure: changedSince(sourceOf(change)) });
      }
      sent.push({
        ...change,
        base: base !== undefined && isBytesVersion(base) ? base : read.version,
      } as JournalChange);
      if (change.kind === 'write') {
        inverse.unshift({ kind: 'write', path: change.path, content: read.text });
      } else if (change.kind === 'delete') {
        inverse.unshift({ kind: 'create', path: change.path, content: read.text });
      } else {
        inverse.unshift({ kind: 'move', from: change.path, path: change.from, content: read.text });
      }
    }
    return {
      kind: 'step',
      forward: changes.map(bare),
      sent,
      inverse,
      modes,
      kept,
      keptBytes,
      keepAfter,
    };
  }

  async function step(
    label: string,
    changes: readonly JournalChange[],
    mode: 'refuse' | 'write',
    told: (reason: UnkeptReason | null) => void
  ): Promise<Result<{ versions: Record<string, string> }>> {
    told(null);
    // A malformed call, or an empty one, is the port's to answer.
    if (!wellFormed(changes) || changes.length === 0) return port.put(changes);

    const planned = await plan(changes);
    if (planned.kind === 'refused') return planned.failure;
    if (planned.kind === 'port') {
      // A writer that asked to be asked is never written with no step: the
      // read's refusal is the answer, what the port says of the file as it was
      // read, and nothing is written.
      if (mode === 'refuse') return planned.failure;
      const written = await port.put(changes);
      // Only a race lands here (the file came back between the read and the write).
      if (written.ok) {
        clear();
        told('not-text');
      }
      return written;
    }
    let unkept: { reason: UnkeptReason; path?: string } | null =
      planned.kind === 'unkept' ? planned : null;
    let bytes = 0;
    if (planned.kind === 'step') {
      bytes = contentBytes(planned.inverse) + contentBytes(planned.forward);
      if (bytes > maxBytes || planned.keptBytes > maxKeptBytes) {
        unkept = { reason: 'too-large' };
        dropKept(planned.kept);
      }
    }
    if (unkept) {
      if (mode === 'refuse') {
        const failure: CannotUndo = {
          ...fail(
            'HOST_CANNOT_UNDO',
            unkept.reason === 'too-large'
              ? `This is too large to undo: the journal keeps at most ${Math.round(maxBytes / 1024 / 1024)} MiB of text and ${Math.round(maxKeptBytes / 1024 / 1024)} MiB of other files. Send it again with "unjournaled": true to write it anyway.`
              : unkept.reason === 'link'
                ? `${JSON.stringify(unkept.path)} is a symbolic link, so deleting it cannot be undone. Send it again with "unjournaled": true to write it anyway.`
                : `${JSON.stringify(unkept.path)} is not text and cannot be kept on this disk, is over 2 MiB, or cannot be read, so deleting it cannot be undone. Send it again with "unjournaled": true to write it anyway.`
          ),
          reason: unkept.reason,
        };
        return failure;
      }
      const written = await unjournaled(changes);
      if (written.ok) told(unkept.reason);
      return written;
    }
    const kept = planned as Extract<typeof planned, { kind: 'step' }>;

    const entries = await entriesFor(kept.sent);
    let written: Awaited<ReturnType<JournalStorage['put']>>;
    try {
      written = await port.put(kept.sent);
    } catch (error) {
      // A port that throws in place of answering wrote nothing the step keeps.
      dropKept(kept.kept);
      throw error;
    }
    if (!written.ok) {
      dropKept(kept.kept);
      return written;
    }
    // A bytes create is kept once written, and redone from what was kept: the
    // bytes it was sent with may be gone (a body the port received is the file
    // now). One that cannot be kept stands, with no step, and so does one whose
    // file was replaced between the write and the keep: what was kept is not
    // what the step wrote.
    let forward = kept.forward;
    for (const path of kept.keepAfter) {
      const file = await keepFile(path);
      if (file === null || file.version !== written.versions[path]) {
        if (file !== null) dropKept([file]);
        dropKept(kept.kept);
        clear();
        told('not-text');
        return written;
      }
      kept.kept.push(file);
      forward = forward.map((change) =>
        change.kind === 'create' && change.path === path
          ? { kind: 'create', path, bytes: file.bytes }
          : change
      );
    }
    clearUndone();
    done.push({
      label,
      inverse: kept.inverse,
      forward,
      after: versionsAfter(kept.sent, written.versions),
      ...(entries.length > 0 ? { index: entries } : {}),
      ...(Object.keys(kept.modes).length > 0 ? { modes: kept.modes } : {}),
      bytes,
      ...(kept.kept.length > 0
        ? { kept: kept.kept, keptBytes: kept.kept.reduce((sum, file) => sum + file.size, 0) }
        : {}),
    });
    trim();
    changed();
    return written;
  }

  /** The file that refuses `changes` now, when the listing and the reads can tell. */
  async function culprit(changes: readonly JournalChange[]): Promise<string | undefined> {
    let nodes: FolderNode[];
    try {
      nodes = await port.list();
    } catch {
      return undefined;
    }
    const files = new Set(nodes.filter((node) => node.type === 'blob').map((node) => node.path));
    const folders = new Set(nodes.filter((node) => node.type === 'tree').map((node) => node.path));
    const taken = (path: string): boolean =>
      files.has(path) || folders.has(path) || foldersOf(path).some((folder) => files.has(folder));
    for (const change of changes) {
      if (change.kind === 'create') {
        if (taken(change.path)) return change.path;
        continue;
      }
      const source = sourceOf(change);
      if (!files.has(source)) return source;
      if (change.kind === 'move' && taken(change.path)) return change.path;
      if (change.base !== undefined) {
        const read = await port.get(source);
        if (read.ok && read.version !== change.base) return source;
      }
    }
    return undefined;
  }

  /** Write one side's changes at the versions it holds; a conflict names the file. */
  async function take(
    label: string,
    changes: readonly JournalChange[],
    versions: Readonly<Record<string, string | null>>,
    what: 'undo' | 'redo'
  ): Promise<Result<{ versions: Record<string, string>; removed: IndexEntry[] }>> {
    const sent = atVersions(changes, versions);
    const removed = await entriesFor(sent);
    const written = await port.put(sent);
    if (written.ok) return ok({ versions: written.versions, removed });
    if (!CONFLICTS.has(written.code)) return written;
    const path = (await culprit(sent)) ?? quotedPath(written.message);
    const verb = what === 'undo' ? 'undone' : 'done again';
    const why =
      written.code === 'HOST_PATH_EXISTS'
        ? `there is a file at ${JSON.stringify(path)} now`
        : written.code === 'HOST_FILE_NOT_FOUND'
          ? `${JSON.stringify(path)} is gone`
          : `${JSON.stringify(path)} changed since`;
    const conflict: UndoConflict = {
      ...fail(
        'HOST_UNDO_CONFLICT',
        path === undefined
          ? `${JSON.stringify(label)} cannot be ${verb}: a file it touches changed since. Nothing was written.`
          : `${JSON.stringify(label)} cannot be ${verb}: ${why}. Nothing was written.`
      ),
      ...(path === undefined ? {} : { path }),
    };
    return conflict;
  }

  /**
   * Whether a file `changes` make again from what `step` kept is gone from the
   * folder that kept it: `false` when the folder cannot say.
   */
  async function keptGone(step: JournalStep, changes: readonly JournalChange[]): Promise<boolean> {
    if (!keep || !step.kept) return false;
    for (const file of step.kept) {
      if (!changes.some((change) => change.kind === 'create' && change.bytes === file.bytes)) {
        continue;
      }
      try {
        if (!(await keep.has(file))) return true;
      } catch {
        // The folder cannot say: the port's write will.
      }
    }
    return false;
  }

  /** The refusal of a step dropped because a file it kept is gone. */
  const droppedForGone = (label: string, what: 'undo' | 'redo'): UndoConflict =>
    fail(
      'HOST_UNDO_CONFLICT',
      `${JSON.stringify(label)} cannot be ${what === 'undo' ? 'undone' : 'done again'}: the file kept for it is gone from the journal's folder, so the step was dropped. Nothing was written.`
    );

  function undo(): Promise<Result<JournalMove>> {
    return exclusive(async () => {
      const last = done.at(-1);
      if (!last) return fail('HOST_NOTHING_TO_UNDO', 'There is nothing to undo.');
      if (await keptGone(last, last.inverse)) {
        // Dropped, so the steps before it can still be undone.
        done.pop();
        dropKept(last.kept);
        changed();
        return droppedForGone(last.label, 'undo');
      }
      const taken = await take(last.label, last.inverse, last.after, 'undo');
      if (!taken.ok) return taken;
      done.pop();
      undone.push({
        step: last,
        before: versionsAfter(atVersions(last.inverse, last.after), taken.versions),
        removed: taken.removed,
      });
      changed();
      // Before the index, so git finds each file at the mode its entry holds.
      await setModes(last.inverse, last.modes);
      // A move needs nothing: the port moved its entry with it.
      await restore(last.index ?? []);
      return ok(movesOf(last.label, last.inverse));
    });
  }

  function redo(): Promise<Result<JournalMove>> {
    return exclusive(async () => {
      const next = undone.at(-1);
      if (!next) return fail('HOST_NOTHING_TO_REDO', 'There is nothing to redo.');
      const { step: last, before, removed } = next;
      if (await keptGone(last, last.forward)) {
        undone.pop();
        dropKept(last.kept);
        changed();
        return droppedForGone(last.label, 'redo');
      }
      const taken = await take(last.label, last.forward, before, 'redo');
      if (!taken.ok) return taken;
      undone.pop();
      const { index: _index, ...rest } = last;
      done.push({
        ...rest,
        after: versionsAfter(atVersions(last.forward, before), taken.versions),
        ...(taken.removed.length > 0 ? { index: taken.removed } : {}),
      });
      changed();
      await restore(removed);
      return ok(movesOf(last.label, last.forward));
    });
  }

  return {
    port(label, portOptions = {}) {
      const mode = portOptions.unkept ?? 'write';
      let unkept: UnkeptReason | null = null;
      return {
        list: () => port.list(),
        get: (path) => port.get(path),
        status: () => port.status(),
        put: (changes) =>
          exclusive(() =>
            step(label, changes, mode, (reason) => {
              unkept = reason;
            })
          ),
        get unkept() {
          return unkept;
        },
      };
    },
    write: (changes) => exclusive(() => unjournaled(changes)),
    undo,
    redo,
    labels: () => ({
      undo: done.at(-1)?.label ?? null,
      redo: undone.at(-1)?.step.label ?? null,
    }),
    steps: () => ({ undo: [...done], redo: undone.map((entry) => entry.step) }),
    clear,
    exclusive,
  };
}
