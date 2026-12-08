// Undo and redo through the host's routes, over temporary folders and
// repositories: what `PUT /api/files` journals and what it does not, an image's
// delete and rename, a file changed since a step, the event, git's index put
// back as it was, and an app's op and create as one step each.

import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { validatorOf } from '../conditional';
import { createHost } from '../host';
import { eventReader, git, gitEnv, makeRepository, tempFolder, writeFiles } from '../test-support';

import type { LocalHost } from '../host';

const origin = 'http://127.0.0.1:5199';
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 7, 0, 1]);

let folder: ReturnType<typeof tempFolder>;
let root: string;
let env: NodeJS.ProcessEnv;
let host: LocalHost;

beforeEach(() => {
  folder = tempFolder();
  root = join(folder.path, 'served');
  env = gitEnv(folder.path);
});
afterEach(async () => {
  await host?.close();
  folder.cleanup();
});

async function start(
  files: Record<string, string | Uint8Array>,
  repository = false,
  journalFolder?: string
): Promise<LocalHost> {
  if (repository) makeRepository(root, env, files as Record<string, string>);
  else writeFiles(root, files);
  host = createHost({ root, origin, token: null, env, warn: () => undefined, journalFolder });
  await host.ready();
  return host;
}

function request(path: string, init: RequestInit = {}): Promise<Response> {
  return host.fetch(new Request(`${origin}${path}`, init));
}

async function send(
  path: string,
  method: string,
  body?: unknown
): Promise<{ status: number } & Record<string, unknown>> {
  const response = await request(path, {
    method,
    headers: { 'content-type': 'application/json', origin },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, ...((await response.json()) as Record<string, unknown>) };
}

const put = (changes: unknown[], unjournaled?: true) =>
  send('/api/files', 'PUT', unjournaled ? { changes, unjournaled } : { changes });
const undo = () => send('/api/undo', 'POST');
const redo = () => send('/api/redo', 'POST');
const labels = () => send('/api/journal', 'GET');
const read = (path: string) => readFileSync(join(root, path), 'utf8');
const there = (path: string) => existsSync(join(root, path));

describe('the routes', () => {
  it('journals the explorer’s writes, labelled, and answers what undo and redo did', async () => {
    await start({ 'docs/a.md': 'a', 'docs/b.md': 'b', 'notes.md': 'n' });
    expect(await labels()).toEqual({ status: 200, ok: true, undo: null, redo: null });
    expect(await undo()).toMatchObject({ status: 409, ok: false, code: 'HOST_NOTHING_TO_UNDO' });
    expect(await redo()).toMatchObject({ status: 409, ok: false, code: 'HOST_NOTHING_TO_REDO' });

    expect(
      await put([
        { kind: 'move', from: 'docs/a.md', path: 'notes/a.md' },
        { kind: 'move', from: 'docs/b.md', path: 'notes/b.md' },
      ])
    ).toMatchObject({ status: 200, ok: true });
    expect(await labels()).toMatchObject({ undo: 'Rename docs to notes', redo: null });
    expect(await undo()).toEqual({
      status: 200,
      ok: true,
      label: 'Rename docs to notes',
      moved: [
        { from: 'notes/b.md', path: 'docs/b.md' },
        { from: 'notes/a.md', path: 'docs/a.md' },
      ],
      deleted: [],
    });
    expect(read('docs/a.md')).toBe('a');
    expect(there('notes')).toBe(false);
    expect(await labels()).toMatchObject({ undo: null, redo: 'Rename docs to notes' });
    expect(await redo()).toMatchObject({ status: 200, label: 'Rename docs to notes' });
    expect(read('notes/b.md')).toBe('b');
  });

  it('does not journal an editor’s save, and the save leaves the steps alone', async () => {
    await start({ 'a.md': 'a', 'b.md': 'b' });
    await put([{ kind: 'create', path: 'c.md', content: '' }]);
    expect((await put([{ kind: 'write', path: 'a.md', content: 'A' }])).status).toBe(200);
    expect(await labels()).toMatchObject({ undo: 'Create c.md' });
    expect((await undo()).status).toBe(200);
    expect(read('a.md')).toBe('A');
    expect(there('c.md')).toBe(false);
  });

  it('sends the journal event when the steps change', async () => {
    await start({ 'a.md': 'a' });
    const stream = eventReader(await request('/api/events'));
    await stream.opened;
    await put([{ kind: 'delete', path: 'a.md' }]);
    await stream.next((event) => (event as { type: string }).type === 'journal');
    await undo();
    await stream.next((event) => (event as { type: string }).type === 'journal');
    await stream.close();
  });

  it('refuses a body whose unjournaled is not true', async () => {
    await start({ 'a.md': 'a' });
    expect(await send('/api/files', 'PUT', { changes: [], unjournaled: 'yes' })).toMatchObject({
      status: 400,
      code: 'HOST_BAD_REQUEST',
    });
  });
});

describe('a change the label cannot read', () => {
  it.each([
    ['a delete with no path', { kind: 'delete' }],
    ['a move with no source', { kind: 'move', path: 'a/b.md' }],
    ['a create whose path is not text', { kind: 'create', path: 5, content: '' }],
    ['a move whose source is not text', { kind: 'move', from: 5, path: 'b.md' }],
  ])('%s is the port’s to refuse: 400, and no step', async (_what, change) => {
    await start({ 'a.md': 'a' });
    expect(await put([change])).toMatchObject({ status: 400, code: 'HOST_BAD_REQUEST' });
    expect(await labels()).toMatchObject({ undo: null, redo: null });
  });
});

describe('a file the server cannot read', () => {
  // Root reads any file, so there is nothing to refuse.
  it.skipIf(process.getuid?.() === 0)(
    'its delete is refused with HOST_CANNOT_UNDO, and written when asked again',
    async () => {
      await start({ 'locked.txt': 'secret', 'a.md': 'a' });
      chmodSync(join(root, 'locked.txt'), 0o000);
      const changes = [{ kind: 'delete', path: 'locked.txt' }];
      expect(await put(changes)).toMatchObject({
        status: 409,
        code: 'HOST_CANNOT_UNDO',
        reason: 'not-text',
      });
      expect(there('locked.txt')).toBe(true);
      expect(await put(changes, true)).toMatchObject({ status: 200, ok: true });
      expect(there('locked.txt')).toBe(false);
    }
  );
});

describe('a file that is not text', () => {
  it('a delete of an image is refused with HOST_CANNOT_UNDO, and written when asked again', async () => {
    await start({ 'pics/dot.png': PNG, 'pics/a.md': 'a', 'b.md': 'b' });
    await put([{ kind: 'create', path: 'c.md', content: 'c' }]);
    const changes = [
      { kind: 'delete', path: 'pics/dot.png' },
      { kind: 'delete', path: 'pics/a.md' },
    ];
    expect(await put(changes)).toMatchObject({
      status: 409,
      ok: false,
      code: 'HOST_CANNOT_UNDO',
      reason: 'not-text',
    });
    expect(there('pics/dot.png')).toBe(true);
    expect(there('pics/a.md')).toBe(true);
    expect(await labels()).toMatchObject({ undo: 'Create c.md' });

    expect(await put(changes, true)).toMatchObject({ status: 200, ok: true });
    expect(there('pics')).toBe(false);
    // Written with no step, and the older step goes with it.
    expect(await labels()).toMatchObject({ undo: null, redo: null });
  });

  it('a rename of an image is undone and redone, its bytes as they were', async () => {
    await start({ 'pics/dot.png': PNG });
    expect(await put([{ kind: 'move', from: 'pics/dot.png', path: 'dot.png' }])).toMatchObject({
      status: 200,
    });
    expect(await undo()).toMatchObject({
      status: 200,
      moved: [{ from: 'dot.png', path: 'pics/dot.png' }],
    });
    expect(new Uint8Array(readFileSync(join(root, 'pics/dot.png')))).toEqual(PNG);
    expect(there('dot.png')).toBe(false);
    expect((await redo()).status).toBe(200);
    expect(new Uint8Array(readFileSync(join(root, 'dot.png')))).toEqual(PNG);
  });
});

describe('a file that is not text, kept by link', () => {
  const parent = () => join(folder.path, 'cache');
  const bytes = (path: string) => new Uint8Array(readFileSync(join(root, path)));

  it('a delete of an image is a step, with no question: undo brings the same bytes, and git sees no change', async () => {
    await start({ 'pics/dot.png': PNG as never, 'a.md': 'a\n' }, true, parent());
    expect(git(root, env, 'status', '--porcelain')).toBe('');
    expect(await put([{ kind: 'delete', path: 'pics/dot.png' }])).toMatchObject({
      status: 200,
      ok: true,
    });
    expect(there('pics')).toBe(false);
    expect(await labels()).toMatchObject({ undo: 'Delete dot.png' });
    expect(await undo()).toMatchObject({ status: 200, label: 'Delete dot.png' });
    expect(bytes('pics/dot.png')).toEqual(PNG);
    expect(git(root, env, 'status', '--porcelain')).toBe('');
    expect(await redo()).toMatchObject({ status: 200, deleted: ['pics/dot.png'] });
    expect(there('pics/dot.png')).toBe(false);
    expect(git(root, env, 'status', '--porcelain')).toBe('D  pics/dot.png\n');
    expect((await undo()).status).toBe(200);
    expect(bytes('pics/dot.png')).toEqual(PNG);
    expect(git(root, env, 'status', '--porcelain')).toBe('');
  });

  it('undo of an image’s delete brings back the same file, its bits and its inode', async () => {
    await start({ 'pics/dot.png': PNG, 'a.md': 'a\n' }, false, parent());
    chmodSync(join(root, 'pics/dot.png'), 0o640);
    const { ino } = statSync(join(root, 'pics/dot.png'));
    expect((await put([{ kind: 'delete', path: 'pics/dot.png' }])).status).toBe(200);
    expect((await undo()).status).toBe(200);
    expect(statSync(join(root, 'pics/dot.png')).mode & 0o7777).toBe(0o640);
    expect(statSync(join(root, 'pics/dot.png')).ino).toBe(ino);
    expect(bytes('pics/dot.png')).toEqual(PNG);
  });

  it('a folder with a picture and a note is one step, and undo brings both back', async () => {
    await start({ 'docs/dot.png': PNG, 'docs/note.md': '# Note\n', 'b.md': 'b' }, false, parent());
    expect(
      await put([
        { kind: 'delete', path: 'docs/dot.png' },
        { kind: 'delete', path: 'docs/note.md' },
      ])
    ).toMatchObject({ status: 200 });
    expect(there('docs')).toBe(false);
    expect((await undo()).status).toBe(200);
    expect(bytes('docs/dot.png')).toEqual(PNG);
    expect(read('docs/note.md')).toBe('# Note\n');
  });

  it('a rename and a delete at the validator the page holds: kept, and refused when it is stale', async () => {
    await start({ 'pics/dot.png': PNG }, false, parent());
    const validator = () => validatorOf(statSync(join(root, 'pics/dot.png'), { bigint: true }));
    const held = validator();
    const stale = `"${PNG.length.toString(16)}-0"`;
    expect(
      await put([{ kind: 'move', from: 'pics/dot.png', path: 'dot.png', base: stale }])
    ).toMatchObject({ status: 409, code: 'HOST_FILE_CHANGED' });
    expect(
      await put([{ kind: 'move', from: 'pics/dot.png', path: 'pics/moved.png', base: held }])
    ).toMatchObject({ status: 200 });
    // A rename keeps the file's time, so the validator the page holds is still the file's.
    expect(validatorOf(statSync(join(root, 'pics/moved.png'), { bigint: true }))).toBe(held);
    expect(await put([{ kind: 'delete', path: 'pics/moved.png', base: stale }])).toMatchObject({
      status: 409,
      code: 'HOST_FILE_CHANGED',
    });
    expect(bytes('pics/moved.png')).toEqual(PNG);
    expect(await put([{ kind: 'delete', path: 'pics/moved.png', base: held }])).toMatchObject({
      status: 200,
    });
    expect(await labels()).toMatchObject({ undo: 'Delete moved.png' });
    expect((await undo()).status).toBe(200);
    expect(bytes('pics/moved.png')).toEqual(PNG);
  });

  it('the run’s folder is gone when the host stops', async () => {
    await start({ 'dot.png': PNG }, false, parent());
    await put([{ kind: 'delete', path: 'dot.png' }]);
    expect(readdirSync(parent())).toHaveLength(1);
    await host.close();
    expect(readdirSync(parent())).toEqual([]);
  });

  it('a second host started beside a running one leaves the first’s kept files', async () => {
    await start({ 'dot.png': PNG }, false, parent());
    const first = host;
    await put([{ kind: 'delete', path: 'dot.png' }]);
    const [run] = readdirSync(parent());
    const kept = readdirSync(join(parent(), run));
    mkdirSync(join(folder.path, 'other'));
    const second = createHost({
      root: join(folder.path, 'other'),
      origin,
      token: null,
      warn: () => undefined,
      journalFolder: parent(),
    });
    try {
      await second.ready();
      expect(readdirSync(join(parent(), run))).toEqual(kept);
      host = first;
      expect((await undo()).status).toBe(200);
      expect(bytes('dot.png')).toEqual(PNG);
    } finally {
      await second.close();
    }
  });
});

describe('kept files removed under a running host (review M5)', () => {
  const parent = () => join(folder.path, 'cache');
  const bytes = (path: string) => new Uint8Array(readFileSync(join(root, path)));

  it('an undo that needs one drops its step and says so, the older steps stay, and the next keep makes the folder again', async () => {
    await start({ 'dot.png': PNG, 'next.png': PNG, 'a.md': 'a\n' }, true, parent());
    expect((await put([{ kind: 'create', path: 'older.md', content: 'x\n' }])).status).toBe(200);
    expect((await put([{ kind: 'delete', path: 'dot.png' }])).status).toBe(200);
    // A cache cleaner empties the cache folder.
    rmSync(parent(), { recursive: true, force: true });
    expect(await undo()).toEqual({
      status: 409,
      ok: false,
      code: 'HOST_UNDO_CONFLICT',
      message:
        '"Delete dot.png" cannot be undone: the file kept for it is gone from the journal\'s folder, so the step was dropped. Nothing was written.',
    });
    expect(there('dot.png')).toBe(false);
    expect(await labels()).toMatchObject({ undo: 'Create older.md', redo: null });
    expect(await undo()).toMatchObject({ status: 200, label: 'Create older.md' });
    expect(there('older.md')).toBe(false);
    // The next picture's delete is kept again, in a folder made again.
    expect(await put([{ kind: 'delete', path: 'next.png' }])).toMatchObject({ status: 200 });
    expect(readdirSync(parent())).toHaveLength(1);
    expect(await undo()).toMatchObject({ status: 200, label: 'Delete next.png' });
    expect(bytes('next.png')).toEqual(PNG);
  });
});

describe('a file’s mode, and a link', () => {
  const mode = (path: string) => statSync(join(root, path)).mode & 0o777;

  it('an undone delete brings an executable back executable, and git sees no change', async () => {
    await start({ 'scripts/run.sh': '#!/bin/sh\necho hi\n', 'a.md': 'a\n' }, true);
    chmodSync(join(root, 'scripts/run.sh'), 0o755);
    git(root, env, 'commit', '-qam', 'executable');
    expect(git(root, env, 'status', '--porcelain')).toBe('');

    expect((await put([{ kind: 'delete', path: 'scripts/run.sh' }])).status).toBe(200);
    expect(there('scripts/run.sh')).toBe(false);
    expect(await undo()).toMatchObject({ status: 200, label: 'Delete run.sh' });
    expect(mode('scripts/run.sh')).toBe(0o755);
    expect(git(root, env, 'status', '--porcelain')).toBe('');

    // And after a redo and a second undo.
    expect((await redo()).status).toBe(200);
    expect((await undo()).status).toBe(200);
    expect(mode('scripts/run.sh')).toBe(0o755);
    expect(git(root, env, 'status', '--porcelain')).toBe('');
  });

  it('keeps the mode outside a repository too', async () => {
    await start({ 'run.sh': '#!/bin/sh\n', 'quiet.txt': 'q' });
    chmodSync(join(root, 'run.sh'), 0o750);
    chmodSync(join(root, 'quiet.txt'), 0o600);
    await put([
      { kind: 'delete', path: 'run.sh' },
      { kind: 'delete', path: 'quiet.txt' },
    ]);
    expect((await undo()).status).toBe(200);
    expect(mode('run.sh')).toBe(0o750);
    expect(mode('quiet.txt')).toBe(0o600);
  });

  it('a link’s delete is refused with HOST_CANNOT_UNDO, and removes the link alone when asked again', async () => {
    await start({ 'notes/beta.md': 'beta\n', 'a.md': 'a\n' }, true);
    symlinkSync('../notes/beta.md', join(root, 'scripts-link.md'));
    symlinkSync('notes/beta.md', join(root, 'link.md'));
    git(root, env, 'add', '-A');
    git(root, env, 'commit', '-qm', 'links');
    await put([{ kind: 'create', path: 'c.md', content: 'c' }]);

    const changes = [{ kind: 'delete', path: 'link.md' }];
    const refused = await put(changes);
    expect(refused).toMatchObject({ status: 409, code: 'HOST_CANNOT_UNDO', reason: 'link' });
    expect(lstatSync(join(root, 'link.md')).isSymbolicLink()).toBe(true);
    expect(await labels()).toMatchObject({ undo: 'Create c.md' });

    expect(await put(changes, true)).toMatchObject({ status: 200, ok: true });
    expect(existsSync(join(root, 'link.md'))).toBe(false);
    expect(read('notes/beta.md')).toBe('beta\n');
    // Written with no step: nothing left that would bring back a copy.
    expect(await labels()).toMatchObject({ undo: null, redo: null });
  });

  it('a link among a folder’s files makes the whole delete ask', async () => {
    await start({ 'docs/a.md': 'a', 'docs/b.md': 'b', 'target.md': 't' });
    symlinkSync('../target.md', join(root, 'docs/link.md'));
    const changes = ['docs/a.md', 'docs/b.md', 'docs/link.md'].map((path) => ({
      kind: 'delete',
      path,
    }));
    expect(await put(changes)).toMatchObject({ status: 409, reason: 'link' });
    expect(there('docs/a.md')).toBe(true);
    expect(await put(changes, true)).toMatchObject({ status: 200 });
    expect(there('docs')).toBe(false);
    expect(there('target.md')).toBe(true);
  });

  it('a renamed link is still a link after the rename and its undo', async () => {
    await start({ 'target.md': 't' });
    symlinkSync('target.md', join(root, 'link.md'));
    expect((await put([{ kind: 'move', from: 'link.md', path: 'other.md' }])).status).toBe(200);
    expect(lstatSync(join(root, 'other.md')).isSymbolicLink()).toBe(true);
    expect((await undo()).status).toBe(200);
    expect(lstatSync(join(root, 'link.md')).isSymbolicLink()).toBe(true);
  });
});

describe('a file changed since the step', () => {
  it('refuses the undo with the file named, keeps the step, and writes nothing', async () => {
    await start({ 'a.md': 'a', 'b.md': 'b' });
    await put([
      { kind: 'move', from: 'a.md', path: 'moved/a.md' },
      { kind: 'delete', path: 'b.md' },
    ]);
    writeFileSync(join(root, 'moved/a.md'), 'edited in a terminal');
    const answer = await undo();
    expect(answer).toMatchObject({
      status: 409,
      ok: false,
      code: 'HOST_UNDO_CONFLICT',
      path: 'moved/a.md',
    });
    expect(answer.message).toContain('moved/a.md');
    expect(there('a.md')).toBe(false);
    expect(there('b.md')).toBe(false);
    expect(read('moved/a.md')).toBe('edited in a terminal');
    expect(await labels()).toMatchObject({ undo: 'Change 2 files' });
  });

  it('refuses the undo of a delete when the path holds a file again', async () => {
    await start({ 'a.md': 'a' });
    await put([{ kind: 'delete', path: 'a.md' }]);
    writeFileSync(join(root, 'a.md'), 'new');
    expect(await undo()).toMatchObject({ status: 409, code: 'HOST_UNDO_CONFLICT', path: 'a.md' });
    expect(read('a.md')).toBe('new');
  });
});

describe('git’s index', () => {
  const status = () => git(root, env, 'status', '--porcelain');

  it('comes back as it was: a moved file with an unstaged edit, deletes of a staged edit and a staged new file', async () => {
    await start(
      { 'moved.md': 'moved\n'.repeat(20), 'staged.md': 'staged\n', 'other.md': 'o\n' },
      true
    );
    // The person's own work, before the host touches anything.
    writeFileSync(join(root, 'moved.md'), `${'moved\n'.repeat(20)}an unstaged edit\n`);
    writeFileSync(join(root, 'staged.md'), 'staged\nand a staged edit\n');
    writeFileSync(join(root, 'new.md'), 'a staged new file\n');
    git(root, env, 'add', '--', 'staged.md', 'new.md');
    const before = status();
    expect(before).toBe(' M moved.md\nA  new.md\nM  staged.md\n');

    expect((await put([{ kind: 'move', from: 'moved.md', path: 'docs/moved.md' }])).status).toBe(
      200
    );
    expect(
      (
        await put([
          { kind: 'delete', path: 'staged.md' },
          { kind: 'delete', path: 'new.md' },
        ])
      ).status
    ).toBe(200);
    expect(status()).not.toBe(before);

    expect((await undo()).status).toBe(200);
    expect((await undo()).status).toBe(200);
    expect(status()).toBe(before);

    // And again after a redo of both, and their undo.
    expect((await redo()).status).toBe(200);
    expect((await redo()).status).toBe(200);
    expect((await undo()).status).toBe(200);
    expect((await undo()).status).toBe(200);
    expect(status()).toBe(before);
  });

  it('a commit between a step and its undo: the undo makes a new change', async () => {
    await start({ 'a.md': 'a\n' }, true);
    await put([{ kind: 'delete', path: 'a.md' }]);
    git(root, env, 'commit', '-q', '-m', 'delete a');
    expect(status()).toBe('');
    expect((await undo()).status).toBe(200);
    expect(read('a.md')).toBe('a\n');
    // The entry the step kept is the committed file's: a new file, staged.
    expect(status()).toBe('A  a.md\n');
  });
});

describe('an app', () => {
  const MANIFEST = 'docs/tasks/tasks.yaml';
  const PHASE1 = 'docs/tasks/stage1/phase1';
  const PHASE2 = 'docs/tasks/stage1/phase2';
  const CARD = `${PHASE1}/specs/login.md`;
  const TASKS = [
    'version: 1',
    'columns:',
    '  - id: todo',
    '    label: Todo',
    '  - id: done',
    '    label: Done',
    'kinds:',
    '  - id: spec',
    'current:',
    '  stage: 1',
    '  phase: 1',
    '',
  ].join('\n');
  const FILES = {
    [MANIFEST]: TASKS,
    [CARD]: '---\ncolumn: todo\ntitle: Login\n---\n\n# Login\n',
    [`${PHASE2}/specs/.gitkeep`]: '',
  };
  const op = (body: object) => send('/api/apps/op', 'POST', { manifestPath: MANIFEST, ...body });

  it('an op with several changes is one step, undone and redone whole', async () => {
    await start(FILES, true);
    const closed = await op({ op: { type: 'close', kind: 'phase', paths: [CARD] } });
    expect(closed).toMatchObject({ status: 200, ok: true });
    expect(closed).not.toHaveProperty('notice');
    const moved = `${PHASE2}/specs/login.md`;
    expect(there(moved)).toBe(true);
    const after = read(MANIFEST);
    expect(after).not.toBe(TASKS);
    const [step] = host.journal.steps().undo;
    expect(step.label).toBe('Tasks: close');
    expect(step.forward.map((change) => change.kind).sort()).toEqual(['move', 'write']);

    expect(await undo()).toMatchObject({
      status: 200,
      label: 'Tasks: close',
      moved: [{ from: moved, path: CARD }],
    });
    expect(read(MANIFEST)).toBe(TASKS);
    expect(there(CARD)).toBe(true);
    expect(there(moved)).toBe(false);
    expect(git(root, env, 'status', '--porcelain')).toBe('');

    expect((await redo()).status).toBe(200);
    expect(read(MANIFEST)).toBe(after);
    expect(there(moved)).toBe(true);
  });

  it('an undo is not refused by the lock: it is the server’s own write', async () => {
    await start(FILES, true);
    await op({ op: { type: 'move', path: CARD, column: 'done' } });
    // The instance's files are locked: the explorer could not write this one.
    expect(await put([{ kind: 'delete', path: CARD }])).toMatchObject({
      code: 'HOST_SCOPE_LOCKED',
    });
    expect(await undo()).toMatchObject({ status: 200, label: 'Tasks: move' });
    expect(read(CARD)).toContain('column: todo');
  });

  it('a create is one step, and its undo deletes what it made', async () => {
    await start({ 'README.md': 'r\n' });
    const made = await send('/api/apps/create', 'POST', {
      app: 'tasks',
      folder: 'plans',
      input: { columns: [{ id: 'todo', label: 'Todo' }], kinds: [{ id: 'spec' }] },
    });
    expect(made).toMatchObject({ status: 200, ok: true, manifestPath: 'plans/tasks.yaml' });
    expect(await labels()).toMatchObject({ undo: 'Tasks: create' });
    expect((await undo()).status).toBe(200);
    expect(there('plans')).toBe(false);
    expect((await send('/api/apps', 'GET')).apps).toEqual([]);
  });
});
