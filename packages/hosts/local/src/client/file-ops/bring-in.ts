/// <reference lib="dom" />

// A file brought into the served folder: dropped on the tree, pasted into it
// while the focus is there, or picked with "Add files…". Each file is one
// `putBytes` create, sent one after another in the order the browser gave them,
// so several are not all or none: the notice says what landed and what did not.
// Each create is a step of the host's journal, so Undo takes the files back one
// at a time. The host does not read what a file is: any file comes in.
//
// What is here, so a test hands it files and a folder with no drag or clipboard:
// - `broughtFrom`: what a drop or a paste carries, as files and folders;
// - `nameProblem` and `freeName`: a name the host would refuse, and a free name
//   beside a taken one (`image.png`, then `image 2.png`);
// - the run: the files on their way, the notice's line with Cancel, the next
//   drop waiting its turn, and what landed listed, shown and, for one, opened in
//   its Preview with the focus on its row;
// - the page-wide guard: a drag of files that misses the tree is cancelled, so
//   the browser does not leave the page to show the file.

import { carriesFiles } from '../tree/host-file-tree';
import { words } from '../words';

import { isWithin, pathProblem, type ListingIndex } from './paths';

import type { Address } from '../address';
import type { Notice } from '../apps/app-pane';
import type { HostClient } from '../host-client';
import type { HostFileTree, TreeFilesDetail } from '../tree/host-file-tree';

/** One thing a drop, a paste or a pick carries: a file, or a folder, which is not brought in. */
export type Brought = { kind: 'file'; file: File } | { kind: 'folder'; name: string };

/**
 * A notice with a button of its own in place of the close button: a run's
 * Cancel. `ongoing` marks a run's line while it is on its way: a notice from
 * elsewhere meanwhile shows under it, and the line and its button stay.
 */
export interface ActionNotice extends Notice {
  action?: { label: string; run(): void };
  ongoing?: boolean;
}

export interface BringInContext {
  client: Pick<HostClient, 'putBytes' | 'probe'>;
  tree: HostFileTree;
  /** The listing the tree shows. */
  listing(): ListingIndex;
  /** List the folder again. */
  refresh(): Promise<void>;
  /** Open what an address names, asking first when edits would be lost. */
  navigate(address: Address, how: 'push', focus: boolean): Promise<boolean>;
  /** Show a line in the page's one notice: the run's line, or what it says at its end. */
  notify(notice: ActionNotice): void;
  /** The label of the app whose locked files hold `path`, or null. */
  lockedBy(path: string): string | null;
  /** Whether Undo has a step, as the page last read the journal. */
  undoable(): boolean;
  /** Whether the folder is a git repository, whose listing leaves out what git ignores. */
  inRepository(): boolean;
}

export interface BringIn {
  /**
   * Bring files into `folder`. While a run is on its way they wait behind it;
   * settles when the run that sends them is over.
   */
  add(folder: string, items: readonly Brought[]): Promise<void>;
  /** Open the browser's own file dialog, several files allowed, for `folder`. */
  pick(folder: string): void;
  /** Stop the file on its way, and send none after it. */
  cancel(): void;
  readonly running: boolean;
  destroy(): void;
}

/**
 * The files and folders a drop or a paste carries, in the browser's order. Read
 * while its event runs: after it the browser empties the `DataTransfer`. A
 * folder is told by its entry (`webkitGetAsEntry`, in every browser the page
 * runs in); a pasted picture has none and is a file.
 */
export function broughtFrom(data: DataTransfer): Brought[] {
  const brought: Brought[] = [];
  const items = data.items ? Array.from(data.items) : [];
  for (const item of items) {
    if (item.kind !== 'file') continue;
    const entry = item.webkitGetAsEntry?.() ?? null;
    if (entry?.isDirectory) {
      brought.push({ kind: 'folder', name: entry.name });
      continue;
    }
    const file = item.getAsFile();
    if (file) brought.push({ kind: 'file', file });
  }
  if (brought.length > 0 || items.some((item) => item.kind === 'file')) return brought;
  // No items list (an older browser, or a test): the files alone.
  return Array.from(data.files ?? [], (file) => ({ kind: 'file' as const, file }));
}

// Code points HFS+ ignores in a name, as the server's `isGitName` lists them.
const IGNORABLE = /[\u200c-\u200f\u202a-\u202e\u206a-\u206f\ufeff]/g;

/**
 * Whether a name is git's folder on some file system: the server's `isGitName`
 * (`src/server/paths.ts`, which loads Node and so cannot be loaded here), and a
 * test holds the two to the same answers.
 */
export function isGitName(name: string): boolean {
  const folded = name
    .normalize('NFC')
    .replace(IGNORABLE, '')
    .replace(/[. ]+$/, '')
    .toLowerCase();
  return folded === '.git' || folded === 'git~1';
}

const NOTHING_LISTED: ListingIndex = {
  files: new Set(),
  folders: new Set(),
  separate: new Set(),
  truncated: false,
};

/**
 * Why a file of this name is not sent into `folder`, or null. `pathProblem` is
 * the explorer's check for a new file, read here for the path's shape alone (a
 * name that is taken gets a free one instead). It lets by three things the
 * server refuses, which are checked here so they are said before a byte is sent:
 * a backslash, a name of dots, git's folder.
 */
export function nameProblem(folder: string, name: string): string | null {
  const said = words.bringIn;
  if (name.includes('\\')) return said.backslash(name);
  if (isGitName(name)) return said.gitName(name);
  if (name === '.' || name === '..') return said.dots(name);
  const problem = pathProblem(NOTHING_LISTED, pathIn(folder, name));
  return problem === null ? null : said.badName(name, problem);
}

/** The `n`th name beside a taken one, before its extension: `image 2.png`. */
export function freeName(name: string, n: number): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? `${name.slice(0, dot)} ${n}${name.slice(dot)}` : `${name} ${n}`;
}

function pathIn(folder: string, name: string): string {
  return folder === '' ? name : `${folder}/${name}`;
}

/** How many times a name is tried again when the host says a file is there now. */
const TRIES = 20;

/**
 * How long a file stopped by Cancel is looked for, whatever its size. The host
 * writes nothing for a request that ended before the file is put in place, so
 * one is there only where Cancel came in the last moment, as it was put in
 * place: asked at once, and again for about a second in all.
 */
export const STOPPED_LOOK_MS = 1000;
const LOOK_EVERY_MS = 250;

/** What one run did, for the notice after it. */
interface Report {
  landed: string[];
  lines: string[];
  /** Lines about a problem (not a rename, a step that was not kept, or Cancel). */
  refused: number;
  stopped: boolean;
  /**
   * Whether Undo has a step, as this run's last landing left it (a file kept
   * as a step, or one that emptied the journal), or null before one landed.
   */
  undoable: boolean | null;
}

interface Waiting {
  folder: string;
  item: Brought;
}

/**
 * The run, the tree's `tree-files` events, the file dialog and the page-wide
 * guard. Its listeners go with `signal`.
 */
export function createBringIn(
  host: HTMLElement,
  context: BringInContext,
  signal: AbortSignal
): BringIn {
  const { client, tree } = context;
  const said = words.bringIn;
  let queue: Waiting[] = [];
  let running: Promise<void> | null = null;
  let controller: AbortController | null = null;
  /** The name of the file on its way, for the notice's line. */
  let onItsWay: string | null = null;

  // ---- the run ----

  function add(folder: string, items: readonly Brought[]): Promise<void> {
    queue.push(...items.map((item) => ({ folder, item })));
    // The line counts what waits, this drop's files too.
    if (onItsWay !== null) showProgress(onItsWay);
    running ??= drain().finally(() => (running = null));
    return running;
  }

  /** Runs until nothing waits: a drop made while one ends starts the next run. */
  async function drain(): Promise<void> {
    while (queue.length > 0) {
      const report: Report = {
        landed: [],
        lines: [],
        refused: 0,
        stopped: false,
        undoable: null,
      };
      controller = new AbortController();
      const stop = controller.signal;
      while (queue.length > 0 && !stop.aborted) {
        await send(queue.shift()!, report, stop);
      }
      controller = null;
      if (stop.aborted) {
        report.stopped = true;
        const left = queue.filter((waiting) => waiting.item.kind === 'file').length;
        queue = [];
        if (left > 0) report.lines.push(said.notSent(left));
      }
      await finish(report);
    }
  }

  function cancel(): void {
    controller?.abort();
  }

  /** The files still to send after the one on its way. */
  const filesLeft = () => queue.filter((waiting) => waiting.item.kind === 'file').length;

  function showProgress(name: string): void {
    context.notify({
      text: said.adding(name, filesLeft()),
      tone: 'info',
      action: { label: said.cancel, run: cancel },
      ongoing: true,
    });
  }

  async function send({ folder, item }: Waiting, report: Report, stop: AbortSignal): Promise<void> {
    const refuse = (line: string) => {
      report.lines.push(line);
      report.refused += 1;
    };
    if (item.kind === 'folder') return refuse(said.folder(item.name));
    const { file } = item;
    const { name } = file;
    const problem = nameProblem(folder, name);
    if (problem !== null) return refuse(problem);
    // A separate repository is listed with nothing under it, so a file sent into
    // it would land out of sight: refused as "Add files…" is there.
    const index = context.listing();
    if ([...index.separate].some((repository) => isWithin(folder, repository))) {
      return refuse(said.badName(name, words.menu.separate));
    }
    // Taken: listed, landed in this run, or answered as there since.
    const taken = new Set(report.landed);
    const isTaken = (path: string) =>
      taken.has(path) || index.files.has(path) || index.folders.has(path);
    let n = 1;
    for (let tries = 0; tries < TRIES; tries += 1) {
      let as = name;
      while (isTaken(pathIn(folder, as))) as = freeName(name, ++n);
      const path = pathIn(folder, as);
      // The page knows an app's lock: a file of 2 GiB is not sent to be refused.
      const app = context.lockedBy(path);
      if (app !== null) return refuse(said.locked(name, app));
      onItsWay = name;
      showProgress(name);
      // Asked before the write: the journal's event may be read before its answer.
      const undoable = report.undoable ?? context.undoable();
      const answer = await client
        .putBytes(path, file, { create: true }, { signal: stop })
        .finally(() => (onItsWay = null));
      if (answer.ok) {
        report.landed.push(path);
        if (as !== name) report.lines.push(said.renamed(name, as));
        // A create the host could not keep empties the journal, and with it the
        // steps before it, where there were any.
        if (answer.unkept) report.lines.push(said.cannotUndo(as, answer.unkept, undoable));
        report.undoable = answer.unkept === undefined;
        return;
      }
      if (stop.aborted) {
        // Cancel ends the request; a host that had the whole body goes on and
        // puts the file in place, as a step. A file of the size sent, at a path
        // the listing showed free, is this one.
        if (await landedAnyway(name, path, file.size)) {
          report.landed.push(path);
          report.lines.push(said.addedBeforeCancel(name, as));
        } else {
          report.lines.push(said.stoppedOnItsWay(name));
        }
        return;
      }
      if (answer.code !== 'HOST_PATH_EXISTS') return refuse(refusal(name, path, answer));
      taken.add(path);
    }
    refuse(said.noFreeName(name));
  }

  /** Whether a file stopped on its way is at `path` all the same, with `size` bytes. */
  async function landedAnyway(name: string, path: string, size: number): Promise<boolean> {
    const until = Date.now() + STOPPED_LOOK_MS;
    for (let looked = false; ; looked = true) {
      const there = await client.probe(path, { size: true });
      if (there.ok) return there.size === size;
      if (there.code !== 'HOST_FILE_NOT_FOUND' || Date.now() >= until) return false;
      if (!looked) context.notify({ text: said.stopping(name), tone: 'info', ongoing: true });
      await new Promise((go) => setTimeout(go, LOOK_EVERY_MS));
    }
  }

  function refusal(name: string, path: string, answer: { code: string; message: string }): string {
    switch (answer.code) {
      case 'HOST_BODY_TOO_LARGE':
        return said.tooLarge(name);
      case 'HOST_NO_SPACE':
        return said.noSpace(name);
      case 'HOST_SCOPE_LOCKED': {
        const app = context.lockedBy(path);
        return app === null ? said.failed(name, answer.message) : said.locked(name, app);
      }
      default:
        return said.failed(name, answer.message);
    }
  }

  /**
   * List again, say what happened, then show what landed: one opens, several
   * are shown. What landed is what is still there. A file the listing does not
   * show was taken back by an Undo during the run, and is not counted, or is
   * there and left out of the listing (git ignores it), and is counted, with a
   * line that says so: the host is asked which. A cut listing says neither.
   */
  async function finish(report: Report): Promise<void> {
    await context.refresh();
    const index = context.listing();
    const listed = (path: string) => index.truncated || index.files.has(path);
    const unlisted = new Set<string>();
    for (const path of report.landed) {
      if (listed(path)) continue;
      const there = await client.probe(path);
      if (!there.ok) continue;
      unlisted.add(path);
      report.lines.push(
        said.notListed(path.slice(path.lastIndexOf('/') + 1), context.inRepository())
      );
    }
    const landed = report.landed.filter((path) => listed(path) || unlisted.has(path));
    const count = landed.length;
    context.notify({
      text: report.stopped ? said.stopped(count) : said.added(count),
      ...(report.lines.length > 0 ? { lines: report.lines } : {}),
      tone:
        report.refused > 0
          ? count === 0 && !report.stopped
            ? 'error'
            : 'warning'
          : report.stopped
            ? 'info'
            : report.lines.length > 0
              ? 'warning'
              : 'success',
    });
    if (count === 0) {
      // Cancel had the focus and is gone: back to the tree.
      if (lostFocus()) focusTree();
      return;
    }
    // The last first, so the first ends selected.
    for (const path of [...landed].reverse()) tree.reveal(path);
    const [first] = landed;
    if (count === 1 && !report.stopped) {
      // It is shown, not edited: opened in its Preview, the focus on its row, so
      // Ctrl+Z (Cmd+Z) is the page's and takes it back. In its editor the key
      // would be the editor's, which has nothing of its own to undo yet. Declined
      // (unsaved edits elsewhere), its row has the focus all the same.
      await context.navigate({ path: first, view: 'preview' }, 'push', false);
      tree.reveal(first);
    }
    // A file the tree does not show (git ignores it) has no row to take the focus.
    if (!tree.focusRow(first) && lostFocus()) focusTree();
  }

  function lostFocus(): boolean {
    const active = document.activeElement;
    return active === null || active === document.body || !active.isConnected;
  }

  function focusTree(): void {
    tree.shadowRoot?.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]')?.focus();
  }

  // ---- the ways in ----

  // The browser's own file dialog: a file input the page never shows.
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.hidden = true;
  input.className = 'bring-in-pick';
  input.tabIndex = -1;
  host.append(input);
  let pickInto = '';
  input.addEventListener(
    'change',
    () => {
      const files = Array.from(input.files ?? [], (file) => ({ kind: 'file' as const, file }));
      // Emptied, so the same file picked again is a change again.
      input.value = '';
      if (files.length > 0) void add(pickInto, files);
    },
    { signal }
  );

  function pick(folder: string): void {
    pickInto = folder;
    input.click();
  }

  tree.addEventListener(
    'tree-files',
    (event) => {
      const { path, data } = (event as CustomEvent<TreeFilesDetail>).detail;
      const items = broughtFrom(data);
      if (items.length > 0) void add(path, items);
    },
    { signal }
  );

  // A drag of files anywhere but the tree: the browser would leave the page to
  // show the file. The tree, and the text editors, which refuse a drag of files,
  // cancel it first; a drag of text is left alone.
  const guard = (event: Event) => {
    const data = (event as DragEvent).dataTransfer;
    if (event.defaultPrevented || !carriesFiles(data)) return;
    event.preventDefault();
    data.dropEffect = 'none';
  };
  for (const type of ['dragenter', 'dragover', 'drop']) {
    window.addEventListener(type, guard, { signal });
  }

  return {
    add,
    pick,
    cancel,
    get running() {
      return running !== null;
    },
    destroy: () => input.remove(),
  };
}
