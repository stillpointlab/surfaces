// The watcher: tells a listener when the folder's files change on disk.
//
// It watches each listed folder on its own (`fs.watch` without `recursive`), not
// the root recursively. On Linux, Node's recursive watch walks every folder,
// `node_modules` and ignored build output included, and it watches each file by
// itself, so a file an editor or git replaces by a rename goes silent after the
// first save. A watch on a folder reports a name whatever happens to it, so this
// one does not. The folders are those the listing derives, re-derived whenever
// the list changes, so what git ignores is never watched.
//
// Events within `BURST_MS` of each other (and at most `BURST_MAX_MS` apart) make
// one burst. A burst that saw a name appear or go lists the folder again, and
// sends `listed` when the set of paths changed. Then it sends `changed` with the
// listed files whose contents changed, appeared or went. Names nothing lists (a
// write's temporary file, an ignored log) are passed over.
//
// A watch is on a folder, not on its path: one removed and made again within a
// burst (`git rebase`, a checkout between branches that differ by it) is a new
// folder under the old watch's path, and the old watch hears nothing more. So a
// burst in which a watched folder's own name came or went, as its parent's watch
// reports it, opens that folder's watch again, and those under it, and says the
// files in them changed, since what happened there meanwhile went unheard. Each
// watch also keeps its folder's identity (device and inode) for what no parent
// reports, the root made again. Identity alone would not do: a file system may
// give a folder made right after a removal the same inode.
//
// macOS loses events around a watch that opens or closes. Node keeps one event
// stream for all its watches and starts another in its place for each change:
// what happens before the new stream listens is never told, and nor is what the
// old one had yet to deliver. So there the watcher keeps a stamp of each file and
// watched folder, and `RECHECK_MS` after its watches last changed it stamps them
// again. What differs joins a burst, as if a watch had told it. A new stream may
// also tell what happened just before it: a file whose stamp has not moved since
// it was last told of is passed over.
//
// A folder outside the tree (git's own, for its `HEAD` and `index`) is watched
// with `watchNames`, which calls back once per burst that touched one of the names.

import { lstatSync, statSync, watch } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';

import { BURST_MAX_MS, BURST_MS, RECHECK_MS } from './limits';
import { isGitName, TEMP_NAME } from './paths';

import type { FolderNode } from '@stillpointlab/common-format/app';
import type { HostEvent } from '@stillpointlab/common-format/host';
import type { BigIntStats, FSWatcher } from 'node:fs';

export interface FolderWatcherOptions {
  /** The root's real path. */
  root: string;
  /** The listing, as the port answers it. */
  list(): Promise<FolderNode[]>;
  /** Where events go. */
  send(event: HostEvent): void;
  /** Something the watcher could not do (the system's watch limit, say). The default prints it. */
  warn?(message: string): void;
  burstMs?: number;
  burstMaxMs?: number;
  /**
   * How long after its watches change the watcher looks for what they missed;
   * `null` for never. The default is `RECHECK_MS` on macOS, and never elsewhere.
   */
  recheckMs?: number | null;
  /** Opens a watch on one folder. The default is `fs.watch`; a test passes one that hears nothing. */
  open?(folder: string, heard: (type: string, name: string | Buffer | null) => void): FSWatcher;
}

export interface FolderWatcher {
  /** Resolves once the first listing is taken and its folders are watched. */
  readonly ready: Promise<void>;
  /** How many folders are watched now, the tree's and `watchNames`'s. */
  readonly watched: number;
  /**
   * Watch some names in one folder, anywhere (git's folder, for `HEAD` and
   * `index`): `onChange` runs once per burst that touched one. Returns a function
   * that stops it.
   */
  watchNames(folder: string, names: readonly string[], onChange: () => void): () => void;
  close(): void;
}

interface Pending {
  /** Paths under the root, with whether a name appeared or went (`rename`) or only changed. */
  paths: Map<string, 'rename' | 'change'>;
  relist: boolean;
  named: Set<NameWatch>;
}

interface NameWatch {
  names: ReadonlySet<string>;
  onChange: () => void;
  /** Each name's stamp when its change was last told. Empty without the recheck. */
  stamps: Map<string, string | null>;
}

export function createFolderWatcher(options: FolderWatcherOptions): FolderWatcher {
  const { root } = options;
  const burstMs = options.burstMs ?? BURST_MS;
  const burstMaxMs = options.burstMaxMs ?? BURST_MAX_MS;
  const recheckMs =
    options.recheckMs !== undefined
      ? options.recheckMs
      : process.platform === 'darwin'
        ? RECHECK_MS
        : null;
  const open = options.open ?? ((folder, heard) => watch(folder, { persistent: false }, heard));
  const warn = options.warn ?? ((message: string) => console.warn(`surfaces: ${message}`));

  /** Every open watch, by absolute folder. */
  const watches = new Map<string, FSWatcher>();
  /** The folder each watch was opened on (its device and inode), by absolute folder. */
  const identities = new Map<string, string>();
  /** The tree's folders, absolute to relative ('' for the root). */
  let treeFolders = new Map<string, string>();
  /** Watches outside the tree, by absolute folder. */
  const nameWatches = new Map<string, Set<NameWatch>>();
  /** The files the last listing had. */
  let files = new Set<string>();
  let folders = new Set<string>();
  let watchFolders = new Set<string>();
  /**
   * Each listed file and watched folder ('' the root) as it was when last told
   * of, by relative path. Empty without the recheck.
   */
  const stamps = new Map<string, string | null>();
  let recheckTimer: ReturnType<typeof setTimeout> | null = null;

  let pending: Pending = { paths: new Map(), relist: false, named: new Set() };
  let timer: ReturnType<typeof setTimeout> | null = null;
  let burstStart = 0;
  let flushing: Promise<void> = Promise.resolve();
  let closed = false;
  let warnedLimit = false;

  function onRaw(folder: string, type: string, name: string | Buffer | null): void {
    if (closed) return;
    const named = name === null ? null : String(name);
    const rel = treeFolders.get(folder);
    if (rel !== undefined) {
      if (named === null) {
        pending.relist = true;
      } else if (!isGitName(named) && !TEMP_NAME.test(named)) {
        const path = rel === '' ? named : `${rel}/${named}`;
        const kind =
          type === 'rename' || pending.paths.get(path) === 'rename' ? 'rename' : 'change';
        pending.paths.set(path, kind);
        if (kind === 'rename' || !files.has(path)) pending.relist = true;
      }
    }
    for (const watch of nameWatches.get(folder) ?? []) {
      if (named === null || watch.names.has(named)) pending.named.add(watch);
    }
    schedule();
  }

  function schedule(): void {
    const now = Date.now();
    if (timer === null) burstStart = now;
    else clearTimeout(timer);
    const wait = Math.max(0, Math.min(burstMs, burstStart + burstMaxMs - now));
    timer = setTimeout(() => {
      timer = null;
      const burst = pending;
      pending = { paths: new Map(), relist: false, named: new Set() };
      flushing = flushing.then(() => flush(burst)).catch((error: unknown) => warn(String(error)));
    }, wait);
  }

  /** Stamp these again, before what they hold is read or told, so a later change differs. */
  async function stamp(paths: readonly string[]): Promise<void> {
    await stampMoved(paths);
  }

  /** The same, answering the paths whose stamp moved: every one without the recheck. */
  async function stampMoved(paths: readonly string[]): Promise<string[]> {
    if (recheckMs === null) return [...paths];
    const now = await stampsOf(root, paths);
    const moved = paths.filter((path, index) => stamps.get(path) !== now[index]);
    paths.forEach((path, index) => stamps.set(path, now[index]));
    return moved;
  }

  /** Stamp a name watch's names again; whether one moved (always, without the recheck). */
  function stampNames(folder: string, entry: NameWatch): boolean {
    if (recheckMs === null) return true;
    let moved = false;
    for (const name of entry.names) {
      const now = stampOf(join(folder, name));
      if (entry.stamps.get(name) !== now) moved = true;
      entry.stamps.set(name, now);
    }
    return moved;
  }

  /** The watches changed: look again once they have settled. */
  function scheduleRecheck(): void {
    if (recheckMs === null || closed) return;
    if (recheckTimer !== null) clearTimeout(recheckTimer);
    recheckTimer = setTimeout(() => {
      recheckTimer = null;
      flushing = flushing.then(recheck).catch((error: unknown) => warn(String(error)));
    }, recheckMs);
  }

  /** Put what changed with no word from a watch into the pending burst. */
  async function recheck(): Promise<void> {
    if (closed) return;
    const paths = ['', ...watchFolders, ...files];
    const now = await stampsOf(root, paths);
    if (closed) return;
    let missed = false;
    paths.forEach((path, index) => {
      if (stamps.get(path) === now[index]) return;
      missed = true;
      // A folder's stamp moves when a name in it comes or goes; so does a file's that went.
      if (!files.has(path) || now[index] === null) pending.relist = true;
      if (files.has(path) && !pending.paths.has(path)) pending.paths.set(path, 'change');
    });
    for (const [folder, entries] of nameWatches) {
      for (const entry of entries) {
        for (const name of entry.names) {
          if (entry.stamps.get(name) === stampOf(join(folder, name))) continue;
          missed = true;
          pending.named.add(entry);
        }
      }
    }
    if (missed) schedule();
  }

  async function flush(burst: Pending): Promise<void> {
    if (closed) return;
    let nextFiles = files;
    let listed = false;
    if (burst.relist) {
      await stamp(['', ...watchFolders]);
      const nodes = await options.list();
      if (closed) return;
      const next = split(nodes);
      listed = !sameSet(files, next.files) || !sameSet(folders, next.folders);
      nextFiles = next.files;
      if (listed) {
        folders = next.folders;
        watchFolders = next.watch;
        syncTree();
      }
    }
    const told = new Set<string>();
    for (const path of burst.paths.keys()) {
      if (files.has(path) || nextFiles.has(path)) told.add(path);
    }
    if (burst.relist) {
      // A folder made again under a watched path: its files may be other files.
      const remade = new Set(watchAgainWhereRemade(burst.paths));
      if (remade.size > 0) {
        for (const path of nextFiles) {
          const cut = path.lastIndexOf('/');
          if (remade.has(cut < 0 ? '' : path.slice(0, cut))) told.add(path);
        }
      }
    }
    const touched = new Set(await stampMoved([...told]));
    if (closed) return;
    if (listed) {
      for (const path of nextFiles) if (!files.has(path)) touched.add(path);
      for (const path of files) if (!nextFiles.has(path)) touched.add(path);
    }
    files = nextFiles;
    await stamp([...touched]);
    if (closed) return;
    if (listed) {
      for (const path of stamps.keys()) {
        if (path !== '' && !files.has(path) && !watchFolders.has(path)) stamps.delete(path);
      }
      options.send({ type: 'listed' });
    }
    if (touched.size > 0) options.send({ type: 'changed', paths: [...touched].sort() });
    for (const [folder, entries] of nameWatches) {
      for (const entry of [...entries]) {
        if (burst.named.has(entry) && stampNames(folder, entry)) entry.onChange();
      }
    }
  }

  /** Open and close watches so they match the tree's folders and the named ones. */
  function syncTree(): void {
    const next = new Map<string, string>([[root, '']]);
    for (const folder of watchFolders) next.set(join(root, folder), folder);
    treeFolders = next;
    syncWatches();
  }

  /** The folder at a path, as the system names it; `null` when there is none. */
  function identityOf(folder: string): string | null {
    try {
      const stat = statSync(folder);
      return stat.isDirectory() ? `${stat.dev}:${stat.ino}` : null;
    } catch {
      return null;
    }
  }

  /**
   * Close each watch whose folder's name came or went in the burst (or a folder
   * above it did), or whose path holds another folder now, or none, and open
   * watches again. Answers the tree's folders (relative, `''` the root) that
   * were made again.
   */
  function watchAgainWhereRemade(paths: Pending['paths']): string[] {
    const cameOrWent = [...paths].filter(([, kind]) => kind === 'rename').map(([path]) => path);
    const remade: string[] = [];
    for (const [folder, watcher] of watches) {
      const rel = treeFolders.get(folder);
      const now = identityOf(folder);
      const named =
        rel !== undefined && cameOrWent.some((path) => rel === path || rel.startsWith(`${path}/`));
      if (!named && now === identities.get(folder)) continue;
      watcher.close();
      watches.delete(folder);
      identities.delete(folder);
      if (now !== null && rel !== undefined) remade.push(rel);
    }
    syncWatches();
    return remade;
  }

  function syncWatches(): void {
    let moved = false;
    const wanted = new Set([...treeFolders.keys(), ...nameWatches.keys()]);
    for (const [folder, watcher] of watches) {
      if (!wanted.has(folder)) {
        moved = true;
        watcher.close();
        watches.delete(folder);
        identities.delete(folder);
      }
    }
    for (const folder of wanted) {
      if (watches.has(folder)) continue;
      try {
        const watcher = open(folder, (type, name) => onRaw(folder, type, name));
        moved = true;
        // A watched folder that goes away errors on some systems; its parent reports it.
        watcher.on('error', () => {
          watcher.close();
          if (watches.get(folder) === watcher) {
            watches.delete(folder);
            identities.delete(folder);
          }
        });
        watches.set(folder, watcher);
        const identity = identityOf(folder);
        if (identity !== null) identities.set(folder, identity);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'ENOENT' || code === 'ENOTDIR') continue;
        if ((code === 'ENOSPC' || code === 'EMFILE') && !warnedLimit) {
          warnedLimit = true;
          warn(
            `the system's limit on watched folders was reached (${code}); changes in some folders will not show until the page reloads.`
          );
          continue;
        }
        if (code !== 'ENOSPC' && code !== 'EMFILE')
          warn(`could not watch ${folder}: ${String(error)}`);
      }
    }
    if (moved) scheduleRecheck();
  }

  const ready = (async () => {
    const first = split(await options.list());
    if (closed) return;
    files = first.files;
    folders = first.folders;
    watchFolders = first.watch;
    await stamp(['', ...watchFolders, ...files]);
    if (closed) return;
    syncTree();
  })();

  return {
    ready,
    get watched() {
      return watches.size;
    },
    watchNames(folder, names, onChange) {
      const entry: NameWatch = { names: new Set(names), onChange, stamps: new Map() };
      stampNames(folder, entry);
      const set = nameWatches.get(folder) ?? new Set<NameWatch>();
      set.add(entry);
      nameWatches.set(folder, set);
      syncWatches();
      return () => {
        set.delete(entry);
        if (set.size === 0) nameWatches.delete(folder);
        syncWatches();
      };
    },
    close() {
      closed = true;
      if (timer !== null) clearTimeout(timer);
      if (recheckTimer !== null) clearTimeout(recheckTimer);
      for (const watcher of watches.values()) watcher.close();
      watches.clear();
    },
  };
}

/**
 * The listing's files and folders, and the folders to watch: those that hold a
 * listed file. A folder listed with nothing under it (a submodule, a nested
 * repository) is not watched: git lists it as one entry, and the host leaves it alone.
 */
function split(nodes: readonly FolderNode[]): {
  files: Set<string>;
  folders: Set<string>;
  watch: Set<string>;
} {
  const files = new Set<string>();
  const folders = new Set<string>();
  const watch = new Set<string>();
  for (const node of nodes) {
    if (node.type === 'tree') {
      folders.add(node.path);
      continue;
    }
    files.add(node.path);
    for (let cut = node.path.lastIndexOf('/'); cut > 0; cut = node.path.lastIndexOf('/', cut - 1)) {
      const folder = node.path.slice(0, cut);
      if (watch.has(folder)) break;
      watch.add(folder);
    }
  }
  return { files, folders, watch };
}

function sameSet(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const item of a) if (!b.has(item)) return false;
  return true;
}

/**
 * What tells one state of a file or folder from another: its inode, size and
 * time of change to its contents. Not its `ctime`, which the journal's links
 * move. `null` when nothing is there.
 */
function stampFrom(info: BigIntStats): string {
  return `${info.ino}:${info.size}:${info.mtimeNs}`;
}

function stampOf(path: string): string | null {
  try {
    return stampFrom(lstatSync(path, { bigint: true }));
  } catch {
    return null;
  }
}

/** The stamps of paths under `root`, in their order, in batches as the listing reads them. */
async function stampsOf(root: string, paths: readonly string[]): Promise<Array<string | null>> {
  const found: Array<string | null> = [];
  for (let start = 0; start < paths.length; start += 256) {
    const batch = paths.slice(start, start + 256);
    found.push(
      ...(await Promise.all(
        batch.map((path) => lstat(join(root, path), { bigint: true }).then(stampFrom, () => null))
      ))
    );
  }
  return found;
}
