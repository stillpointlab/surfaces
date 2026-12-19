// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MAX_BYTES_BODY } from '../../server/limits';
import { startPage } from '../page';
import { BINARY, fakeHost, fakeRegistry } from '../test-support';
import { words } from '../words';

import { broughtFrom, freeName, isGitName, nameProblem, STOPPED_LOOK_MS } from './bring-in';

import type { HostPage } from '../page';
import type { FakeEditor, FakeHost } from '../test-support';
import type { ModalDialog } from '@stillpointlab/modal-dialog-component';

// jsdom has no drag and drop and no clipboard: no `DataTransfer`, `DragEvent` or
// `ClipboardEvent`. The tests hand the page events that carry a stand-in with the
// parts the page reads (`types`, `items`, `files`, `dropEffect`), dispatched where
// a browser would dispatch them. What only a browser does (the drag itself, the
// system clipboard, the file dialog, the browser leaving the page) is checked by
// hand.

let host: FakeHost;
let page: HostPage;

async function start(
  files: Record<string, string | typeof BINARY> = {},
  setUp?: (host: FakeHost) => void
): Promise<void> {
  history.replaceState(null, '', '/');
  host = fakeHost({
    'a.md': '# A\n',
    'docs/b.md': 'b',
    'docs/image.png': BINARY,
    'pic.png': BINARY,
    ...files,
  });
  setUp?.(host);
  page = startPage({ client: host, registry: fakeRegistry(), root: document.body });
  await page.ready;
  await settle();
}

afterEach(() => {
  page?.destroy();
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
});

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await new Promise((done) => setTimeout(done, 0));
}

/** Past the time the page looks for a file stopped by Cancel, which it does not find. */
async function lookedFor(): Promise<void> {
  await new Promise((done) => setTimeout(done, STOPPED_LOOK_MS + 100));
  await settle();
}

const $ = <T extends Element = HTMLElement>(selector: string) =>
  document.querySelector<T & Element>(selector)!;
const row = (path: string) =>
  page.tree.shadowRoot!.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`)!;
const focusedRow = () =>
  (page.tree.shadowRoot!.activeElement as HTMLElement | null)?.dataset.path ?? null;
const notice = () => ({
  text: $('.page-notice-text > span')?.textContent ?? null,
  lines: [...document.querySelectorAll('.page-notice-lines li')].map((line) => line.textContent),
  tone: $('.page-notice').dataset.tone,
});
const cancelButton = () => document.querySelector<HTMLButtonElement>('.page-notice-action');
const sent = () => host.bytesPuts.map((put) => put.path);

function png(name: string, size?: number): File {
  const file = new File([new Uint8Array([137, 80, 78, 71])], name, { type: 'image/png' });
  if (size !== undefined) Object.defineProperty(file, 'size', { value: size });
  return file;
}

/** A folder among what was dropped: a browser gives it as an item whose entry is a directory. */
const folder = (name: string) => ({ folder: name });

/** A stand-in for the browser's `DataTransfer`, with files and folders in its items. */
function transfer(items: (File | { folder: string })[], types = ['Files']): DataTransfer {
  return {
    types,
    dropEffect: 'none',
    files: items.filter((item): item is File => item instanceof File),
    items: items.map((item) =>
      item instanceof File
        ? {
            kind: 'file',
            type: item.type,
            getAsFile: () => item,
            webkitGetAsEntry: () => ({ isFile: true, isDirectory: false, name: item.name }),
          }
        : {
            kind: 'file',
            type: '',
            getAsFile: () => new File([], item.folder),
            webkitGetAsEntry: () => ({ isFile: false, isDirectory: true, name: item.folder }),
          }
    ),
  } as unknown as DataTransfer;
}

/** A text drag: what a selection of words or a link carries. */
const textTransfer = () =>
  ({
    types: ['text/plain'],
    dropEffect: 'none',
    files: [],
    items: [{ kind: 'string', type: 'text/plain' }],
  }) as unknown as DataTransfer;

function fire(target: EventTarget, type: string, data: DataTransfer): Event {
  const event = new Event(type, { bubbles: true, cancelable: true, composed: true });
  Object.defineProperty(event, type === 'paste' ? 'clipboardData' : 'dataTransfer', {
    value: data,
  });
  target.dispatchEvent(event);
  return event;
}

/** Drop on a row's line, as a pointer over it would; `''` for the space under the rows. */
function drop(path: string, items: (File | { folder: string })[]): Event {
  const target =
    path === ''
      ? page.tree.shadowRoot!.querySelector('ul.tree')!
      : row(path).querySelector('.row')!;
  fire(target, 'dragover', transfer(items));
  return fire(target, 'drop', transfer(items));
}

describe('names', () => {
  it('finds a free name beside a taken one, before the extension', () => {
    expect(freeName('image.png', 2)).toBe('image 2.png');
    expect(freeName('archive.tar.gz', 3)).toBe('archive.tar 3.gz');
    expect(freeName('Makefile', 2)).toBe('Makefile 2');
    expect(freeName('.env', 2)).toBe('.env 2');
  });

  it('refuses a backslash, a name of dots and git’s folder, and passes the rest', () => {
    expect(nameProblem('', 'a\\b.png')).toBe(words.bringIn.backslash('a\\b.png'));
    expect(nameProblem('docs', '.git')).toBe(words.bringIn.gitName('.git'));
    expect(nameProblem('', '.GIT ')).toBe(words.bringIn.gitName('.GIT '));
    expect(nameProblem('', '..')).toBe(words.bringIn.dots('..'));
    expect(nameProblem('', '.')).toBe(words.bringIn.dots('.'));
    for (const name of ['image.png', '...', '.gitignore', 'git', 'ünïcode ✓.txt']) {
      expect(nameProblem('docs', name)).toBeNull();
    }
  });

  it('takes a name for git’s folder as the server’s isGitName does', () => {
    // The server's answers for these (src/server/paths.ts, which the page cannot load).
    const git = ['.git', '.GIT', '.git.', '.git ', '.g\u200cit', 'git~1', 'GIT~1'];
    const not = ['.gitignore', '.gi', 'git', '.g\u0456t', 'a.git'];
    for (const name of git) expect(isGitName(name), name).toBe(true);
    for (const name of not) expect(isGitName(name), name).toBe(false);
  });
});

describe('what a drop carries', () => {
  it('reads files and folders from the items, in order, and the files where there are no items', () => {
    const a = png('a.png');
    const b = png('b.png');
    expect(broughtFrom(transfer([a, folder('photos'), b]))).toEqual([
      { kind: 'file', file: a },
      { kind: 'folder', name: 'photos' },
      { kind: 'file', file: b },
    ]);
    // A pasted picture has no entry.
    const pasted = {
      types: ['Files'],
      items: [
        { kind: 'string', type: 'text/html' },
        { kind: 'file', type: 'image/png', getAsFile: () => a, webkitGetAsEntry: () => null },
      ],
      files: [a],
    } as unknown as DataTransfer;
    expect(broughtFrom(pasted)).toEqual([{ kind: 'file', file: a }]);
    const filesOnly = { types: ['Files'], files: [a, b] } as unknown as DataTransfer;
    expect(broughtFrom(filesOnly)).toEqual([
      { kind: 'file', file: a },
      { kind: 'file', file: b },
    ]);
  });
});

describe('the target', () => {
  it('takes a drop on a folder’s row into that folder', async () => {
    await start();
    expect(drop('docs', [png('new.png')]).defaultPrevented).toBe(true);
    await settle();
    expect(sent()).toEqual(['docs/new.png']);
    expect(host.disk.get('docs/new.png')).toBe(BINARY);
  });

  it('takes a drop on a file’s row into the folder that file is in', async () => {
    await start();
    page.tree.reveal('docs/b.md');
    drop('docs/b.md', [png('new.png')]);
    drop('a.md', [png('top.png')]);
    await settle();
    expect(sent()).toEqual(['docs/new.png', 'top.png']);
  });

  it('takes a drop on the space under the rows into the served folder', async () => {
    await start();
    drop('', [png('new.png')]);
    await settle();
    fire(page.tree, 'drop', transfer([png('beside.png')]));
    await settle();
    expect(sent()).toEqual(['new.png', 'beside.png']);
  });

  it('marks the folder files would land in while they are dragged, and clears it on leaving', async () => {
    await start();
    page.tree.reveal('docs/b.md');
    const over = (path: string) => {
      const target =
        path === ''
          ? page.tree.shadowRoot!.querySelector('ul.tree')!
          : row(path).querySelector('.row')!;
      return fire(target, 'dragover', transfer([png('x.png')]));
    };
    const marked = () =>
      [...page.tree.shadowRoot!.querySelectorAll<HTMLElement>('[data-drop]')].map((at) =>
        at.localName === 'ul' ? '' : at.dataset.path
      );
    const event = over('docs/b.md');
    expect(event.defaultPrevented).toBe(true);
    expect((event as unknown as { dataTransfer: DataTransfer }).dataTransfer.dropEffect).toBe(
      'copy'
    );
    expect(marked()).toEqual(['docs']);
    over('a.md');
    expect(marked()).toEqual(['']);
    // Out of the tree, to the pane.
    const leave = new Event('dragleave', { bubbles: true, composed: true });
    Object.defineProperty(leave, 'relatedTarget', { value: $('.pane') });
    row('a.md').dispatchEvent(leave);
    expect(marked()).toEqual([]);
    // A drag of text is not the tree's.
    const text = fire(row('docs').querySelector('.row')!, 'dragover', textTransfer());
    expect(text.defaultPrevented).toBe(false);
    expect(marked()).toEqual([]);
  });

  it('takes a paste of files in the tree into the selected row’s folder', async () => {
    await start();
    page.tree.reveal('docs/b.md');
    row('docs/b.md').focus();
    const event = fire(row('docs/b.md'), 'paste', transfer([png('image.png')]));
    expect(event.defaultPrevented).toBe(true);
    await settle();
    page.tree.selected = 'docs';
    fire(row('docs'), 'paste', transfer([png('shot.png')]));
    await settle();
    expect(sent()).toEqual(['docs/image 2.png', 'docs/shot.png']);
  });

  it('takes a paste with nothing selected into the served folder', async () => {
    await start();
    page.tree.selected = null;
    const first = page.tree.shadowRoot!.querySelector<HTMLElement>('[role="treeitem"]')!;
    first.focus();
    fire(first, 'paste', transfer([png('image.png')]));
    await settle();
    expect(sent()).toEqual(['image.png']);
  });

  it('leaves a paste outside the tree, and a paste of text in it, to what has the focus', async () => {
    await start();
    const field = document.createElement('textarea');
    $('.pane').append(field);
    field.focus();
    const outside = fire(field, 'paste', transfer([png('image.png')]));
    page.tree.selected = 'a.md';
    const text = fire(row('a.md'), 'paste', textTransfer());
    await settle();
    expect(outside.defaultPrevented).toBe(false);
    expect(text.defaultPrevented).toBe(false);
    expect(sent()).toEqual([]);
  });
});

describe('the names that land', () => {
  it('gives a taken name a free one beside it, and says so', async () => {
    await start({ 'docs/image 2.png': BINARY });
    drop('docs', [png('image.png')]);
    await settle();
    expect(sent()).toEqual(['docs/image 3.png']);
    expect(notice().lines).toEqual([words.bringIn.renamed('image.png', 'image 3.png')]);
  });

  it('tries the next name when a file was made there since the listing', async () => {
    await start();
    // Made outside the page, with no event yet: the listing does not show it.
    host.disk.set('docs/new.png', BINARY);
    drop('docs', [png('new.png')]);
    await settle();
    expect(sent()).toEqual(['docs/new.png', 'docs/new 2.png']);
    expect(host.disk.get('docs/new 2.png')).toBe(BINARY);
    expect(notice().lines).toEqual([words.bringIn.renamed('new.png', 'new 2.png')]);
  });

  it('gives each of several files of one name its own', async () => {
    await start();
    drop('', [png('image.png'), png('image.png')]);
    await settle();
    expect(sent()).toEqual(['image.png', 'image 2.png']);
  });

  it('sends no file whose name the host would refuse, and passes over a folder', async () => {
    await start();
    drop('docs', [png('a\\b.png'), folder('photos'), png('.git'), png('ok.png')]);
    await settle();
    expect(sent()).toEqual(['docs/ok.png']);
    expect(notice()).toEqual({
      text: words.bringIn.added(1),
      lines: [
        words.bringIn.backslash('a\\b.png'),
        words.bringIn.folder('photos'),
        words.bringIn.gitName('.git'),
      ],
      tone: 'warning',
    });
  });

  it('keeps each name apart from the words around it, so a right-to-left mark turns the name alone', async () => {
    await start({ 'evil\u202egnp.png': BINARY });
    host.holdBytes = true;
    drop('', [png('evil\u202egnp.png'), folder('\u202esotohp')]);
    await settle();
    expect(notice().text).toBe('Adding \u2068evil\u202egnp.png\u2069…');
    host.releaseBytes();
    await settle();
    expect(notice().lines).toEqual([
      '\u2068evil\u202egnp.png\u2069 was added as \u2068evil\u202egnp 2.png\u2069: the name was taken.',
      '\u2068\u202esotohp\u2069 is a folder. Only files can be added.',
    ]);
  });
});

describe('the run', () => {
  it('sends several files one after another, in the order given, each a step', async () => {
    await start();
    host.holdBytes = true;
    drop('docs', [png('1.png'), png('2.png'), png('3.png'), png('4.png'), png('5.png')]);
    await settle();
    expect(sent()).toEqual(['docs/1.png']);
    expect(notice().text).toBe(words.bringIn.adding('1.png', 4));
    host.releaseBytes();
    await settle();
    expect(sent()).toEqual(['docs/1.png', 'docs/2.png']);
    expect(notice().text).toBe(words.bringIn.adding('2.png', 3));
    host.holdBytes = false;
    host.releaseBytes();
    await settle();
    expect(sent()).toEqual(['docs/1.png', 'docs/2.png', 'docs/3.png', 'docs/4.png', 'docs/5.png']);
    expect(host.bytesPuts.every((put) => put.how === 'create')).toBe(true);
    // Five files dropped are five steps.
    expect(host.steps).toHaveLength(5);
    expect(notice()).toEqual({ text: words.bringIn.added(5), lines: [], tone: 'success' });
  });

  it('says each refusal for its file and still sends the rest', async () => {
    await start();
    host.instances.push({
      app: 'tasks',
      manifestPath: 'board/tasks.yaml',
      folder: 'board',
      label: 'Board',
      icon: 'task',
      valid: true,
      errors: [],
      unlocked: false,
    });
    host.disk.set('board/tasks.yaml', '');
    await page.refresh();
    drop('', [png('film.mp4', MAX_BYTES_BODY + 1), png('a.png'), png('b.png')]);
    await settle();
    host.refuseNextPut = { code: 'HOST_NO_SPACE', message: 'full' };
    drop('', [png('c.png'), png('d.png')]);
    await settle();
    // Into the app's locked folder: said with its name, and not sent.
    fire(row('board').querySelector('.row')!, 'drop', transfer([png('e.png')]));
    await settle();
    expect(host.bytesPuts.map((put) => put.path)).toEqual([
      'film.mp4',
      'a.png',
      'b.png',
      'c.png',
      'd.png',
    ]);
    expect(host.disk.has('film.mp4')).toBe(false);
    expect(host.disk.has('c.png')).toBe(false);
    expect(host.disk.get('d.png')).toBe(BINARY);
    expect(notice()).toEqual({
      text: words.bringIn.added(0),
      lines: [words.bringIn.locked('e.png', 'Board')],
      tone: 'error',
    });
  });

  it('lists each refusal under the count', async () => {
    await start();
    host.refuseNextPut = { code: 'HOST_NO_SPACE', message: 'full' };
    drop('', [png('c.png'), png('film.mp4', MAX_BYTES_BODY + 1), png('d.png')]);
    await settle();
    expect(notice()).toEqual({
      text: words.bringIn.added(1),
      lines: [words.bringIn.noSpace('c.png'), words.bringIn.tooLarge('film.mp4')],
      tone: 'warning',
    });
  });

  it('Cancel stops the file on its way and sends none after it; what landed stays', async () => {
    await start();
    host.holdBytes = true;
    drop('docs', [png('1.png'), png('2.png'), png('3.png'), png('4.png')]);
    await settle();
    host.releaseBytes();
    await settle();
    expect(sent()).toEqual(['docs/1.png', 'docs/2.png']);
    expect(cancelButton()?.textContent).toBe(words.bringIn.cancel);
    // The running notice has Cancel in place of its close button.
    expect(document.querySelector('.page-notice-close')).toBeNull();
    cancelButton()!.click();
    await lookedFor();
    expect(sent()).toEqual(['docs/1.png', 'docs/2.png']);
    expect(host.disk.has('docs/1.png')).toBe(true);
    expect(host.disk.has('docs/2.png')).toBe(false);
    expect(notice()).toEqual({
      text: words.bringIn.stopped(1),
      lines: [words.bringIn.stoppedOnItsWay('2.png'), words.bringIn.notSent(2)],
      tone: 'info',
    });
    expect(cancelButton()).toBeNull();
    expect(page.bringIn.running).toBe(false);
    // Stopped, the one that landed is shown and not opened.
    expect($('.pane-path').textContent).not.toBe('docs/1.png');
    expect(focusedRow()).toBe('docs/1.png');
  });

  it('counts a file the host had whole when Cancel was pressed, which it added as a step', async () => {
    await start();
    host.holdBytes = true;
    host.sentWhole = true;
    drop('docs', [png('1.png'), png('2.png'), png('3.png')]);
    await settle();
    cancelButton()!.click();
    await settle();
    // The run still stops: nothing after it is sent.
    expect(sent()).toEqual(['docs/1.png']);
    expect(host.disk.has('docs/1.png')).toBe(true);
    expect(notice()).toEqual({
      text: words.bringIn.stopped(1),
      lines: [words.bringIn.addedBeforeCancel('1.png', '1.png'), words.bringIn.notSent(2)],
      tone: 'info',
    });
    expect(focusedRow()).toBe('docs/1.png');
    // Its step is the page's to undo.
    const undoButton = $<HTMLButtonElement>('.explorer-undo');
    expect(undoButton.disabled).toBe(false);
    expect(undoButton.title).toBe(`Undo: ${host.steps[0].label}`);
    expect(await page.undo()).toBe(true);
    expect(host.disk.has('docs/1.png')).toBe(false);
  });

  it('looks a while for a large file the host had whole, which lands after Cancel', async () => {
    await start();
    host.holdBytes = true;
    host.sentWhole = true;
    host.landLate = true;
    drop('', [png('big.png', 512 * 1024 ** 2)]);
    await settle();
    cancelButton()!.click();
    await settle();
    expect(notice().text).toBe(words.bringIn.stopping('big.png'));
    expect(cancelButton()).toBeNull();
    host.releaseBytes();
    await new Promise((done) => setTimeout(done, 400));
    await settle();
    expect(notice()).toEqual({
      text: words.bringIn.stopped(1),
      lines: [words.bringIn.addedBeforeCancel('big.png', 'big.png')],
      tone: 'info',
    });
  });

  it('looks for a second at most, whatever the size, and then says nothing was kept', async () => {
    await start();
    host.holdBytes = true;
    host.sentWhole = true;
    host.landLate = true;
    drop('', [png('huge.png', 2 * 1024 ** 3 - 1)]);
    await settle();
    cancelButton()!.click();
    await lookedFor();
    expect(notice()).toEqual({
      text: words.bringIn.stopped(0),
      lines: [words.bringIn.stoppedOnItsWay('huge.png')],
      tone: 'info',
    });
  });

  it('says nothing was kept when the file at the path after Cancel is not of the size sent', async () => {
    await start();
    host.holdBytes = true;
    drop('docs', [png('1.png')]);
    await settle();
    // Another program's file, there since the listing.
    host.disk.set('docs/1.png', 'another program');
    cancelButton()!.click();
    await settle();
    expect(notice()).toEqual({
      text: words.bringIn.stopped(0),
      lines: [words.bringIn.stoppedOnItsWay('1.png')],
      tone: 'info',
    });
  });

  it('keeps the run’s line and its Cancel when another notice comes, which shows under it', async () => {
    await start();
    host.holdBytes = true;
    drop('docs', [png('1.png'), png('2.png')]);
    await settle();
    page.notify({ text: 'Could not move the card.', tone: 'error' });
    expect(notice()).toEqual({
      text: words.bringIn.adding('1.png', 1),
      lines: ['Could not move the card.'],
      tone: 'error',
    });
    expect(cancelButton()).not.toBeNull();
    // The next file's line keeps it under; closing it (as nothing else can) shows the run's alone.
    host.releaseBytes();
    await settle();
    expect(notice().text).toBe(words.bringIn.adding('2.png', 0));
    expect(notice().lines).toEqual(['Could not move the card.']);
    page.notify(null);
    expect(notice()).toEqual({ text: words.bringIn.adding('2.png', 0), lines: [], tone: 'info' });
    cancelButton()!.click();
    await lookedFor();
    expect(notice()).toEqual({
      text: words.bringIn.stopped(1),
      lines: [words.bringIn.stoppedOnItsWay('2.png')],
      tone: 'info',
    });
    // The run is over: a notice now is the notice.
    page.notify({ text: 'Moved.', tone: 'success' });
    expect(notice()).toEqual({ text: 'Moved.', lines: [], tone: 'success' });
  });

  it('does not count a file an Undo took back during the run', async () => {
    await start();
    host.holdBytes = true;
    drop('', [png('small.png'), png('big.png'), png('last.png')]);
    await settle();
    host.releaseBytes();
    await settle();
    expect(sent()).toEqual(['small.png', 'big.png']);
    // Undo while the second is on its way: the first goes.
    expect(await page.undo()).toBe(true);
    await settle();
    expect(host.disk.has('small.png')).toBe(false);
    expect(notice().text).toBe(words.bringIn.adding('big.png', 1));
    expect(notice().lines).toEqual([words.journal.done('undo', 'Step 1')]);
    expect(cancelButton()).not.toBeNull();
    host.holdBytes = false;
    host.releaseBytes();
    await settle();
    expect(notice()).toEqual({ text: words.bringIn.added(2), lines: [], tone: 'success' });
    expect(focusedRow()).toBe('big.png');
  });

  it('counts a file git ignores, which the tree does not show, and says so; it opens as any other', async () => {
    await start({}, (fake) => {
      fake.gitInfo = { state: 'repository', branch: 'main' };
      fake.ignored = /\.log$/;
    });
    drop('', [png('debug.log')]);
    await settle();
    expect(host.disk.has('debug.log')).toBe(true);
    expect(notice()).toEqual({
      text: words.bringIn.added(1),
      lines: [words.bringIn.notListed('debug.log', true)],
      tone: 'warning',
    });
    expect(notice().lines[0]).toBe(
      '\u2068debug.log\u2069 was added. Git ignores it, so the tree does not show it.'
    );
    // Opened, as one file brought in is.
    expect($('.pane-path').textContent).toBe('debug.log');
  });

  it('tells a file git ignores from one an Undo took back during the run', async () => {
    await start({}, (fake) => {
      fake.gitInfo = { state: 'repository', branch: 'main' };
      fake.ignored = /\.log$/;
    });
    host.holdBytes = true;
    drop('', [png('small.png'), png('debug.log'), png('last.png')]);
    await settle();
    host.releaseBytes();
    await settle();
    expect(await page.undo()).toBe(true);
    host.holdBytes = false;
    host.releaseBytes();
    await settle();
    expect(host.disk.has('small.png')).toBe(false);
    expect(notice()).toEqual({
      text: words.bringIn.added(2),
      lines: [words.bringIn.notListed('debug.log', true)],
      tone: 'warning',
    });
  });

  it('says nothing of what the tree shows where the listing is cut, or outside a repository', async () => {
    await start({}, (fake) => {
      fake.ignored = /\.log$/;
      fake.truncated = true;
    });
    drop('', [png('a.log'), png('b.log')]);
    await settle();
    expect(notice()).toEqual({ text: words.bringIn.added(2), lines: [], tone: 'success' });
    host.truncated = false;
    drop('', [png('c.log')]);
    await settle();
    expect(notice().lines).toEqual([words.bringIn.notListed('c.log', false)]);
    expect(notice().lines[0]).toBe('\u2068c.log\u2069 was added, but the tree does not show it.');
  });

  it('gives the focus back to the tree when Cancel had it and nothing landed', async () => {
    await start();
    host.holdBytes = true;
    drop('docs', [png('1.png')]);
    await settle();
    cancelButton()!.focus();
    cancelButton()!.click();
    await lookedFor();
    expect(notice().text).toBe(words.bringIn.stopped(0));
    expect(host.disk.has('docs/1.png')).toBe(false);
    expect(focusedRow()).not.toBeNull();
  });

  it('makes a second drop wait its turn', async () => {
    await start();
    host.holdBytes = true;
    drop('docs', [png('1.png')]);
    await settle();
    drop('', [png('2.png')]);
    await settle();
    expect(sent()).toEqual(['docs/1.png']);
    expect(notice().text).toBe(words.bringIn.adding('1.png', 1));
    host.holdBytes = false;
    host.releaseBytes();
    await settle();
    expect(sent()).toEqual(['docs/1.png', '2.png']);
    expect(notice().text).toBe(words.bringIn.added(2));
  });
});

describe('after', () => {
  it('opens one file brought in, in its Preview, with the focus on its row', async () => {
    await start();
    drop('docs', [png('new.png')]);
    await settle();
    expect($('.pane-path').textContent).toBe('docs/new.png');
    expect(location.hash).toBe('#/file/docs/new.png');
    expect(page.tree.selected).toBe('docs/new.png');
    expect(focusedRow()).toBe('docs/new.png');
    expect(notice()).toEqual({ text: words.bringIn.added(1), lines: [], tone: 'success' });
  });

  it('opens a file that has an editor in its Preview all the same, so Ctrl+Z takes it back', async () => {
    await start();
    drop('docs', [new File(['# New\n'], 'new.md', { type: 'text/markdown' })]);
    await settle();
    // Not `#/edit/…`: in its editor the key would be the editor's.
    expect(location.hash).toBe('#/file/docs/new.md');
    expect(focusedRow()).toBe('docs/new.md');
    expect(host.disk.has('docs/new.md')).toBe(true);
    const key = new KeyboardEvent('keydown', {
      key: 'z',
      code: 'KeyZ',
      ctrlKey: true,
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    page.tree.shadowRoot!.activeElement!.dispatchEvent(key);
    await settle();
    expect(key.defaultPrevented).toBe(true);
    expect(host.disk.has('docs/new.md')).toBe(false);
  });

  it('with unsaved edits elsewhere, asks first; declined, its row has the focus', async () => {
    await start();
    await page.navigate({ path: 'a.md', view: 'edit' });
    await settle();
    ($('.pane-body').firstElementChild as FakeEditor).type('mine');
    drop('docs', [png('new.png')]);
    await settle();
    const ask = $<ModalDialog>('modal-dialog.confirm');
    expect(ask.isOpen).toBe(true);
    ask.querySelector<HTMLButtonElement>('[data-answer="cancel"]')!.click();
    await settle();
    expect($('.pane-path').textContent).toBe('a.md');
    expect(focusedRow()).toBe('docs/new.png');
    expect(host.disk.get('docs/new.png')).toBe(BINARY);
  });

  it('shows several and opens none, the first with the focus', async () => {
    await start();
    await page.navigate({ path: 'a.md', view: 'preview' });
    await settle();
    drop('', [png('z.png'), png('m.png')]);
    await settle();
    expect($('.pane-path').textContent).toBe('a.md');
    expect(page.tree.selected).toBe('z.png');
    expect(focusedRow()).toBe('z.png');
    expect(row('m.png')).not.toBeNull();
  });

  it('says that bringing in a file the host could not keep cannot be undone', async () => {
    await start();
    host.unkeptBytes = 'not-text';
    drop('', [png('far.png')]);
    await settle();
    expect(host.disk.get('far.png')).toBe(BINARY);
    expect(host.steps).toHaveLength(0);
    expect(notice()).toEqual({
      text: words.bringIn.added(1),
      lines: [words.bringIn.cannotUndo('far.png', 'not-text')],
      tone: 'warning',
    });
    expect(notice().lines[0]).not.toContain('before it');
  });

  it('says the earlier steps of Undo went too, where there were some', async () => {
    await start();
    // A step to undo, then a run whose first file is kept and whose next two are not.
    drop('', [png('kept.png')]);
    await settle();
    expect(host.steps).toHaveLength(1);
    host.holdBytes = true;
    drop('', [png('one.png'), png('far.png'), png('farther.png')]);
    await settle();
    host.releaseBytes();
    await settle();
    host.unkeptBytes = 'not-text';
    host.holdBytes = false;
    host.releaseBytes();
    await settle();
    expect(host.steps).toHaveLength(0);
    expect(notice().lines).toEqual([
      words.bringIn.cannotUndo('far.png', 'not-text', true),
      // The journal was empty by then: nothing more went.
      words.bringIn.cannotUndo('farther.png', 'not-text'),
    ]);
    expect(notice().lines[0]).toContain('Nothing done before it can be undone now.');
  });
});

describe('Add files…', () => {
  const entries = () =>
    [...document.querySelectorAll<HTMLElement>('.host-menu [role="menuitem"]')].map(
      (item) => item.textContent
    );
  function askMenu(path: string): void {
    page.tree.dispatchEvent(
      new CustomEvent('tree-menu', { bubbles: true, detail: { path, kind: 'folder', x: 1, y: 1 } })
    );
  }

  it('is on a folder’s menu and the served folder’s, and opens the file dialog for that folder', async () => {
    await start();
    askMenu('');
    expect(entries()).toEqual(['New file…', 'Add files…']);
    askMenu('docs');
    expect(entries()).toEqual(['New file…', 'Add files…', 'Rename…', 'Delete…']);
    const input = $<HTMLInputElement>('input.bring-in-pick');
    expect(input.type).toBe('file');
    expect(input.multiple).toBe(true);
    const click = vi.spyOn(input, 'click').mockImplementation(() => undefined);
    [...document.querySelectorAll<HTMLElement>('.host-menu [role="menuitem"]')]
      .find((item) => item.textContent === 'Add files…')!
      .click();
    expect(click).toHaveBeenCalledTimes(1);
    // What the person picked, as the browser hands it over.
    Object.defineProperty(input, 'files', {
      value: [png('one.png'), png('two.png')],
      configurable: true,
    });
    input.dispatchEvent(new Event('change'));
    await settle();
    expect(sent()).toEqual(['docs/one.png', 'docs/two.png']);
  });

  it('is off in a separate repository, as New file… is', async () => {
    await start();
    host.separate.add('vendor');
    await page.refresh();
    page.fileOps.entriesFor({ path: 'vendor', kind: 'folder' });
    const [, add] = page.fileOps.entriesFor({ path: 'vendor', kind: 'folder' });
    expect(add.label).toBe('Add files…');
    expect(add.disabled).toBe(true);
  });

  it('refuses a drop or a paste into a separate repository, which the tree shows nothing under', async () => {
    await start();
    host.separate.add('vendor');
    await page.refresh();
    drop('vendor', [png('photo.png'), png('a.txt')]);
    await settle();
    expect(sent()).toEqual([]);
    expect(notice()).toEqual({
      text: words.bringIn.added(0),
      lines: [
        words.bringIn.badName('photo.png', words.menu.separate),
        words.bringIn.badName('a.txt', words.menu.separate),
      ],
      tone: 'error',
    });
    await page.bringIn.add('vendor/deep', [{ kind: 'file', file: png('b.png') }]);
    expect(sent()).toEqual([]);
  });
});

describe('a drop that misses the tree', () => {
  it('cancels a drag of files over the pane, and leaves a drag of text alone', async () => {
    await start();
    const over = fire($('.pane'), 'dragover', transfer([png('x.png')]));
    expect(over.defaultPrevented).toBe(true);
    expect((over as unknown as { dataTransfer: DataTransfer }).dataTransfer.dropEffect).toBe(
      'none'
    );
    expect(fire($('.pane'), 'drop', transfer([png('x.png')])).defaultPrevented).toBe(true);
    expect(fire($('.explorer-header'), 'drop', transfer([png('x.png')])).defaultPrevented).toBe(
      true
    );
    expect(fire($('.pane'), 'dragover', textTransfer()).defaultPrevented).toBe(false);
    expect(fire($('.pane'), 'drop', textTransfer()).defaultPrevented).toBe(false);
    await settle();
    expect(sent()).toEqual([]);
  });

  it('leaves a drop an element took itself as it is', async () => {
    await start();
    const taker = document.createElement('div');
    $('.pane').append(taker);
    let effect = '';
    taker.addEventListener('dragover', (event) => {
      event.preventDefault();
      (event as DragEvent).dataTransfer!.dropEffect = 'copy';
      effect = (event as DragEvent).dataTransfer!.dropEffect;
    });
    const over = fire(taker, 'dragover', transfer([png('x.png')]));
    expect(effect).toBe('copy');
    expect((over as unknown as { dataTransfer: DataTransfer }).dataTransfer.dropEffect).toBe(
      'copy'
    );
  });
});
