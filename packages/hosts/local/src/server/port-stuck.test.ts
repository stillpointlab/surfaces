// A write that fails part way, and whose changes before it cannot be taken back
// either: the node port's file system calls are the seam. A temporary file in
// `locked/` cannot be written, and from then on no temporary file can be renamed
// back, so the message lists what stays, for a person to recover by hand. It
// names paths in the folder, and never the server's own.

import { existsSync } from 'node:fs';
import { rename, writeFile } from 'node:fs/promises';
import { join, sep } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createNodePort } from './port';
import { tempFolder, writeFiles } from './test-support';

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return { ...actual, rename: vi.fn(actual.rename), writeFile: vi.fn(actual.writeFile) };
});

/** An error shaped as Node's, its message naming the absolute paths. */
function refused(syscall: string, ...paths: string[]): NodeJS.ErrnoException {
  return Object.assign(
    new Error(`EACCES: permission denied, ${syscall} ${paths.map((p) => `'${p}'`).join(' -> ')}`),
    { code: 'EACCES', syscall, path: paths[0] }
  );
}

let folder: ReturnType<typeof tempFolder>;

beforeEach(async () => {
  folder = tempFolder();
  const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
  let failing = false;
  vi.mocked(writeFile).mockImplementation(async (path, ...rest) => {
    if (String(path).includes(`${sep}locked${sep}`)) {
      failing = true;
      throw refused('open', String(path));
    }
    return actual.writeFile(path, ...rest);
  });
  vi.mocked(rename).mockImplementation(async (from, to) => {
    if (failing && String(from).includes('.surfaces-tmp-')) {
      throw refused('rename', String(from), String(to));
    }
    return actual.rename(from, to);
  });
});
afterEach(() => {
  vi.mocked(writeFile).mockReset();
  vi.mocked(rename).mockReset();
  folder.cleanup();
});

describe('a write that cannot be taken back', () => {
  it('names what stays as paths in the folder, never the server’s own', async () => {
    writeFiles(folder.path, { 'a.md': 'a', 'gone.md': 'g', 'locked/c.md': 'c' });
    const answer = await createNodePort({ root: folder.path, warn: () => undefined }).put([
      { kind: 'write', path: 'a.md', content: 'A' },
      { kind: 'delete', path: 'gone.md' },
      { kind: 'write', path: 'locked/c.md', content: 'C' },
    ]);
    if (answer.ok) throw new Error('written');
    expect(answer.code).toBe('HOST_WRITE_FAILED');
    expect(answer.message).not.toContain(folder.path);
    expect(answer.message).toMatch(
      /^Could not write "locked\/c\.md" \(permission denied, EACCES\), and 2 of the changes before it could not be taken back: "gone\.md" is kept as "\.gone\.md\.surfaces-tmp-[0-9a-f]{16}" \(permission denied, EACCES\); "a\.md" holds what was written, and its earlier file is kept as "\.a\.md\.surfaces-tmp-[0-9a-f]{16}" \(permission denied, EACCES\)\. /
    );
    // Each file named is there, under the folder, to recover.
    const named = [...answer.message.matchAll(/"(\.[^"]+\.surfaces-tmp-[0-9a-f]{16})"/g)];
    expect(named).toHaveLength(2);
    for (const [, path] of named) expect(existsSync(join(folder.path, path))).toBe(true);
  });
});
