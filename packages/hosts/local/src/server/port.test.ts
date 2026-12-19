import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { validatorOf } from './conditional';
import { MAX_TEXT_BYTES } from './limits';
import { TEMP_NAME } from './paths';
import { createNodePort, cutName, isValidator, sweepKept, versionOf } from './port';
import { runTag } from './run';
import { git, gitEnv, makeRepository, openUnder, tempFolder, writeFiles } from './test-support';

import type { NodePort, NodePortChange } from './port';
import type { FolderNode } from '@stillpointlab/common-format/app';

let folder: ReturnType<typeof tempFolder>;
let env: NodeJS.ProcessEnv;

beforeEach(() => {
  folder = tempFolder();
  env = gitEnv(folder.path);
});
afterEach(() => folder.cleanup());

const paths = (nodes: FolderNode[]) =>
  nodes.map((node) => `${node.type === 'tree' ? 'd' : 'f'} ${node.path}`);
const read = (root: string, path: string) => readFileSync(join(root, path), 'utf8');
/** Every name under `root`, temporary files included: nothing may be left behind. */
const everything = (root: string) =>
  (readdirSync(root, { recursive: true }) as string[]).filter((p) => !p.startsWith('.git')).sort();

function port(root: string, extra: Partial<Parameters<typeof createNodePort>[0]> = {}): NodePort {
  return createNodePort({ root, env, ...extra });
}

describe('list', () => {
  it('in a repository: tracked and untracked files, not ignored ones or ones gone from disk', async () => {
    const root = join(folder.path, 'repo');
    makeRepository(root, env, {
      '.gitignore': 'dist/\n*.log\n',
      'a.md': 'a',
      'docs/b.md': 'b',
      'deleted.md': 'd',
    });
    writeFiles(root, {
      'new.md': 'n',
      'dist/out.js': 'x',
      'debug.log': 'l',
      'docs/deep/c.md': 'c',
    });
    // Tracked, but gone from disk: left out.
    rmSync(join(root, 'deleted.md'));

    const p = port(root);
    expect(await p.start()).toEqual({
      listing: 'git',
      gitFound: true,
      looksLikeRepository: false,
      git: 'repository',
    });
    expect(paths(await p.list())).toEqual([
      'f .gitignore',
      'f a.md',
      'd docs',
      'f docs/b.md',
      'd docs/deep',
      'f docs/deep/c.md',
      'f new.md',
    ]);
  });

  it('a folder inside a repository lists its own files, relative to itself', async () => {
    const root = join(folder.path, 'repo');
    makeRepository(root, env, { 'top.md': 't', 'pkg/a.md': 'a', 'pkg/src/b.ts': 'b' });
    const p = port(join(root, 'pkg'));
    expect(paths(await p.list())).toEqual(['f a.md', 'd src', 'f src/b.ts']);
  });

  it('a nested repository and a submodule are each one folder with nothing listed under it', async () => {
    const root = join(folder.path, 'repo');
    makeRepository(join(folder.path, 'other'), env, { 'o.md': 'o' });
    makeRepository(root, env, { 'a.md': 'a' });
    git(
      root,
      env,
      '-c',
      'protocol.file.allow=always',
      'submodule',
      'add',
      '-q',
      join(folder.path, 'other'),
      'sub'
    );
    git(root, env, 'commit', '-q', '-m', 'sub');
    makeRepository(join(root, 'nested'), env, { 'n.md': 'n' });

    expect(paths(await port(root).list())).toEqual([
      'f .gitmodules',
      'f a.md',
      'd nested',
      'd sub',
    ]);
  });

  it('outside a repository: a walk that skips .git and node_modules and lists ignored files', async () => {
    writeFiles(folder.path, {
      'a.md': 'a',
      'node_modules/x/index.js': 'x',
      'src/node_modules/y.js': 'y',
      '.gitignore': '*.log\n',
      'debug.log': 'l',
      'src/b.ts': 'b',
    });
    mkdirSync(join(folder.path, 'empty'));
    const p = port(folder.path);
    expect(await p.start()).toEqual({
      listing: 'walk',
      gitFound: true,
      looksLikeRepository: false,
      git: 'no-repository',
    });
    expect(paths(await p.list())).toEqual([
      'f .gitignore',
      'f a.md',
      'f debug.log',
      'd src',
      'f src/b.ts',
    ]);
  });

  it('with git off the PATH, a repository is walked and said to look like one', async () => {
    const root = join(folder.path, 'repo');
    makeRepository(root, env, { '.gitignore': '*.log\n', 'a.md': 'a' });
    writeFiles(root, { 'debug.log': 'l', 'pkg/b.md': 'b' });
    const noGit = { ...env, PATH: join(folder.path, 'empty-bin') };

    const p = port(root, { env: noGit });
    expect(await p.start()).toEqual({
      listing: 'walk',
      gitFound: false,
      looksLikeRepository: true,
      git: 'no-git',
    });
    expect(paths(await p.list())).toEqual([
      'f .gitignore',
      'f a.md',
      'f debug.log',
      'd pkg',
      'f pkg/b.md',
    ]);

    // A folder inside one, and a worktree's `.git` file, look like one too.
    expect((await port(join(root, 'pkg'), { env: noGit }).start()).looksLikeRepository).toBe(true);
    writeFiles(folder.path, { 'worktree/.git': 'gitdir: /elsewhere\n', 'plain/a.md': 'a' });
    expect(
      (await port(join(folder.path, 'worktree'), { env: noGit }).start()).looksLikeRepository
    ).toBe(true);
    expect(
      (await port(join(folder.path, 'plain'), { env: noGit }).start()).looksLikeRepository
    ).toBe(false);
  });
});

describe('get', () => {
  it('answers the text and a version that is a SHA-256 of the bytes', async () => {
    writeFiles(folder.path, { 'a.md': '# A\n' });
    const answer = await port(folder.path).get('a.md');
    expect(answer).toEqual({ ok: true, text: '# A\n', version: versionOf(Buffer.from('# A\n')) });
  });

  it('keeps a byte order mark and CRLF line breaks', async () => {
    writeFiles(folder.path, { 'bom.txt': '﻿one\r\ntwo' });
    const answer = await port(folder.path).get('bom.txt');
    expect(answer.ok && answer.text).toBe('﻿one\r\ntwo');
  });

  it.each([
    ['a missing file', 'missing.md', 'HOST_FILE_NOT_FOUND'],
    ['a folder', 'docs', 'HOST_FILE_NOT_FOUND'],
    ['a file with a NUL byte', 'nul.bin', 'HOST_NOT_TEXT'],
    ['bytes that are not UTF-8', 'latin1.txt', 'HOST_NOT_TEXT'],
    ['a file over 2 MiB', 'big.txt', 'HOST_FILE_TOO_LARGE'],
  ])('refuses %s', async (_what, path, code) => {
    writeFiles(folder.path, {
      'docs/x.md': 'x',
      'nul.bin': new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]),
      'latin1.txt': new Uint8Array([0x63, 0x61, 0x66, 0xe9]),
      'big.txt': 'a'.repeat(MAX_TEXT_BYTES + 1),
    });
    const answer = await port(folder.path).get(path);
    expect(answer).toMatchObject({ ok: false, code });
  });

  it('opens a file of exactly 2 MiB', async () => {
    writeFiles(folder.path, { 'edge.txt': 'a'.repeat(MAX_TEXT_BYTES) });
    expect((await port(folder.path).get('edge.txt')).ok).toBe(true);
  });
});

describe('put', () => {
  async function versionOfPath(p: NodePort, path: string): Promise<string> {
    const answer = await p.get(path);
    if (!answer.ok) throw new Error(answer.message);
    return answer.version;
  }

  it('writes with a matching base and answers the new version', async () => {
    writeFiles(folder.path, { 'a.md': 'old' });
    const p = port(folder.path);
    const base = await versionOfPath(p, 'a.md');
    const answer = await p.put([{ kind: 'write', path: 'a.md', content: 'new', base }]);
    expect(answer).toEqual({ ok: true, versions: { 'a.md': versionOf(Buffer.from('new')) } });
    expect(read(folder.path, 'a.md')).toBe('new');
    expect(everything(folder.path)).toEqual(['a.md']);
  });

  it('writes without a base, and keeps the file mode', async () => {
    writeFiles(folder.path, { 'run.sh': 'echo 1' });
    chmodSync(join(folder.path, 'run.sh'), 0o755);
    expect(
      (await port(folder.path).put([{ kind: 'write', path: 'run.sh', content: 'echo 2' }])).ok
    ).toBe(true);
    expect(statSync(join(folder.path, 'run.sh')).mode & 0o777).toBe(0o755);
  });

  it('one stale base refuses the whole call and writes nothing', async () => {
    writeFiles(folder.path, { 'a.md': 'a', 'b.md': 'b', 'c.md': 'c' });
    const p = port(folder.path);
    const a = await versionOfPath(p, 'a.md');
    const stale = versionOf(Buffer.from('what b was'));
    const answer = await p.put([
      { kind: 'write', path: 'a.md', content: 'A', base: a },
      { kind: 'create', path: 'new.md', content: 'N' },
      { kind: 'delete', path: 'c.md' },
      { kind: 'write', path: 'b.md', content: 'B', base: stale },
    ]);
    expect(answer).toMatchObject({ ok: false, code: 'HOST_FILE_CHANGED' });
    expect(answer.ok || answer.message).toContain('b.md');
    expect(everything(folder.path)).toEqual(['a.md', 'b.md', 'c.md']);
    expect([read(folder.path, 'a.md'), read(folder.path, 'b.md')]).toEqual(['a', 'b']);
  });

  it('a refusal anywhere in the call writes nothing (a create onto an existing file)', async () => {
    writeFiles(folder.path, { 'a.md': 'a', 'taken.md': 't' });
    const answer = await port(folder.path).put([
      { kind: 'write', path: 'a.md', content: 'A' },
      { kind: 'create', path: 'taken.md', content: 'T' },
    ]);
    expect(answer).toMatchObject({ ok: false, code: 'HOST_PATH_EXISTS' });
    expect(read(folder.path, 'a.md')).toBe('a');
  });

  it('creates a file, with the folders it needs', async () => {
    const p = port(folder.path);
    const answer = await p.put([{ kind: 'create', path: 'new/deep/n.md', content: 'n' }]);
    expect(answer).toEqual({
      ok: true,
      versions: { 'new/deep/n.md': versionOf(Buffer.from('n')) },
    });
    expect(read(folder.path, 'new/deep/n.md')).toBe('n');
  });

  it.each([
    ['a create onto a file', [{ kind: 'create', path: 'a.md', content: '' }], 'HOST_PATH_EXISTS'],
    ['a create onto a folder', [{ kind: 'create', path: 'docs', content: '' }], 'HOST_PATH_EXISTS'],
    [
      'a create under a file',
      [{ kind: 'create', path: 'a.md/x.md', content: '' }],
      'HOST_PATH_EXISTS',
    ],
    [
      'a move onto a file',
      [{ kind: 'move', from: 'a.md', path: 'docs/b.md', content: '' }],
      'HOST_PATH_EXISTS',
    ],
    [
      'a write of a missing file',
      [{ kind: 'write', path: 'no.md', content: '' }],
      'HOST_FILE_NOT_FOUND',
    ],
    [
      'a move of a missing file',
      [{ kind: 'move', from: 'no.md', path: 'docs/b.md', content: '' }],
      'HOST_FILE_NOT_FOUND',
    ],
    ['a delete of a missing file', [{ kind: 'delete', path: 'no.md' }], 'HOST_FILE_NOT_FOUND'],
    ['a delete of a folder', [{ kind: 'delete', path: 'docs' }], 'HOST_FILE_NOT_FOUND'],
    [
      'a stale base on a move',
      [{ kind: 'move', from: 'a.md', path: 'c.md', base: 'stale' }],
      'HOST_FILE_CHANGED',
    ],
    [
      'a stale base on a delete',
      [{ kind: 'delete', path: 'a.md', base: 'stale' }],
      'HOST_FILE_CHANGED',
    ],
    [
      'two new files where one is the folder of the other',
      [
        { kind: 'create', path: 'n', content: '' },
        { kind: 'create', path: 'n/m.md', content: '' },
      ],
      'HOST_PATH_EXISTS',
    ],
    [
      'one path named twice',
      [
        { kind: 'write', path: 'a.md', content: '1' },
        { kind: 'delete', path: 'a.md' },
      ],
      'HOST_BAD_REQUEST',
    ],
    ['an unknown kind', [{ kind: 'chmod', path: 'a.md' }], 'HOST_BAD_REQUEST'],
    ['a write without content', [{ kind: 'write', path: 'a.md' }], 'HOST_BAD_REQUEST'],
  ])('refuses %s, and writes nothing', async (_what, changes, code) => {
    writeFiles(folder.path, { 'a.md': 'a', 'docs/b.md': 'b' });
    const answer = await port(folder.path).put(changes as never);
    expect(answer).toMatchObject({ ok: false, code });
    expect(everything(folder.path)).toEqual(['a.md', 'docs', 'docs/b.md']);
  });

  it('moves a file with new content, keeping its mode, and removes the folder it emptied', async () => {
    writeFiles(folder.path, { 'old/a.sh': 'echo a', 'keep.md': 'k' });
    chmodSync(join(folder.path, 'old/a.sh'), 0o755);
    const p = port(folder.path);
    const base = await versionOfPath(p, 'old/a.sh');
    const answer = await p.put([
      { kind: 'move', from: 'old/a.sh', path: 'new/b.sh', content: 'echo b', base },
    ]);
    expect(answer).toEqual({
      ok: true,
      versions: { 'new/b.sh': versionOf(Buffer.from('echo b')) },
    });
    expect(everything(folder.path)).toEqual(['keep.md', 'new', 'new/b.sh']);
    expect(statSync(join(folder.path, 'new/b.sh')).mode & 0o777).toBe(0o755);
  });

  it('moves a file that is not text without content, keeping its bytes', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]);
    writeFiles(folder.path, { 'img/a.png': png });
    const answer = await port(folder.path).put([
      { kind: 'move', from: 'img/a.png', path: 'b.png' },
    ]);
    expect(answer).toEqual({ ok: true, versions: { 'b.png': versionOf(png) } });
    expect(new Uint8Array(readFileSync(join(folder.path, 'b.png')))).toEqual(png);
    expect(everything(folder.path)).toEqual(['b.png']);
  });

  it('moves a file over the text bound and answers its validator, the one it had before', async () => {
    const big = new Uint8Array(MAX_TEXT_BYTES + 1);
    writeFiles(folder.path, { 'film/a.mp4': big, 'b.bin': new Uint8Array(MAX_TEXT_BYTES) });
    const p = port(folder.path);
    const before = validatorOf(statSync(join(folder.path, 'film/a.mp4'), { bigint: true }));
    const answer = await p.put([{ kind: 'move', from: 'film/a.mp4', path: 'b.mp4' }]);
    // A rename keeps the time: the validator a page held before is the one answered.
    expect(answer).toEqual({ ok: true, versions: { 'b.mp4': before } });
    expect(isValidator(before)).toBe(true);
    expect(validatorOf(statSync(join(folder.path, 'b.mp4'), { bigint: true }))).toBe(before);
    // Taken as a base by the next move, as the journal's undo sends it.
    expect(
      await p.put([{ kind: 'move', from: 'b.mp4', path: 'film/a.mp4', base: before }])
    ).toMatchObject({ ok: true });
    // At the bound, the file is text-sized: its SHA-256, as before.
    expect(await p.put([{ kind: 'move', from: 'b.bin', path: 'c.bin' }])).toEqual({
      ok: true,
      versions: { 'c.bin': versionOf(new Uint8Array(MAX_TEXT_BYTES)) },
    });
  });

  it('deletes files, with a base, and removes the folders left empty', async () => {
    writeFiles(folder.path, { 'a/b/c.md': 'c', 'a/b/d.md': 'd', 'e.md': 'e' });
    const p = port(folder.path);
    const base = await versionOfPath(p, 'a/b/c.md');
    const answer = await p.put([
      { kind: 'delete', path: 'a/b/c.md', base },
      { kind: 'delete', path: 'a/b/d.md' },
    ]);
    expect(answer).toEqual({ ok: true, versions: {} });
    expect(everything(folder.path)).toEqual(['e.md']);
  });

  it.skipIf(process.getuid?.() === 0)(
    'a write that fails part way (a folder it cannot write) takes back the changes before it',
    async () => {
      writeFiles(folder.path, { 'a.md': 'a', 'b.md': 'b', 'locked/c.md': 'c', 'gone.md': 'g' });
      chmodSync(join(folder.path, 'locked'), 0o555);
      try {
        const answer = await port(folder.path).put([
          { kind: 'write', path: 'a.md', content: 'A' },
          { kind: 'create', path: 'new/n.md', content: 'N' },
          { kind: 'delete', path: 'gone.md' },
          { kind: 'move', from: 'b.md', path: 'moved/b.md' },
          { kind: 'write', path: 'locked/c.md', content: 'C' },
        ]);
        if (answer.ok) throw new Error('written');
        expect(answer.code).toBe('HOST_WRITE_FAILED');
        // The path named and why, in words: not the server's path, nor its temporary file.
        expect(answer.message).toBe(
          'Could not write "locked/c.md" (permission denied, EACCES); nothing was changed.'
        );
        expect(answer.message).not.toContain(folder.path);
        expect(answer.message).not.toContain('surfaces-tmp');
      } finally {
        chmodSync(join(folder.path, 'locked'), 0o755);
      }
      expect(everything(folder.path)).toEqual(['a.md', 'b.md', 'gone.md', 'locked', 'locked/c.md']);
      expect(['a.md', 'b.md', 'gone.md', 'locked/c.md'].map((p) => read(folder.path, p))).toEqual([
        'a',
        'b',
        'g',
        'c',
      ]);
    }
  );

  it.skipIf(process.getuid?.() === 0)(
    'bytes for a folder it cannot write answer HOST_WRITE_FAILED, as text does, with nothing left',
    async () => {
      writeFiles(folder.path, { 'locked/c.md': 'c' });
      chmodSync(join(folder.path, 'locked'), 0o555);
      try {
        const answer = await port(folder.path).put([
          { kind: 'create', path: 'locked/n.png', bytes: new Blob([new Uint8Array([1, 2])]) },
        ]);
        if (answer.ok) throw new Error('written');
        expect(answer.code).toBe('HOST_WRITE_FAILED');
        expect(answer.message).toBe(
          'Could not write "locked/n.png" (permission denied, EACCES); nothing was changed.'
        );
        expect(answer.message).not.toContain(folder.path);
        expect(answer.message).not.toContain('surfaces-tmp');
      } finally {
        chmodSync(join(folder.path, 'locked'), 0o755);
      }
      expect(everything(folder.path)).toEqual(['locked', 'locked/c.md']);
    }
  );

  it('two puts at once run one after the other: the second sees the first', async () => {
    writeFiles(folder.path, { 'a.md': 'a' });
    const p = port(folder.path);
    const base = await versionOfPath(p, 'a.md');
    const [first, second] = await Promise.all([
      p.put([{ kind: 'write', path: 'a.md', content: 'first', base }]),
      p.put([{ kind: 'write', path: 'a.md', content: 'second', base }]),
    ]);
    expect(first.ok).toBe(true);
    expect(second).toMatchObject({ ok: false, code: 'HOST_FILE_CHANGED' });
    expect(read(folder.path, 'a.md')).toBe('first');

    // And two creates of one path: one wins, the other is told it exists.
    const both = await Promise.all([
      p.put([{ kind: 'create', path: 'n.md', content: '1' }]),
      p.put([{ kind: 'create', path: 'n.md', content: '2' }]),
    ]);
    expect(both.map((answer) => answer.ok)).toEqual([true, false]);
    expect(both[1]).toMatchObject({ code: 'HOST_PATH_EXISTS' });
    expect(read(folder.path, 'n.md')).toBe('1');
  });

  it('moving a symbolic link without content preserves the link and its target', async () => {
    writeFiles(folder.path, { 'target.md': 't' });
    symlinkSync('target.md', join(folder.path, 'link.md'));
    const moved = await port(folder.path).put([
      { kind: 'move', from: 'link.md', path: 'other.md' },
    ]);
    expect(moved.ok).toBe(true);
    expect(existsSync(join(folder.path, 'link.md'))).toBe(false);
    expect(lstatSync(join(folder.path, 'other.md')).isSymbolicLink()).toBe(true);
    expect(readlinkSync(join(folder.path, 'other.md'))).toBe('target.md');
  });

  it('answers an empty call with no versions', async () => {
    expect(await port(folder.path).put([])).toEqual({ ok: true, versions: {} });
  });

  it('status is empty until git arrives', async () => {
    expect(await port(folder.path).status()).toEqual({});
    expect(existsSync(folder.path)).toBe(true);
  });
});

describe('bytes', () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
  const validator = (path: string) => validatorOf(statSync(path, { bigint: true }));

  /** A body of these chunks, which fails with `error` after them when one is given. */
  function body(chunks: Uint8Array[], error?: Error): ReadableStream<Uint8Array> {
    return new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        if (error) controller.error(error);
        else controller.close();
      },
    });
  }

  it("answers the file's validator as its version, the raw route's ETag", async () => {
    const p = port(folder.path);
    const answer = await p.put([{ kind: 'create', path: 'dot.png', bytes: new Blob([PNG]) }]);
    expect(answer).toEqual({
      ok: true,
      versions: { 'dot.png': validator(join(folder.path, 'dot.png')) },
    });
    expect(isValidator(answer.ok ? answer.versions['dot.png'] : '')).toBe(true);
    expect(isValidator(versionOf(PNG))).toBe(false);
    expect(everything(folder.path)).toEqual(['dot.png']);
  });

  it('checks a validator by the size and time alone, without reading the bytes', async () => {
    writeFiles(folder.path, { 'dot.png': PNG });
    const file = join(folder.path, 'dot.png');
    // A time of whole seconds, which `utimes` sets exactly.
    utimesSync(file, 1_700_000_000, 1_700_000_000);
    const base = validator(file);
    // Other bytes of the same size, given the same time back: the hash would
    // tell them apart, and the validator does not, which says it was not read.
    writeFiles(folder.path, { 'dot.png': PNG.map((byte) => byte ^ 1) });
    utimesSync(file, 1_700_000_000, 1_700_000_000);
    expect(validator(file)).toBe(base);
    const answer = await port(folder.path).put([
      { kind: 'write', path: 'dot.png', bytes: new Blob([PNG]), base },
    ]);
    expect(answer.ok).toBe(true);
  });

  it("keeps a replaced file's permission bits", async () => {
    writeFiles(folder.path, { 'tool.bin': PNG });
    chmodSync(join(folder.path, 'tool.bin'), 0o750);
    const answer = await port(folder.path).put([
      { kind: 'write', path: 'tool.bin', bytes: new Blob([PNG, PNG]) },
    ]);
    expect(answer.ok).toBe(true);
    expect(statSync(join(folder.path, 'tool.bin')).mode & 0o777).toBe(0o750);
    expect(readFileSync(join(folder.path, 'tool.bin'))).toEqual(Buffer.from([...PNG, ...PNG]));
  });

  it('leaves no temporary file when a call with a Blob is refused', async () => {
    writeFiles(folder.path, { 'a.md': 'a', 'dot.png': PNG });
    const answer = await port(folder.path).put([
      { kind: 'write', path: 'dot.png', bytes: new Blob([PNG, PNG]) },
      { kind: 'write', path: 'a.md', content: 'A', base: 'stale' },
    ]);
    expect(answer).toMatchObject({ ok: false, code: 'HOST_FILE_CHANGED' });
    expect(everything(folder.path)).toEqual(['a.md', 'dot.png']);
  });

  it('receives a body beside its target, and puts it in place', async () => {
    mkdirSync(join(folder.path, 'pictures'));
    const p = port(folder.path);
    const where = await p.receivingFolder('pictures/new/dot.png');
    expect(where).toEqual({ folder: join(folder.path, 'pictures') });
    const got = await p.receive(
      join(folder.path, 'pictures'),
      'pictures/new/dot.png',
      body([PNG]),
      {
        limit: 100,
        length: PNG.length,
      }
    );
    if (!got.ok) throw new Error(got.message);
    expect(got.bytes.size).toBe(PNG.length);
    // Named for the run that receives it: a later run removes it if this one is killed.
    expect(everything(folder.path)).toEqual([
      'pictures',
      expect.stringMatching(
        new RegExp(`^pictures/\\.dot\\.png\\.surfaces-tmp-${runTag()}-${process.pid}-[0-9a-f]{8}$`)
      ),
    ]);
    // The listing passes over the file on its way.
    expect(paths(await p.list())).toEqual([]);
    const answer = await p.put([
      { kind: 'create', path: 'pictures/new/dot.png', bytes: got.bytes },
    ]);
    expect(answer).toEqual({
      ok: true,
      versions: { 'pictures/new/dot.png': validator(join(folder.path, 'pictures/new/dot.png')) },
    });
    expect(everything(folder.path)).toEqual(['pictures', 'pictures/new', 'pictures/new/dot.png']);
  });

  it.each(['create', 'write'] as const)(
    'refuses a %s of bytes whose request has ended, under its lock, and writes nothing (review M3)',
    async (kind) => {
      writeFiles(folder.path, { 'dot.png': PNG });
      const p = port(folder.path);
      const cancel = new AbortController();
      const path = kind === 'create' ? 'new.png' : 'dot.png';
      const got = await p.receive(folder.path, path, body([PNG, PNG]), {
        limit: 100,
        signal: cancel.signal,
      });
      if (!got.ok) throw new Error(got.message);
      cancel.abort();
      const change: NodePortChange =
        kind === 'create'
          ? { kind, path, bytes: got.bytes }
          : { kind, path, base: validator(join(folder.path, path)), bytes: got.bytes };
      expect(await p.put([change])).toEqual({
        ok: false,
        code: 'HOST_BAD_REQUEST',
        message: `The request for "${path}" ended before its file was put in place; nothing was written.`,
      });
      expect(everything(folder.path)).toEqual(['dot.png']);
      expect(readFileSync(join(folder.path, 'dot.png'))).toEqual(Buffer.from(PNG));
    }
  );

  describe('a received file another program took the place of (review H3)', () => {
    let root: string;
    let outside: string;
    beforeEach(() => {
      root = join(folder.path, 'served');
      outside = join(folder.path, 'outside.txt');
      writeFiles(folder.path, { 'served/bait.png': PNG, 'outside.txt': 'private' });
      chmodSync(join(root, 'bait.png'), 0o640);
      chmodSync(outside, 0o600);
    });

    /** Receive a body for `path`, then put `swap` at the received file's name. */
    async function receivedThenSwapped(
      p: NodePort,
      path: string,
      swap: (file: string) => void
    ): Promise<{ file: string; size: number }> {
      const got = await p.receive(root, path, body([PNG, PNG]), { limit: 100 });
      if (!got.ok) throw new Error(got.message);
      // Readable by its owner alone while it waits to be put in place.
      expect(statSync(got.bytes.file).mode & 0o777).toBe(0o600);
      swap(got.bytes.file);
      return got.bytes;
    }

    const toLink = (file: string) => {
      rmSync(file);
      symlinkSync(outside, file);
    };

    /** Put another file, readable by its owner alone, at the received file's name. */
    const toOther = (file: string) => {
      rmSync(file);
      writeFiles(root, { 'theirs.png': 'theirs' });
      chmodSync(join(root, 'theirs.png'), 0o600);
      // A second name, to read its bits once the port has removed the first.
      linkSync(join(root, 'theirs.png'), join(folder.path, 'theirs-seen.png'));
      renameSync(join(root, 'theirs.png'), file);
    };

    it.each<[string, (file: string) => void, string]>([
      ['a symbolic link to a file outside the folder', toLink, 'outside.txt'],
      ['another file', toOther, 'theirs-seen.png'],
    ])(
      'refuses a write when it is %s, changes no bits, and leaves the file whole',
      async (_what, swap, theirs) => {
        const p = port(root);
        const bytes = await receivedThenSwapped(p, 'bait.png', swap);
        const answer = await p.put([{ kind: 'write', path: 'bait.png', bytes: bytes as never }]);
        expect(answer).toEqual({
          ok: false,
          code: 'HOST_WRITE_FAILED',
          message:
            'Could not write "bait.png" (another program replaced the new file before it was put in place); nothing was changed.',
        });
        expect(statSync(join(folder.path, theirs)).mode & 0o777).toBe(0o600);
        expect(read(folder.path, 'outside.txt')).toBe('private');
        expect(lstatSync(join(root, 'bait.png')).isFile()).toBe(true);
        expect(statSync(join(root, 'bait.png')).mode & 0o777).toBe(0o640);
        expect(readFileSync(join(root, 'bait.png'))).toEqual(Buffer.from(PNG));
        expect(everything(root)).toEqual(['bait.png']);
      }
    );

    it('refuses a create when it is a symbolic link, and makes nothing', async () => {
      const p = port(root);
      const bytes = await receivedThenSwapped(p, 'new/dot.png', toLink);
      const answer = await p.put([{ kind: 'create', path: 'new/dot.png', bytes: bytes as never }]);
      expect(answer).toMatchObject({ ok: false, code: 'HOST_WRITE_FAILED' });
      expect(statSync(outside).mode & 0o777).toBe(0o600);
      expect(everything(root)).toEqual(['bait.png']);
    });

    // A disk gives a removed file's inode number to the next file made (ext4
    // at once, as CI's does), but not while the removed one is open: so the
    // port holds what it received open, and the other file cannot carry its
    // number. Linux says what a process holds open.
    it.runIf(process.platform === 'linux')(
      'holds the received file open until it is done with, so another file at its name has another number',
      async () => {
        const p = port(root);
        const got = await p.receive(root, 'bait.png', body([PNG, PNG]), { limit: 100 });
        if (!got.ok) throw new Error(got.message);
        const { ino } = lstatSync(got.bytes.file);
        expect(openUnder(root)).toEqual([got.bytes.file]);
        toOther(got.bytes.file);
        expect(lstatSync(got.bytes.file).ino).not.toBe(ino);
        expect(openUnder(root)).toHaveLength(1);
        expect(await p.put([{ kind: 'write', path: 'bait.png', bytes: got.bytes }])).toMatchObject({
          ok: false,
          code: 'HOST_WRITE_FAILED',
        });
        expect(openUnder(root)).toEqual([]);
      }
    );
  });

  describe.runIf(process.platform === 'linux')('a received file’s handle', () => {
    /** Receive two pictures' worth for `path`. */
    async function receiveFor(p: NodePort, path: string, signal?: AbortSignal) {
      const got = await p.receive(folder.path, path, body([PNG, PNG]), { limit: 100, signal });
      if (!got.ok) throw new Error(got.message);
      return got.bytes;
    }

    it.each<[string, (p: NodePort) => Promise<unknown>]>([
      [
        'put in place by a write',
        async (p) =>
          p.put([{ kind: 'write', path: 'dot.png', bytes: await receiveFor(p, 'dot.png') }]),
      ],
      [
        'put in place by a create',
        async (p) =>
          p.put([{ kind: 'create', path: 'new.png', bytes: await receiveFor(p, 'new.png') }]),
      ],
      [
        'refused before anything is written',
        async (p) =>
          p.put([
            {
              kind: 'write',
              path: 'dot.png',
              base: '"0-0"',
              bytes: await receiveFor(p, 'dot.png'),
            },
          ]),
      ],
      [
        'refused for a request that has ended',
        async (p) => {
          const cancel = new AbortController();
          const bytes = await receiveFor(p, 'new.png', cancel.signal);
          cancel.abort();
          return p.put([{ kind: 'create', path: 'new.png', bytes }]);
        },
      ],
      [
        'taken back when a later change of the call fails',
        async (p) => {
          const first = await receiveFor(p, 'dot.png');
          const second = await receiveFor(p, 'new.png');
          rmSync(second.file);
          symlinkSync(join(folder.path, 'dot.png'), second.file);
          return p.put([
            { kind: 'write', path: 'dot.png', bytes: first },
            { kind: 'create', path: 'new.png', bytes: second },
          ]);
        },
      ],
      ['let go without a put', async (p) => p.discard(await receiveFor(p, 'new.png'))],
      [
        'removed at the stop, never put',
        async (p) => {
          await receiveFor(p, 'new.png');
          await p.close();
        },
      ],
    ])('is closed once it is %s, and the file is gone', async (_what, run) => {
      writeFiles(folder.path, { 'dot.png': PNG });
      await run(port(folder.path));
      expect(openUnder(folder.path)).toEqual([]);
      expect(everything(folder.path).filter((name) => TEMP_NAME.test(name))).toEqual([]);
    });
  });

  it('removes a received file when the call is refused', async () => {
    writeFiles(folder.path, { 'dot.png': PNG });
    const p = port(folder.path);
    const got = await p.receive(folder.path, 'dot.png', body([PNG]), { limit: 100 });
    if (!got.ok) throw new Error(got.message);
    const answer = await p.put([
      { kind: 'write', path: 'dot.png', bytes: got.bytes, base: '"0-0"' },
    ]);
    expect(answer).toMatchObject({ ok: false, code: 'HOST_FILE_CHANGED' });
    expect(everything(folder.path)).toEqual(['dot.png']);
  });

  it('takes as received bytes only what `receive` answered', async () => {
    writeFiles(folder.path, { 'secret.txt': 'not to be moved', 'a.md': 'a' });
    const forged = { file: join(folder.path, 'secret.txt'), size: 15 };
    const answer = await port(folder.path).put([
      { kind: 'write', path: 'a.md', bytes: forged as never },
    ]);
    expect(answer).toMatchObject({ ok: false, code: 'HOST_BAD_REQUEST' });
    expect(read(folder.path, 'secret.txt')).toBe('not to be moved');
    expect(read(folder.path, 'a.md')).toBe('a');
  });

  it.each<[string, () => ReadableStream<Uint8Array>, { limit: number; length?: number }, string]>([
    [
      'a body past the limit',
      () => body([PNG, PNG]),
      { limit: PNG.length + 1 },
      'HOST_BODY_TOO_LARGE',
    ],
    [
      'a body that fails part-way',
      () => body([PNG], new Error('closed')),
      { limit: 100 },
      'HOST_BAD_REQUEST',
    ],
    [
      'a body short of its length',
      () => body([PNG]),
      { limit: 100, length: 13 },
      'HOST_BAD_REQUEST',
    ],
  ])('refuses %s, and leaves no file', async (_what, make, options, code) => {
    const got = await port(folder.path).receive(folder.path, 'dot.png', make(), options);
    expect(got).toMatchObject({ ok: false, code });
    expect(everything(folder.path)).toEqual([]);
  });

  it('leaves the rest of a body refused for its size unread, for the caller', async () => {
    const stream = body([PNG, PNG, PNG]);
    const got = await port(folder.path).receive(folder.path, 'dot.png', stream, { limit: 12 });
    expect(got).toMatchObject({ ok: false, code: 'HOST_BODY_TOO_LARGE' });
    const reader = stream.getReader();
    expect((await reader.read()).value).toEqual(PNG);
  });

  it("answers the free space of a folder's file system", async () => {
    const free = await port(folder.path).freeSpace(folder.path);
    expect(free).toBeGreaterThan(0);
  });

  it.each([
    ['../out.png', 'HOST_PATH_OUTSIDE_ROOT'],
    ['.git/x', 'HOST_PATH_INVALID'],
    ['a//b.png', 'HOST_PATH_INVALID'],
  ])('refuses to receive for %s', async (path, code) => {
    expect(await port(folder.path).receivingFolder(path)).toMatchObject({ ok: false, code });
  });
});

describe('the stop, and what a run stopped by force left (review M1)', () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);

  /** A body that sends `first`, then nothing until it is ended. */
  function heldBody(first: Uint8Array) {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        controller = c;
        c.enqueue(first);
      },
    });
    return { stream, end: () => controller.close() };
  }

  it('removes what it is receiving and what it received for no write yet, and writes nothing after', async () => {
    writeFiles(folder.path, { 'a.md': 'a' });
    const p = port(folder.path);
    const done = await p.receive(folder.path, 'done.png', new Blob([PNG]).stream(), {
      limit: 100,
    });
    if (!done.ok) throw new Error(done.message);
    const held = heldBody(PNG);
    const arriving = p.receive(folder.path, 'held.png', held.stream, { limit: 100 });
    for (let i = 0; i < 100 && everything(folder.path).length < 3; i++) {
      await new Promise((wait) => setTimeout(wait, 10));
    }
    expect(everything(folder.path)).toHaveLength(3);
    await p.close();
    expect(everything(folder.path)).toEqual(['a.md']);
    held.end();
    // What arrives after the stop is let go, and no write is made.
    const late = await arriving;
    if (late.ok) {
      expect(await p.put([{ kind: 'create', path: 'held.png', bytes: late.bytes }])).toMatchObject({
        code: 'HOST_CLOSED',
      });
    }
    expect(await p.put([{ kind: 'create', path: 'done.png', bytes: done.bytes }])).toMatchObject({
      ok: false,
      code: 'HOST_CLOSED',
    });
    expect(await p.put([{ kind: 'write', path: 'a.md', content: 'A' }])).toMatchObject({
      code: 'HOST_CLOSED',
    });
    expect(
      await p.receive(folder.path, 'new.png', new Blob([PNG]).stream(), { limit: 100 })
    ).toMatchObject({ ok: false, code: 'HOST_CLOSED' });
    expect(everything(folder.path)).toEqual(['a.md']);
    expect(read(folder.path, 'a.md')).toBe('a');
  });

  it('waits for a write under way to land', async () => {
    writeFiles(folder.path, { 'a.md': 'a' });
    const p = port(folder.path);
    const writing = p.put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    await new Promise((wait) => setImmediate(wait));
    await p.close();
    expect(everything(folder.path)).toEqual(['a.md']);
    expect(read(folder.path, 'a.md')).toBe('A');
    expect((await writing).ok).toBe(true);
  });

  describe.each([
    ['in a repository', true],
    ['outside one', false],
  ])('the listing %s', (_where, repository) => {
    it('removes the files a run now over made to put in place, and leaves every other', async () => {
      const gone = spawnSync(process.execPath, ['-e', '0']).pid!;
      const here = runTag();
      const elsewhere = here === '00000000' ? '11111111' : '00000000';
      const files = {
        'a.md': 'a',
        // A run of this machine and namespace that is over: removed.
        [`pics/.big.png.surfaces-tmp-${here}-${gone}-0a0b0c0d`]: 'part',
        // A run still running here, this one, and one in another namespace: left.
        [`.b.png.surfaces-tmp-${here}-${process.ppid}-0a0b0c0d`]: 'part',
        [`.c.png.surfaces-tmp-${here}-${process.pid}-0a0b0c0d`]: 'part',
        [`.d.png.surfaces-tmp-${elsewhere}-${gone}-0a0b0c0d`]: 'part',
        // A file kept aside during a write, or of the shape before: left.
        '.e.md.surfaces-tmp-0123456789abcdef': 'earlier bytes',
      };
      if (repository) makeRepository(folder.path, env, { 'a.md': 'a' });
      writeFiles(folder.path, files);
      const p = port(folder.path);
      expect(paths(await p.list())).toEqual(['f a.md']);
      expect(everything(folder.path)).toEqual(
        [
          '.b.png.surfaces-tmp-' + `${here}-${process.ppid}-0a0b0c0d`,
          '.c.png.surfaces-tmp-' + `${here}-${process.pid}-0a0b0c0d`,
          '.d.png.surfaces-tmp-' + `${elsewhere}-${gone}-0a0b0c0d`,
          '.e.md.surfaces-tmp-0123456789abcdef',
          'a.md',
          'pics',
        ].sort()
      );
    });
  });
});

describe('a name as long as the disk allows (review L16)', () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
  // 255 bytes each: the longest name the disk takes.
  const ascii = `${'a'.repeat(251)}.png`;
  const wide = '語'.repeat(85);

  /** A temporary name is a name the disk takes, the rule finds it, and it is whole UTF-8. */
  function fits(file: string): void {
    const name = basename(file);
    expect(Buffer.byteLength(name)).toBeLessThanOrEqual(255);
    expect(name).toMatch(TEMP_NAME);
    expect(Buffer.from(name).toString('utf8')).toBe(name);
    expect(name).not.toContain('\ufffd');
  }

  it.each([
    ['ASCII', ascii],
    ['three-byte characters', wide],
  ])(
    'of %s: a create and a write, of text and of bytes, land and leave nothing',
    async (_what, name) => {
      expect(Buffer.byteLength(name)).toBe(255);
      const root = join(folder.path, 'served');
      mkdirSync(root);
      const p = port(root, { keepIn: join(folder.path, 'keep') });
      expect((await p.put([{ kind: 'create', path: `t/${name}`, content: 'x' }])).ok).toBe(true);
      expect((await p.put([{ kind: 'write', path: `t/${name}`, content: 'y' }])).ok).toBe(true);
      expect(read(root, `t/${name}`)).toBe('y');
      mkdirSync(join(root, 'b'));
      const received = await p.receive(join(root, 'b'), `b/${name}`, new Blob([PNG]).stream(), {
        limit: 100,
      });
      if (!received.ok) throw new Error(received.message);
      fits(received.bytes.file);
      expect((await p.put([{ kind: 'create', path: `b/${name}`, bytes: received.bytes }])).ok).toBe(
        true
      );
      const validator = validatorOf(statSync(join(root, 'b', name), { bigint: true }));
      const again = await p.put([
        { kind: 'write', path: `b/${name}`, base: validator, bytes: new Blob([PNG, PNG]) },
      ]);
      expect(again.ok).toBe(true);
      expect(statSync(join(root, 'b', name)).size).toBe(PNG.length * 2);
      // Kept for undo by link, under a name the disk takes too.
      const kept = await p.keep!.keep(`b/${name}`);
      if (kept === null) throw new Error('not kept');
      expect(
        Buffer.byteLength(basename((kept.bytes as unknown as { file: string }).file))
      ).toBeLessThanOrEqual(255);
      await p.closeKept();
      expect(everything(root)).toEqual(['b', `b/${name}`, 't', `t/${name}`]);
    }
  );

  it('cuts a name by bytes, never inside a character', () => {
    expect(cutName('abc', 10)).toBe('abc');
    expect(cutName('abcdef', 4)).toBe('abcd');
    // Three bytes each: 7 bytes of room take two.
    expect(cutName('語語語', 7)).toBe('語語');
    // A character outside the BMP is four bytes, two UTF-16 units: whole or not at all.
    expect(cutName('a😀b', 4)).toBe('a');
    expect(cutName('a😀b', 5)).toBe('a😀');
  });
});

describe("the journal's folder", () => {
  const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
  let parent: string;
  let root: string;
  beforeEach(() => {
    parent = join(folder.path, 'cache', 'surfaces');
    root = join(folder.path, 'served');
    writeFiles(root, { 'pic.png': PNG, 'a.md': 'a' });
  });

  const runFolders = () => (existsSync(parent) ? readdirSync(parent) : []);

  it('keeps a file as a second link to the same inode, in a folder of the run’s own', async () => {
    const p = port(root, { keepIn: parent });
    expect(runFolders()).toEqual([]);
    const kept = await p.keep!.keep('pic.png');
    if (kept === null) throw new Error('not kept');
    const [run] = runFolders();
    expect(run).toMatch(new RegExp(`^journal-${runTag()}-${process.pid}-[0-9a-f]+$`));
    expect(statSync(join(parent, run)).mode & 0o777).toBe(0o700);
    const file = statSync(join(root, 'pic.png'), { bigint: true });
    const copy = readdirSync(join(parent, run)).map((name) =>
      statSync(join(parent, run, name), { bigint: true })
    );
    expect(copy).toHaveLength(1);
    expect(copy[0].ino).toBe(file.ino);
    expect(file.nlink).toBe(2n);
    expect(kept.version).toBe(validatorOf(file));
    expect(kept.size).toBe(PNG.length);
  });

  it('makes a file from one kept by a link back, reading nothing, and drops it by unlinking', async () => {
    const p = port(root, { keepIn: parent });
    const kept = (await p.keep!.keep('pic.png'))!;
    const deleted = await p.put([{ kind: 'delete', path: 'pic.png', base: kept.version }]);
    expect(deleted.ok).toBe(true);
    expect(existsSync(join(root, 'pic.png'))).toBe(false);
    // Unreadable: a read of it would fail, a link does not need one.
    const [run] = runFolders();
    const [name] = readdirSync(join(parent, run));
    chmodSync(join(parent, run, name), 0o000);
    const made = await p.put([
      { kind: 'create', path: 'again/pic.png', bytes: kept.bytes as never },
    ]);
    expect(made).toEqual({ ok: true, versions: { 'again/pic.png': kept.version } });
    chmodSync(join(parent, run, name), 0o644);
    expect(statSync(join(root, 'again/pic.png')).ino).toBe(statSync(join(parent, run, name)).ino);
    expect(readFileSync(join(root, 'again/pic.png'))).toEqual(Buffer.from(PNG));
    await p.keep!.drop(kept);
    expect(readdirSync(join(parent, run))).toEqual([]);
    expect(readFileSync(join(root, 'again/pic.png'))).toEqual(Buffer.from(PNG));
  });

  it('keeps nothing that is not a file, and a symbolic link is not kept as its target', async () => {
    symlinkSync('pic.png', join(root, 'link.png'));
    const p = port(root, { keepIn: parent });
    expect(await p.keep!.keep('link.png')).toBeNull();
    expect(await p.keep!.keep('none.png')).toBeNull();
    expect(await p.keep!.keep('../outside.png')).toBeNull();
  });

  it('takes a kept file only in a create, and only one the folder made', async () => {
    const p = port(root, { keepIn: parent });
    const kept = (await p.keep!.keep('pic.png'))!;
    expect(
      await p.put([{ kind: 'write', path: 'a.md', bytes: kept.bytes as never }])
    ).toMatchObject({ code: 'HOST_BAD_REQUEST' });
    const forged = { file: join(root, 'a.md'), size: 1 };
    expect(await p.put([{ kind: 'create', path: 'b.md', bytes: forged as never }])).toMatchObject({
      code: 'HOST_BAD_REQUEST',
    });
  });

  it('empties and removes the run’s folder when asked at the stop', async () => {
    const p = port(root, { keepIn: parent });
    await p.keep!.keep('pic.png');
    expect(runFolders()).toHaveLength(1);
    await p.closeKept();
    expect(runFolders()).toEqual([]);
    expect(readFileSync(join(root, 'pic.png'))).toEqual(Buffer.from(PNG));
  });

  it('has no folder without keepIn', () => {
    expect(port(root).keep).toBeNull();
  });

  it('at the start removes the folders of this machine and namespace whose process is gone, and no other', async () => {
    const gone = spawnSync(process.execPath, ['-e', '0']).pid!;
    const running = process.ppid;
    const here = runTag();
    // Another process namespace or machine: its process ids are not this one's.
    const elsewhere = here === '00000000' ? '11111111' : '00000000';
    mkdirSync(join(parent, `journal-${here}-${gone}-abc123`, ''), { recursive: true });
    writeFiles(join(parent, `journal-${here}-${gone}-abc123`), { 'x-pic.png': PNG });
    writeFiles(join(parent, `journal-${here}-${running}-def456`), { 'y-pic.png': PNG });
    writeFiles(join(parent, `journal-${here}-${process.pid}-0a0b0c`), { 'z-pic.png': PNG });
    writeFiles(join(parent, `journal-${elsewhere}-${gone}-0d0e0f`), { 'w-pic.png': PNG });
    // A folder of the shape before the tag cannot be placed, and is left.
    writeFiles(join(parent, `journal-${gone}-abc123`), { 'v-pic.png': PNG });
    writeFiles(parent, { 'not-a-run/file': 'kept' });
    await sweepKept(parent);
    expect(runFolders().sort()).toEqual(
      [
        `journal-${here}-${process.pid}-0a0b0c`,
        `journal-${here}-${running}-def456`,
        `journal-${elsewhere}-${gone}-0d0e0f`,
        `journal-${gone}-abc123`,
        'not-a-run',
      ].sort()
    );
    // No parent yet: nothing to do.
    await sweepKept(join(folder.path, 'none'));
  });

  it('makes the run’s folder again when it was removed under the host (review M5)', async () => {
    const p = port(root, { keepIn: parent });
    const first = (await p.keep!.keep('pic.png'))!;
    expect(await p.keep!.has(first)).toBe(true);
    rmSync(parent, { recursive: true, force: true });
    expect(await p.keep!.has(first)).toBe(false);
    const kept = await p.keep!.keep('pic.png');
    if (kept === null) throw new Error('not kept');
    expect(await p.keep!.has(kept)).toBe(true);
    const [run] = runFolders();
    expect(run).toMatch(new RegExp(`^journal-${runTag()}-${process.pid}-[0-9a-f]+$`));
    expect(statSync(join(parent, run)).mode & 0o777).toBe(0o700);
    await p.closeKept();
    expect(runFolders()).toEqual([]);
  });

  it.runIf(otherDevice())('keeps nothing across file systems', async () => {
    const elsewhere = mkdtempSync('/dev/shm/surfaces-journal-');
    try {
      const p = port(root, { keepIn: elsewhere });
      expect(await p.keep!.keep('pic.png')).toBeNull();
      expect(statSync(join(root, 'pic.png')).nlink).toBe(1);
    } finally {
      rmSync(elsewhere, { recursive: true, force: true });
    }
  });
});

/** Whether `/dev/shm` is there to write and on another file system than the temporary folder. */
function otherDevice(): boolean {
  try {
    return statSync('/dev/shm').dev !== statSync(tmpdir()).dev && existsSync('/dev/shm');
  } catch {
    return false;
  }
}
