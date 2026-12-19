// The journal over the memory port: each inverse, undo and redo, the limits, a
// step that cannot be kept, and a file that moved on, all without a folder.

import { createMemoryPort } from '@stillpointlab/common-format/host';
import { describe, expect, it } from 'vitest';

import { createJournal } from './journal';
import { labelFor } from './labels';

import type { IndexEntry, JournalFiles, JournalIndex } from './journal';
import type { MemoryPort } from '@stillpointlab/common-format/host';

function setUp(
  files: Record<string, string>,
  options: {
    maxSteps?: number;
    maxBytes?: number;
    index?: JournalIndex;
    files?: JournalFiles;
  } = {}
) {
  const port = createMemoryPort(files);
  let changes = 0;
  const journal = createJournal({ port, ...options, onChange: () => (changes += 1) });
  return { port, journal, changes: () => changes };
}

async function version(port: MemoryPort, path: string): Promise<string> {
  const read = await port.get(path);
  if (!read.ok) throw new Error(read.message);
  return read.version;
}

describe('the journal', () => {
  it.each([
    ['a write', { 'a.md': 'a' }, [{ kind: 'write', path: 'a.md', content: 'A' }], { 'a.md': 'A' }],
    [
      'a create',
      { 'a.md': 'a' },
      [{ kind: 'create', path: 'n/new.md', content: 'n' }],
      { 'a.md': 'a', 'n/new.md': 'n' },
    ],
    [
      'a move without content',
      { 'a.md': 'a' },
      [{ kind: 'move', from: 'a.md', path: 'd/b.md' }],
      { 'd/b.md': 'a' },
    ],
    [
      'a move with content',
      { 'a.md': 'a' },
      [{ kind: 'move', from: 'a.md', path: 'b.md', content: 'B' }],
      { 'b.md': 'B' },
    ],
    [
      'a delete',
      { 'a.md': 'a', 'd/c.md': 'c' },
      [{ kind: 'delete', path: 'd/c.md' }],
      { 'a.md': 'a' },
    ],
  ] as const)('undoes and redoes %s', async (_what, files, changes, after) => {
    const { port, journal } = setUp(files);
    const answer = await journal.port('Step').put(changes);
    expect(answer.ok).toBe(true);
    expect(port.files()).toEqual(after);
    expect(journal.labels()).toEqual({ undo: 'Step', redo: null });

    expect(await journal.undo()).toMatchObject({ ok: true, label: 'Step' });
    expect(port.files()).toEqual(files);
    expect(journal.labels()).toEqual({ undo: null, redo: 'Step' });

    expect(await journal.redo()).toMatchObject({ ok: true, label: 'Step' });
    expect(port.files()).toEqual(after);
    expect(journal.labels()).toEqual({ undo: 'Step', redo: null });

    // And back again: the versions the redo left are the next undo's bases.
    expect((await journal.undo()).ok).toBe(true);
    expect(port.files()).toEqual(files);
  });

  it('keeps what the step needs: its inverse, its forward, the versions after, its size', async () => {
    const { port, journal } = setUp({ 'a.md': 'old', 'gone.md': 'gone' });
    const answer = await journal.port('Many').put([
      { kind: 'write', path: 'a.md', content: 'new' },
      { kind: 'delete', path: 'gone.md' },
      { kind: 'create', path: 'é.md', content: 'é' },
    ]);
    if (!answer.ok) throw new Error(answer.message);
    const [step] = journal.steps().undo;
    expect(step).toEqual({
      label: 'Many',
      inverse: [
        { kind: 'delete', path: 'é.md' },
        { kind: 'create', path: 'gone.md', content: 'gone' },
        { kind: 'write', path: 'a.md', content: 'old' },
      ],
      forward: [
        { kind: 'write', path: 'a.md', content: 'new' },
        { kind: 'delete', path: 'gone.md' },
        { kind: 'create', path: 'é.md', content: 'é' },
      ],
      after: {
        'a.md': await version(port, 'a.md'),
        'gone.md': null,
        'é.md': answer.versions['é.md'],
      },
      bytes: 'gone'.length + 'old'.length + 'new'.length + 2,
    });
  });

  it('answers what the undo moved and deleted, for the page to follow', async () => {
    const { journal } = setUp({ 'a.md': 'a', 'b.md': 'b' });
    await journal.port('Two').put([
      { kind: 'move', from: 'a.md', path: 'x/a.md' },
      { kind: 'create', path: 'n.md', content: '' },
      { kind: 'delete', path: 'b.md' },
    ]);
    expect(await journal.undo()).toEqual({
      ok: true,
      label: 'Two',
      moved: [{ from: 'x/a.md', path: 'a.md' }],
      deleted: ['n.md'],
    });
    expect(await journal.redo()).toEqual({
      ok: true,
      label: 'Two',
      moved: [{ from: 'a.md', path: 'x/a.md' }],
      deleted: ['b.md'],
    });
  });

  it('undoes the newest step first, and a new step clears the redo side', async () => {
    const { port, journal, changes } = setUp({ 'a.md': '0' });
    const write = (label: string, content: string) =>
      journal.port(label).put([{ kind: 'write', path: 'a.md', content }]);
    await write('One', '1');
    await write('Two', '2');
    expect(journal.labels()).toEqual({ undo: 'Two', redo: null });
    await journal.undo();
    expect(port.files()).toEqual({ 'a.md': '1' });
    expect(journal.labels()).toEqual({ undo: 'One', redo: 'Two' });

    const before = changes();
    await write('Three', '3');
    expect(changes()).toBeGreaterThan(before);
    expect(journal.labels()).toEqual({ undo: 'Three', redo: null });
    expect(await journal.redo()).toMatchObject({ ok: false, code: 'HOST_NOTHING_TO_REDO' });
    await journal.undo();
    await journal.undo();
    expect(port.files()).toEqual({ 'a.md': '0' });
    expect(await journal.undo()).toMatchObject({ ok: false, code: 'HOST_NOTHING_TO_UNDO' });
  });

  it('keeps no step for a refused write, nor for an empty one', async () => {
    const { journal } = setUp({ 'a.md': 'a' });
    const writes = journal.port('No');
    expect(await writes.put([{ kind: 'create', path: 'a.md', content: '' }])).toMatchObject({
      ok: false,
      code: 'HOST_PATH_EXISTS',
    });
    expect(await writes.put([{ kind: 'delete', path: 'none.md' }])).toMatchObject({
      ok: false,
      code: 'HOST_FILE_NOT_FOUND',
    });
    expect(await writes.put([])).toEqual({ ok: true, versions: {} });
    expect(journal.labels()).toEqual({ undo: null, redo: null });
  });

  it('drops the oldest steps past the limit on steps', async () => {
    const { port, journal } = setUp({ 'a.md': '0' }, { maxSteps: 2 });
    for (const n of ['1', '2', '3']) {
      await journal.port(`Write ${n}`).put([{ kind: 'write', path: 'a.md', content: n }]);
    }
    expect(journal.steps().undo.map((step) => step.label)).toEqual(['Write 2', 'Write 3']);
    await journal.undo();
    await journal.undo();
    expect(port.files()).toEqual({ 'a.md': '1' });
    expect(await journal.undo()).toMatchObject({ code: 'HOST_NOTHING_TO_UNDO' });
  });

  it('drops the oldest steps past the limit on size', async () => {
    // Each write keeps 4 bytes: 2 of the old text and 2 of the new.
    const { journal } = setUp({ 'a.md': '00' }, { maxBytes: 10 });
    for (const n of ['11', '22', '33']) {
      await journal.port(`Write ${n}`).put([{ kind: 'write', path: 'a.md', content: n }]);
    }
    expect(journal.steps().undo.map((step) => [step.label, step.bytes])).toEqual([
      ['Write 22', 4],
      ['Write 33', 4],
    ]);
  });

  it('a step over the size limit: refused to the explorer, written with no step for an op', async () => {
    const { port, journal } = setUp({ 'a.md': 'a', 'big.md': 'x'.repeat(20) }, { maxBytes: 10 });
    await journal.port('Small').put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    expect(journal.labels().undo).toBe('Small');

    const refusing = journal.port('Delete big.md', { unkept: 'refuse' });
    expect(await refusing.put([{ kind: 'delete', path: 'big.md' }])).toMatchObject({
      ok: false,
      code: 'HOST_CANNOT_UNDO',
      reason: 'too-large',
    });
    expect(port.files()).toHaveProperty('big.md');
    expect(journal.labels().undo).toBe('Small');

    const writing = journal.port('App: op');
    expect((await writing.put([{ kind: 'delete', path: 'big.md' }])).ok).toBe(true);
    expect(writing.unkept).toBe('too-large');
    expect(port.files()).not.toHaveProperty('big.md');
    // The older step could no longer be undone in order: the journal is empty.
    expect(journal.labels()).toEqual({ undo: null, redo: null });

    // The next kept step says it was kept.
    await writing.put([{ kind: 'write', path: 'a.md', content: 'B' }]);
    expect(writing.unkept).toBeNull();
  });

  it('a delete of a file the port cannot read as text cannot be kept; its rename can', async () => {
    const { port, journal } = setUp({ 'pic.png': 'PNG\0', 'a.md': 'a' });
    await journal.port('Small').put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    const refusing = journal.port('Delete pic.png', { unkept: 'refuse' });
    expect(await refusing.put([{ kind: 'delete', path: 'pic.png' }])).toMatchObject({
      ok: false,
      code: 'HOST_CANNOT_UNDO',
      reason: 'not-text',
    });
    expect(port.files()).toHaveProperty('pic.png');

    expect(
      (await journal.port('Rename').put([{ kind: 'move', from: 'pic.png', path: 'p.png' }])).ok
    ).toBe(true);
    await journal.undo();
    expect(port.files()).toEqual({ 'pic.png': 'PNG\0', 'a.md': 'A' });

    // Asked again and agreed: written with no step, and the journal empties.
    expect((await journal.write([{ kind: 'delete', path: 'pic.png' }])).ok).toBe(true);
    expect(port.files()).toEqual({ 'a.md': 'A' });
    expect(journal.labels()).toEqual({ undo: null, redo: null });
  });

  it('a delete of a file the port cannot open cannot be kept: refused to the explorer, written for an op', async () => {
    const memory = createMemoryPort({ 'locked.txt': 'secret', 'a.md': 'a' });
    // A file with no permission to read it: the port's read throws, its delete works.
    const port = {
      ...memory,
      get: async (path: string) => {
        if (path === 'locked.txt') throw new Error('EACCES: permission denied');
        return memory.get(path);
      },
    };
    const journal = createJournal({ port });
    const refusing = journal.port('Delete locked.txt', { unkept: 'refuse' });
    expect(await refusing.put([{ kind: 'delete', path: 'locked.txt' }])).toMatchObject({
      ok: false,
      code: 'HOST_CANNOT_UNDO',
      reason: 'not-text',
    });
    expect(memory.files()).toHaveProperty('locked.txt');

    const writing = journal.port('Op');
    expect((await writing.put([{ kind: 'delete', path: 'locked.txt' }])).ok).toBe(true);
    expect(writing.unkept).toBe('not-text');
    expect(memory.files()).toEqual({ 'a.md': 'a' });
    expect(journal.labels()).toEqual({ undo: null, redo: null });
  });

  it('a file the read finds gone: refused to the explorer with nothing written, sent on for an op (review L6)', async () => {
    const { port, journal } = setUp({ 'a.md': 'a', 'b.md': 'b' });
    expect(
      (await journal.port('Write a.md').put([{ kind: 'write', path: 'a.md', content: 'A' }])).ok
    ).toBe(true);
    // A `git checkout` under way: the read finds b.md gone, and it is back by the write.
    const get = port.get.bind(port);
    port.get = async (path) =>
      path === 'b.md'
        ? { ok: false, code: 'HOST_FILE_NOT_FOUND', message: 'There is no file at "b.md".' }
        : get(path);
    const asking = journal.port('Delete b.md', { unkept: 'refuse' });
    expect(await asking.put([{ kind: 'delete', path: 'b.md' }])).toEqual({
      ok: false,
      code: 'HOST_FILE_NOT_FOUND',
      message: 'There is no file at "b.md".',
    });
    expect(asking.unkept).toBeNull();
    expect(port.files()).toEqual({ 'a.md': 'A', 'b.md': 'b' });
    expect(journal.labels()).toEqual({ undo: 'Write a.md', redo: null });
    // An op's port sends the call on as before: written with no step.
    const writing = journal.port('Op');
    expect((await writing.put([{ kind: 'delete', path: 'b.md' }])).ok).toBe(true);
    expect(writing.unkept).toBe('not-text');
    expect(port.files()).toEqual({ 'a.md': 'A' });
    expect(journal.labels()).toEqual({ undo: null, redo: null });
  });

  it('a file changed between the read and the write refuses the step', async () => {
    const port = createMemoryPort({ 'a.md': 'a' });
    // A port whose first read lets another writer in before the step's write.
    const racing = {
      ...port,
      async get(path: string) {
        const read = await port.get(path);
        await port.put([{ kind: 'write', path: 'a.md', content: 'someone else' }]);
        return read;
      },
    };
    const journal = createJournal({ port: racing });
    expect(await journal.port('Delete a.md').put([{ kind: 'delete', path: 'a.md' }])).toMatchObject(
      { ok: false, code: 'HOST_FILE_CHANGED' }
    );
    expect(port.files()).toEqual({ 'a.md': 'someone else' });
    expect(journal.labels().undo).toBeNull();
  });

  it("keeps the writer's own base", async () => {
    const { port, journal } = setUp({ 'a.md': 'a' });
    expect(
      await journal.port('W').put([{ kind: 'write', path: 'a.md', content: 'A', base: 'stale' }])
    ).toMatchObject({ ok: false, code: 'HOST_FILE_CHANGED' });
    expect(port.files()).toEqual({ 'a.md': 'a' });
  });

  const atBase = [
    ['a write', [{ kind: 'write', path: 'a.md', content: 'A' }]],
    ['a delete', [{ kind: 'delete', path: 'a.md' }]],
    ['a move with content', [{ kind: 'move', from: 'a.md', path: 'b.md', content: 'B' }]],
  ] as const;

  it.each(atBase)(
    'refuses %s whose base is not what it read as a conflict, and sends nothing',
    async (_what, changes) => {
      const memory = createMemoryPort({ 'a.md': 'seen' });
      const seen = await version(memory, 'a.md');
      await memory.put([{ kind: 'write', path: 'a.md', content: 'other' }]);
      let puts = 0;
      const port = {
        ...memory,
        put: (sent: Parameters<MemoryPort['put']>[0]) => {
          puts += 1;
          return memory.put(sent);
        },
      };
      const journal = createJournal({ port });
      const answer = await journal.port('Step').put(changes.map((c) => ({ ...c, base: seen })));
      if (answer.ok) throw new Error('written');
      expect(answer.code).toBe('HOST_FILE_CHANGED');
      // The move's base is its source's: the path named is the one read.
      expect(answer.message).toContain('"a.md"');
      expect(puts).toBe(0);
      expect(memory.files()).toEqual({ 'a.md': 'other' });
      expect(journal.labels()).toEqual({ undo: null, redo: null });
    }
  );

  it.each(atBase)(
    'refuses %s whose file is put back at its base between the read and the write',
    async (_what, changes) => {
      // The writer saw "seen"; the journal reads "other", and then the file is
      // at "seen" again. Sent at the writer's base, the port would take it, and
      // the step's undo would put back "other", which the file was not before it.
      const memory = createMemoryPort({ 'a.md': 'seen' });
      const seen = await version(memory, 'a.md');
      await memory.put([{ kind: 'write', path: 'a.md', content: 'other' }]);
      let swapped = false;
      const port = {
        ...memory,
        async get(path: string) {
          const read = await memory.get(path);
          if (!swapped) {
            swapped = true;
            await memory.put([{ kind: 'write', path: 'a.md', content: 'seen' }]);
          }
          return read;
        },
      };
      const journal = createJournal({ port });
      expect(
        await journal.port('Step').put(changes.map((c) => ({ ...c, base: seen })))
      ).toMatchObject({ ok: false, code: 'HOST_FILE_CHANGED' });
      expect(memory.files()).toEqual({ 'a.md': 'seen' });
      expect(journal.labels()).toEqual({ undo: null, redo: null });
    }
  );

  it.each(atBase)(
    'keeps %s whose base is what it read as a step, as before',
    async (_what, changes) => {
      const { port, journal } = setUp({ 'a.md': 'a' });
      const base = await version(port, 'a.md');
      expect((await journal.port('Step').put(changes.map((c) => ({ ...c, base })))).ok).toBe(true);
      expect(journal.labels()).toEqual({ undo: 'Step', redo: null });
      expect((await journal.undo()).ok).toBe(true);
      expect(port.files()).toEqual({ 'a.md': 'a' });
    }
  );

  it('sends a base of the bytes kind on a text as it is, for the port to check', async () => {
    // The memory port's bytes version of a text: its UTF-8's size and digest.
    const scratch = createMemoryPort({});
    const made = await scratch.put([
      { kind: 'create', path: 'a', bytes: new Blob([new TextEncoder().encode('a')]) },
      { kind: 'create', path: 'b', bytes: new Blob([new TextEncoder().encode('b')]) },
    ]);
    if (!made.ok) throw new Error(made.message);
    const { port, journal } = setUp({ 'a.md': 'a' });
    expect(
      await journal
        .port('Stale')
        .put([{ kind: 'write', path: 'a.md', content: 'A', base: made.versions.b }])
    ).toMatchObject({ ok: false, code: 'HOST_FILE_CHANGED' });
    expect(
      (
        await journal
          .port('Step')
          .put([{ kind: 'write', path: 'a.md', content: 'A', base: made.versions.a }])
      ).ok
    ).toBe(true);
    expect((await journal.undo()).ok).toBe(true);
    expect(port.files()).toEqual({ 'a.md': 'a' });
  });

  it('runs one step at a time', async () => {
    const { port, journal } = setUp({ 'a.md': 'a' });
    const base = await version(port, 'a.md');
    const [first, second] = await Promise.all([
      journal.port('1').put([{ kind: 'write', path: 'a.md', content: '1', base }]),
      journal.port('2').put([{ kind: 'write', path: 'a.md', content: '2', base }]),
    ]);
    expect([first.ok, second.ok]).toEqual([true, false]);
    expect(journal.steps().undo.map((step) => step.label)).toEqual(['1']);
  });
});

describe('a file changed since the step', () => {
  it.each([
    [
      'written over',
      (port: MemoryPort) => port.put([{ kind: 'write', path: 'd/a.md', content: 'x' }]),
      'd/a.md',
    ],
    ['deleted', (port: MemoryPort) => port.put([{ kind: 'delete', path: 'd/a.md' }]), 'd/a.md'],
  ])('refuses the undo when its file was %s, and writes nothing', async (_what, change, path) => {
    const { port, journal } = setUp({ 'd/a.md': 'a', 'b.md': 'b' });
    await journal.port('Two').put([
      { kind: 'write', path: 'd/a.md', content: 'A' },
      { kind: 'delete', path: 'b.md' },
    ]);
    await change(port);
    const before = port.files();
    const answer = await journal.undo();
    expect(answer).toMatchObject({ ok: false, code: 'HOST_UNDO_CONFLICT', path });
    expect(answer.ok || answer.message).toContain(path);
    expect(port.files()).toEqual(before);
    // The step stays.
    expect(journal.labels()).toEqual({ undo: 'Two', redo: null });
  });

  it('refuses the undo of a delete when a file is at its path again', async () => {
    const { port, journal } = setUp({ 'a.md': 'a' });
    await journal.port('Delete a.md').put([{ kind: 'delete', path: 'a.md' }]);
    await port.put([{ kind: 'create', path: 'a.md', content: 'new' }]);
    expect(await journal.undo()).toMatchObject({
      ok: false,
      code: 'HOST_UNDO_CONFLICT',
      path: 'a.md',
    });
    expect(port.files()).toEqual({ 'a.md': 'new' });
  });

  it('words a conflict with the step and the path quoted alike', async () => {
    const { port, journal } = setUp({ 'a.md': 'a' });
    await journal.port('Delete a.md').put([{ kind: 'delete', path: 'a.md' }]);
    await port.put([{ kind: 'create', path: 'a.md', content: 'new' }]);
    const answer = await journal.undo();
    expect(answer.ok || answer.message).toBe(
      '"Delete a.md" cannot be undone: there is a file at "a.md" now. Nothing was written.'
    );
  });

  it('refuses the redo when the undone file changed, and keeps it', async () => {
    const { port, journal } = setUp({ 'a.md': 'a' });
    await journal.port('W').put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    await journal.undo();
    await port.put([{ kind: 'write', path: 'a.md', content: 'edited' }]);
    expect(await journal.redo()).toMatchObject({
      ok: false,
      code: 'HOST_UNDO_CONFLICT',
      path: 'a.md',
    });
    expect(port.files()).toEqual({ 'a.md': 'edited' });
    expect(journal.labels()).toEqual({ undo: null, redo: 'W' });
  });

  it('an undo of a committed step makes a new change', async () => {
    const { port, journal } = setUp({ 'a.md': 'a' });
    await journal.port('W').put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    port.commit();
    expect(port.changes()).toEqual([]);
    expect((await journal.undo()).ok).toBe(true);
    expect(port.changes()).toEqual([{ path: 'a.md', status: 'changed', base: 'A' }]);
  });
});

describe('the index', () => {
  /** An index in memory: the entries of tracked paths. */
  function fakeIndex(tracked: Record<string, string>) {
    const entries = new Map(
      Object.entries(tracked).map(([path, oid]) => [
        path,
        { mode: '100644', oid, stage: '0', path },
      ])
    );
    const restored: IndexEntry[][] = [];
    const index: JournalIndex = {
      entries: async (paths) =>
        paths.flatMap((path) => (entries.has(path) ? [entries.get(path)!] : [])),
      restore: async (back) => {
        restored.push([...back]);
        for (const entry of back) entries.set(entry.path, entry);
      },
    };
    return { index, entries, restored };
  }

  it('keeps the entries a delete removes, and puts them back on undo', async () => {
    const { index, restored } = fakeIndex({ 'a.md': 'aaa', 'b.md': 'bbb' });
    const { journal } = setUp({ 'a.md': 'a', 'b.md': 'b', 'u.md': 'u' }, { index });
    await journal.port('D').put([
      { kind: 'delete', path: 'a.md' },
      { kind: 'delete', path: 'u.md' },
    ]);
    expect(journal.steps().undo[0].index).toEqual([
      { mode: '100644', oid: 'aaa', stage: '0', path: 'a.md' },
    ]);
    await journal.undo();
    expect(restored).toEqual([[{ mode: '100644', oid: 'aaa', stage: '0', path: 'a.md' }]]);
  });

  it('runs a task between steps: one asked during an undo waits for the index to be put back', async () => {
    const { index, restored } = fakeIndex({ 'a.md': 'aaa' });
    // The index takes a moment to put back, as git does.
    let release: () => void = () => {};
    const held = new Promise<void>((go) => (release = go));
    const restore = index.restore;
    index.restore = async (back) => {
      await held;
      await restore(back);
    };
    const { journal } = setUp({ 'a.md': 'a' }, { index });
    await journal.port('D').put([{ kind: 'delete', path: 'a.md' }]);

    const undone = journal.undo();
    // A commit, asked while the undo has written the file and not yet staged it.
    let ran: string | null = null;
    const committed = journal.exclusive(async () => {
      ran = `the commit ran with ${restored.length} put back`;
    });
    await new Promise((done) => setTimeout(done, 20));
    expect(ran).toBeNull();
    release();
    await Promise.all([undone, committed]);
    expect(ran).toBe('the commit ran with 1 put back');
  });

  it('a task that throws does not hold the next step', async () => {
    const { journal } = setUp({ 'a.md': 'a' });
    await expect(
      journal.exclusive(async () => {
        throw new Error('no');
      })
    ).rejects.toThrow('no');
    expect((await journal.port('W').put([{ kind: 'write', path: 'a.md', content: 'A' }])).ok).toBe(
      true
    );
  });

  it('a move keeps no entries: the port moves them', async () => {
    const { index, restored } = fakeIndex({ 'a.md': 'aaa' });
    const { journal } = setUp({ 'a.md': 'a' }, { index });
    await journal.port('M').put([{ kind: 'move', from: 'a.md', path: 'b.md' }]);
    expect(journal.steps().undo[0].index).toBeUndefined();
    await journal.undo();
    expect(restored).toEqual([]);
  });

  it('an undone create that had been staged gets its entry back on redo', async () => {
    const { index, entries, restored } = fakeIndex({});
    const { journal } = setUp({}, { index });
    await journal.port('C').put([{ kind: 'create', path: 'n.md', content: 'n' }]);
    entries.set('n.md', { mode: '100644', oid: 'nnn', stage: '0', path: 'n.md' });
    await journal.undo();
    entries.delete('n.md');
    await journal.redo();
    expect(restored).toEqual([[{ mode: '100644', oid: 'nnn', stage: '0', path: 'n.md' }]]);
  });
});

describe('a file’s mode, and a link', () => {
  /** What a folder knows of each path, and the modes an undo set. */
  function folder(kinds: Record<string, number | 'link'>) {
    const set: [string, number][] = [];
    const files: JournalFiles = {
      kind: async (path) => (Object.hasOwn(kinds, path) ? kinds[path] : null),
      setMode: async (path, mode) => void set.push([path, mode]),
    };
    return { files, set };
  }

  it('keeps a deleted file’s mode, and sets it again on undo, and on the undo after a redo', async () => {
    const { files, set } = folder({ 'run.sh': 0o755, 'a.md': 0o644 });
    const { port, journal } = setUp({ 'run.sh': '#!/bin/sh\n', 'a.md': 'a' }, { files });
    await journal.port('Delete 2 files').put([
      { kind: 'delete', path: 'run.sh' },
      { kind: 'delete', path: 'a.md' },
    ]);
    expect(journal.steps().undo[0].modes).toEqual({ 'run.sh': 0o755, 'a.md': 0o644 });
    expect(set).toEqual([]);

    expect((await journal.undo()).ok).toBe(true);
    expect(port.files()).toEqual({ 'run.sh': '#!/bin/sh\n', 'a.md': 'a' });
    expect([...set].sort()).toEqual([
      ['a.md', 0o644],
      ['run.sh', 0o755],
    ]);

    // Done again and undone again: the step still holds its modes.
    expect((await journal.redo()).ok).toBe(true);
    set.length = 0;
    expect((await journal.undo()).ok).toBe(true);
    expect(set).toHaveLength(2);
  });

  it('sets no mode for a write or a move, which the port keeps itself', async () => {
    const { files, set } = folder({ 'run.sh': 0o755 });
    const { journal } = setUp({ 'run.sh': 'one' }, { files });
    await journal.port('Write').put([{ kind: 'write', path: 'run.sh', content: 'two' }]);
    await journal.port('Move').put([{ kind: 'move', from: 'run.sh', path: 'go.sh' }]);
    await journal.undo();
    await journal.undo();
    expect(set).toEqual([]);
  });

  it('a link’s delete cannot be kept: refused to the explorer, written for an op, and its rename kept', async () => {
    const { files } = folder({ 'link.md': 'link', 'docs/link.md': 'link' });
    const { port, journal } = setUp({ 'link.md': 'the target’s text', 'a.md': 'a' }, { files });
    const refusing = journal.port('Delete 2 files', { unkept: 'refuse' });
    const refused = await refusing.put([
      { kind: 'delete', path: 'a.md' },
      { kind: 'delete', path: 'link.md' },
    ]);
    expect(refused).toMatchObject({ ok: false, code: 'HOST_CANNOT_UNDO', reason: 'link' });
    expect((refused as { message: string }).message).toContain('"link.md" is a symbolic link');
    expect(port.files()).toHaveProperty('a.md');

    expect(
      (await journal.port('Move').put([{ kind: 'move', from: 'link.md', path: 'docs/link.md' }])).ok
    ).toBe(true);
    expect(journal.labels().undo).toBe('Move');

    const writing = journal.port('Op');
    expect((await writing.put([{ kind: 'delete', path: 'docs/link.md' }])).ok).toBe(true);
    expect(writing.unkept).toBe('link');
    expect(journal.labels()).toEqual({ undo: null, redo: null });
  });

  it('a capability that cannot say, or a mode that cannot be set, leaves the step and the undo as they were', async () => {
    const files: JournalFiles = {
      kind: async () => {
        throw new Error('EIO');
      },
      setMode: async () => {
        throw new Error('EPERM');
      },
    };
    const { port, journal } = setUp({ 'a.md': 'a' }, { files });
    expect((await journal.port('Delete').put([{ kind: 'delete', path: 'a.md' }])).ok).toBe(true);
    expect(journal.steps().undo[0].modes).toBeUndefined();
    expect((await journal.undo()).ok).toBe(true);
    expect(port.files()).toEqual({ 'a.md': 'a' });
  });
});

describe('labelFor', () => {
  it.each<[string, Parameters<typeof labelFor>[0]]>([
    ['Create notes.md', [{ kind: 'create', path: 'docs/notes.md', content: '' }]],
    ['Delete notes.md', [{ kind: 'delete', path: 'docs/notes.md' }]],
    ['Rename a.md to b.md', [{ kind: 'move', from: 'docs/a.md', path: 'docs/b.md' }]],
    ['Move a.md to other', [{ kind: 'move', from: 'docs/a.md', path: 'other/a.md' }]],
    ['Move a.md to the top folder', [{ kind: 'move', from: 'docs/a.md', path: 'a.md' }]],
    [
      'Delete 2 files in docs',
      [
        { kind: 'delete', path: 'docs/a.md' },
        { kind: 'delete', path: 'docs/deep/b.md' },
      ],
    ],
    [
      'Rename docs to notes',
      [
        { kind: 'move', from: 'docs/a.md', path: 'notes/a.md' },
        { kind: 'move', from: 'docs/deep/b.md', path: 'notes/deep/b.md' },
      ],
    ],
    [
      'Move docs to old',
      [
        { kind: 'move', from: 'docs/a.md', path: 'old/docs/a.md' },
        { kind: 'move', from: 'docs/b.md', path: 'old/docs/b.md' },
      ],
    ],
    [
      'Delete 2 files',
      [
        { kind: 'delete', path: 'a.md' },
        { kind: 'delete', path: 'b/c.md' },
      ],
    ],
  ])('%s', (label, changes) => {
    expect(labelFor(changes)).toBe(label);
  });
});
