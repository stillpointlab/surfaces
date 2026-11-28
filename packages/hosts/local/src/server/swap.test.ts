// A name swapped for a symbolic link between `locate` and the open (review L10).
// `locate` is the seam: here it answers as it would have just before the swap, a
// file inside the root, at a name that is now a link out. So the route opens
// through the link every time, with no race to win. Linux only: elsewhere there
// is no `/proc/self/fd` to ask, and the gap stays (`whereOpened` says so).

import { existsSync, readdirSync, readlinkSync, symlinkSync } from 'node:fs';
import { open } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createHost } from './host';
import { locate, whereOpened } from './paths';
import { tempFolder, writeFiles } from './test-support';

import type { LocalHost } from './host';

vi.mock('./paths', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./paths')>();
  return { ...actual, locate: vi.fn(actual.locate) };
});

const linux = existsSync('/proc/self/fd');
const origin = 'http://127.0.0.1:5199';

let folder: ReturnType<typeof tempFolder>;
let root: string;
let secret: string;
let host: LocalHost;

beforeEach(() => {
  folder = tempFolder();
  root = join(folder.path, 'served');
  secret = join(folder.path, 'outside', 'secret.txt');
  writeFiles(folder.path, {
    'served/a.md': 'inside',
    'served/.git/config': '[core]',
    'outside/secret.txt': 'the secret',
  });
  symlinkSync(secret, join(root, 'swapped'));
  symlinkSync(join(root, '.git', 'config'), join(root, 'to-git'));
  host = createHost({ root, origin, token: null, warn: () => undefined });
});
afterEach(async () => {
  vi.mocked(locate).mockReset();
  await host.close();
  folder.cleanup();
});

/** `locate`'s next answer: `a.md` is a file, at a name that is now the link `name`. */
function swapIn(name: string): void {
  const at = join(root, name);
  vi.mocked(locate).mockResolvedValueOnce({ kind: 'file', real: at, entry: at });
}

/** Whether any of this process's descriptors is open on `path`. */
function heldOpen(path: string): boolean {
  return readdirSync('/proc/self/fd').some((fd) => {
    try {
      return readlinkSync(`/proc/self/fd/${fd}`) === path;
    } catch {
      return false;
    }
  });
}

describe.skipIf(!linux)('a link swapped in after the path was checked', () => {
  it('is refused by the raw route, and the file it leads to is let go', async () => {
    swapIn('swapped');
    const response = await host.fetch(new Request(`${origin}/api/raw/a.md`));
    expect(response.status).toBe(400);
    const body = await response.text();
    expect(JSON.parse(body)).toMatchObject({ code: 'HOST_PATH_OUTSIDE_ROOT' });
    expect(body).not.toContain('the secret');
    expect(heldOpen(secret)).toBe(false);
  });

  it('is refused by GET /api/file, and the file it leads to is let go', async () => {
    swapIn('swapped');
    const response = await host.fetch(new Request(`${origin}/api/file?path=a.md`));
    const body = await response.text();
    expect(JSON.parse(body)).toMatchObject({ code: 'HOST_PATH_OUTSIDE_ROOT' });
    expect(body).not.toContain('the secret');
    expect(heldOpen(secret)).toBe(false);
  });

  it('is refused when it leads into git’s folder', async () => {
    for (const path of ['/api/raw/a.md', '/api/file?path=a.md']) {
      swapIn('to-git');
      const response = await host.fetch(new Request(`${origin}${path}`));
      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({ code: 'HOST_PATH_INVALID' });
    }
  });

  it('leaves a file that is where it was checked to be alone', async () => {
    expect(await (await host.fetch(new Request(`${origin}/api/raw/a.md`))).text()).toBe('inside');
    expect(
      await (await host.fetch(new Request(`${origin}/api/file?path=a.md`))).json()
    ).toMatchObject({ ok: true, text: 'inside' });
  });

  it('whereOpened reads where a descriptor is, not the name it was opened by', async () => {
    for (const [name, where] of [
      ['a.md', 'inside'],
      ['swapped', 'outside'],
      ['to-git', 'git'],
    ] as const) {
      const handle = await open(join(root, name));
      try {
        expect({ name, where: await whereOpened(root, handle.fd) }).toEqual({ name, where });
      } finally {
        await handle.close();
      }
    }
  });
});

describe.skipIf(linux)('without /proc/self/fd', () => {
  it('cannot say where a descriptor is, and says so', async () => {
    const handle = await open(join(root, 'a.md'));
    try {
      expect(await whereOpened(root, handle.fd)).toBe('unknown');
    } finally {
      await handle.close();
    }
  });
});
