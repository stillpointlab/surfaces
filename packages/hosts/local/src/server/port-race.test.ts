// A file the port made, taken the place of by another program between the
// port's last look at it and the rename or link that puts it in place (review
// H3): the node port's file system calls are the seam, and play the other
// program at that moment. The port gives a file its bits through a handle on
// it, so nothing here may change the bits of a file outside the folder; what
// it put in place must be its own file, or the write is taken back whole.

import {
  chmodSync,
  lstatSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
} from 'node:fs';
import { link, lstat, open, rename, rmdir } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createNodePort } from './port';
import { openUnder, tempFolder, writeFiles } from './test-support';

import type { NodePortChange, ReceivedBytes } from './port';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...actual,
    link: vi.fn(actual.link),
    lstat: vi.fn(actual.lstat),
    open: vi.fn(actual.open),
    rename: vi.fn(actual.rename),
    rmdir: vi.fn(actual.rmdir),
  };
});

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const MESSAGE = 'another program replaced the new file before it was put in place';

let folder: ReturnType<typeof tempFolder>;
let root: string;
let outside: string;
let actual: typeof import('node:fs/promises');

beforeEach(async () => {
  folder = tempFolder();
  root = join(folder.path, 'served');
  outside = join(folder.path, 'outside.txt');
  writeFiles(folder.path, { 'served/bait.png': PNG, 'outside.txt': 'private' });
  chmodSync(join(root, 'bait.png'), 0o640);
  chmodSync(outside, 0o600);
  actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
});
afterEach(() => {
  vi.mocked(link).mockReset();
  vi.mocked(lstat).mockReset();
  vi.mocked(open).mockReset();
  vi.mocked(rename).mockReset();
  vi.mocked(rmdir).mockReset();
  folder.cleanup();
});

const isTemp = (path: unknown) => String(path).includes('.surfaces-tmp-');

/** Another program's link out of the folder, at `path` in place of what was there. */
function linkOut(path: string): void {
  rmSync(path);
  symlinkSync(outside, path);
}

/** The first time a file the port made is renamed to `target`: `before` it, then `after`. */
function atRename(
  target: string,
  play: { before?: (from: string) => void; after?: (to: string) => void }
): void {
  let played = false;
  vi.mocked(rename).mockImplementation(async (from, to) => {
    const now = !played && isTemp(from) && String(to) === target;
    if (now) {
      played = true;
      play.before?.(String(from));
    }
    await actual.rename(from, to);
    if (now) play.after?.(String(to));
  });
}

/** Two pictures' worth of bytes, received for `path` as the raw route would. */
async function received(
  p: ReturnType<typeof createNodePort>,
  path: string
): Promise<ReceivedBytes> {
  const body = new Blob([PNG, PNG]).stream();
  const got = await p.receive(root, path, body, { limit: 100 });
  if (!got.ok) throw new Error(got.message);
  return got.bytes;
}

/** The old file is whole, nothing outside changed, and nothing is left on the way. */
function untouched(): void {
  expect(statSync(outside).mode & 0o7777).toBe(0o600);
  expect(readFileSync(outside, 'utf8')).toBe('private');
  expect(lstatSync(join(root, 'bait.png')).isFile()).toBe(true);
  expect(statSync(join(root, 'bait.png')).mode & 0o7777).toBe(0o640);
  expect(readFileSync(join(root, 'bait.png'))).toEqual(Buffer.from(PNG));
  expect(readdirSync(root)).toEqual(['bait.png']);
}

describe('a write whose new file is taken the place of', () => {
  it.each<[string, 'bytes' | 'text']>([
    ['a received file', 'bytes'],
    ['a text’s temporary file', 'text'],
  ])('%s made a link between the check and the rename is refused', async (_what, kind) => {
    const p = createNodePort({ root, warn: () => undefined });
    const change: NodePortChange =
      kind === 'bytes'
        ? { kind: 'write', path: 'bait.png', bytes: await received(p, 'bait.png') }
        : { kind: 'write', path: 'bait.png', content: 'new text' };
    atRename(join(root, 'bait.png'), { before: linkOut });
    expect(await p.put([change])).toEqual({
      ok: false,
      code: 'HOST_WRITE_FAILED',
      message: `Could not write "bait.png" (${MESSAGE}); nothing was changed.`,
    });
    untouched();
  });

  it('a link put in place of the file just after the rename is taken back', async () => {
    const p = createNodePort({ root, warn: () => undefined });
    const bytes = await received(p, 'bait.png');
    atRename(join(root, 'bait.png'), { after: linkOut });
    expect(await p.put([{ kind: 'write', path: 'bait.png', bytes }])).toMatchObject({
      ok: false,
      code: 'HOST_WRITE_FAILED',
      message: expect.stringContaining(MESSAGE),
    });
    untouched();
  });

  it.runIf(process.platform === 'linux')(
    'a text’s temporary file is held open until it is in place, so no other file has its number',
    async () => {
      const p = createNodePort({ root, warn: () => undefined });
      let heldAtRename: string[] = [];
      let temporary = '';
      atRename(join(root, 'bait.png'), {
        before: (from) => {
          temporary = from;
          heldAtRename = openUnder(root);
        },
      });
      expect((await p.put([{ kind: 'write', path: 'bait.png', content: 'new text' }])).ok).toBe(
        true
      );
      expect(heldAtRename).toEqual([temporary]);
      expect(openUnder(root)).toEqual([]);
    }
  );

  it('a swap in a call of several changes takes back the ones before it', async () => {
    writeFiles(root, { 'a.md': 'a' });
    const p = createNodePort({ root, warn: () => undefined });
    atRename(join(root, 'bait.png'), { before: linkOut });
    const answer = await p.put([
      { kind: 'write', path: 'a.md', content: 'A' },
      { kind: 'create', path: 'b.md', content: 'b' },
      { kind: 'write', path: 'bait.png', bytes: await received(p, 'bait.png') },
    ]);
    expect(answer).toMatchObject({ ok: false, code: 'HOST_WRITE_FAILED' });
    expect(readFileSync(join(root, 'a.md'), 'utf8')).toBe('a');
    rmSync(join(root, 'a.md'));
    untouched();
  });
});

describe('a create whose new file is taken the place of', () => {
  it.each<[string, 'bytes' | 'text']>([
    ['a received file', 'bytes'],
    ['a text’s temporary file', 'text'],
  ])('%s made a link before it is linked into place is refused', async (_what, kind) => {
    const p = createNodePort({ root, warn: () => undefined });
    const change: NodePortChange =
      kind === 'bytes'
        ? { kind: 'create', path: 'new/dot.png', bytes: await received(p, 'new/dot.png') }
        : { kind: 'create', path: 'new/dot.png', content: 'new text' };
    vi.mocked(link).mockImplementation(async (from, to) => {
      if (isTemp(from) && String(to).endsWith('dot.png')) linkOut(String(from));
      return actual.link(from, to);
    });
    expect(await p.put([change])).toMatchObject({
      ok: false,
      code: 'HOST_WRITE_FAILED',
      message: expect.stringContaining(MESSAGE),
    });
    untouched();
  });

  it.runIf(process.platform === 'linux')(
    'lets its own files go before the undo removes the folder it made',
    async () => {
      // A disk that keeps a removed file still open under a name of its own
      // (NFS, FUSE) would leave it in the folder, and the folder there.
      const p = createNodePort({ root, warn: () => undefined });
      vi.mocked(link).mockImplementation(async (from, to) => {
        if (isTemp(from) && String(to).endsWith('dot.png')) linkOut(String(from));
        return actual.link(from, to);
      });
      let heldAtUndo: string[] | null = null;
      vi.mocked(rmdir).mockImplementation(async (path, options) => {
        if (String(path) === join(root, 'new')) heldAtUndo = openUnder(root);
        return actual.rmdir(path, options);
      });
      const answer = await p.put([{ kind: 'create', path: 'new/dot.png', content: 'new text' }]);
      expect(answer).toMatchObject({ ok: false, code: 'HOST_WRITE_FAILED' });
      expect(heldAtUndo).toEqual([]);
      untouched();
    }
  );
});

describe('a create across disks', () => {
  /** `link` from a file the port made fails as it does across file systems; `before` plays first. */
  function acrossDisks(before?: (from: string) => void): void {
    vi.mocked(link).mockImplementation(async (from, to) => {
      if (!isTemp(from)) return actual.link(from, to);
      before?.(String(from));
      throw Object.assign(new Error('EXDEV: cross-device link not permitted'), {
        code: 'EXDEV',
        syscall: 'link',
      });
    });
  }

  it('is a copy of the received file, with a new file’s bits, and leaves nothing on the way', async () => {
    const p = createNodePort({ root, warn: () => undefined });
    const text = await p.put([{ kind: 'create', path: 'new.md', content: 'x' }]);
    expect(text.ok).toBe(true);
    const bytes = await received(p, 'dot.png');
    acrossDisks();
    expect((await p.put([{ kind: 'create', path: 'dot.png', bytes }])).ok).toBe(true);
    expect(readFileSync(join(root, 'dot.png'))).toEqual(Buffer.from([...PNG, ...PNG]));
    expect(statSync(join(root, 'dot.png')).mode & 0o7777).toBe(
      statSync(join(root, 'new.md')).mode & 0o7777
    );
    expect(readdirSync(root).sort()).toEqual(['bait.png', 'dot.png', 'new.md']);
  });

  it.runIf(process.platform === 'linux')(
    'holds the copy open until it has checked the copy is in place',
    async () => {
      const p = createNodePort({ root, warn: () => undefined });
      const bytes = await received(p, 'dot.png');
      acrossDisks();
      const target = join(root, 'dot.png');
      // The port's look at the target once the copy is there: what it holds open then.
      let heldAtCheck: string[] = [];
      vi.mocked(lstat).mockImplementation((async (path: string, options?: object) => {
        const info = await actual.lstat(path, options);
        if (String(path) === target) heldAtCheck = openUnder(root);
        return info;
      }) as typeof lstat);
      expect((await p.put([{ kind: 'create', path: 'dot.png', bytes }])).ok).toBe(true);
      // The copy, and the received file it was read from, removed but still open.
      expect(heldAtCheck).toEqual([`${bytes.file} (deleted)`, target]);
      expect(openUnder(root)).toEqual([]);
    }
  );

  it('copies nothing from a link put in place of the received file', async () => {
    const p = createNodePort({ root, warn: () => undefined });
    const bytes = await received(p, 'dot.png');
    acrossDisks(linkOut);
    expect(await p.put([{ kind: 'create', path: 'dot.png', bytes }])).toMatchObject({
      ok: false,
      code: 'HOST_WRITE_FAILED',
      message: expect.stringContaining(MESSAGE),
    });
    untouched();
  });
});

describe('the bits an undo gives a file back (review L23)', () => {
  it('are set on the file at the name, never through a link put there after the port looked', async () => {
    const p = createNodePort({ root, warn: () => undefined });
    const entry = join(root, 'bait.png');
    // The other program swaps the file for a link out just before the port's
    // last look at the name: its second `lstat` of it, or its open.
    let looks = 0;
    vi.mocked(lstat).mockImplementation((async (path: string, options?: object) => {
      const info = await actual.lstat(path, options);
      if (String(path) === entry && ++looks === 2) linkOut(entry);
      return info;
    }) as typeof lstat);
    vi.mocked(open).mockImplementation((async (path: string, ...rest: unknown[]) => {
      if (String(path) === entry && looks < 2) {
        looks = 2;
        linkOut(entry);
      }
      return (actual.open as (...args: unknown[]) => unknown)(path, ...rest);
    }) as typeof open);
    await p.files.setMode('bait.png', 0o777);
    expect(statSync(outside).mode & 0o7777).toBe(0o600);
    expect(lstatSync(entry).isSymbolicLink()).toBe(true);
  });

  it('are set on a regular file through its handle', async () => {
    const p = createNodePort({ root, warn: () => undefined });
    await p.files.setMode('bait.png', 0o604);
    expect(statSync(join(root, 'bait.png')).mode & 0o7777).toBe(0o604);
  });
});
