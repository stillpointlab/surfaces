// The journal keeping files by link, over the memory port and a folder's side
// that keeps bytes in memory: a delete of a file that is not text, and a bytes
// create, each a step; undo and redo of them; the bound on what is kept; a
// folder that cannot keep; and kept files let go with the steps that held them.

import { createMemoryPort } from '@stillpointlab/common-format/host';
import { describe, expect, it } from 'vitest';

import { createJournal } from './journal';

import type { JournalKeep, KeptFile } from './journal';
import type { MemoryPort } from '@stillpointlab/common-format/host';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]);
const PNG_2 = new Uint8Array([...PNG, 1, 2, 3, 4]);

/** The version the memory port gives these bytes: what a kept file's delete is sent at. */
async function bytesVersion(bytes: Uint8Array): Promise<string> {
  const scratch = createMemoryPort({});
  const answer = await scratch.put([{ kind: 'create', path: 'x', bytes: new Blob([bytes]) }]);
  if (!answer.ok) throw new Error(answer.message);
  return answer.versions.x;
}

/**
 * The folder's side in memory: a copy of the bytes stands for the link. `live`
 * counts what is kept and not let go; `able` false is a folder on another disk.
 */
function memoryKeep(
  port: MemoryPort,
  options: {
    able?: boolean;
    before?: () => Promise<void>;
    after?: () => Promise<void>;
    /** Whether the kept files are gone from under the journal (a cache cleaner). */
    gone?: () => boolean;
  } = {}
) {
  const live = new Set<KeptFile>();
  const keep: JournalKeep = {
    async keep(path) {
      if (options.able === false) return null;
      await options.before?.();
      const bytes = port.bytes(path);
      if (bytes === null) return null;
      const kept: KeptFile = {
        bytes: new Blob([Uint8Array.from(bytes)]),
        version: await bytesVersion(bytes),
        size: bytes.length,
      };
      live.add(kept);
      await options.after?.();
      return kept;
    },
    async has(kept) {
      return live.has(kept) && !(options.gone?.() ?? false);
    },
    async drop(kept) {
      live.delete(kept);
    },
  };
  return { keep, live };
}

/** A port with a picture (bytes that are not text) beside the given texts. */
async function withPicture(
  files: Record<string, string>,
  pictures: Record<string, Uint8Array> = { 'pic.png': PNG }
): Promise<MemoryPort> {
  const port = createMemoryPort(files);
  const answer = await port.put(
    Object.entries(pictures).map(([path, bytes]) => ({
      kind: 'create' as const,
      path,
      bytes: new Blob([Uint8Array.from(bytes)]),
    }))
  );
  if (!answer.ok) throw new Error(answer.message);
  return port;
}

const bytesAt = (port: MemoryPort, path: string) => {
  const bytes = port.bytes(path);
  return bytes === null ? null : Array.from(bytes);
};

describe('a delete of a file that is not text', () => {
  it('is a step: undo makes it again with the same bytes, redo deletes it again', async () => {
    const port = await withPicture({ 'a.md': 'a' });
    const { keep, live } = memoryKeep(port);
    const journal = createJournal({ port, keep });
    const deleting = journal.port('Delete pic.png', { unkept: 'refuse' });
    expect(await deleting.put([{ kind: 'delete', path: 'pic.png' }])).toEqual({
      ok: true,
      versions: {},
    });
    expect(deleting.unkept).toBeNull();
    expect(bytesAt(port, 'pic.png')).toBeNull();
    expect(journal.labels()).toEqual({ undo: 'Delete pic.png', redo: null });
    expect(live.size).toBe(1);

    expect(await journal.undo()).toMatchObject({ ok: true, label: 'Delete pic.png' });
    expect(bytesAt(port, 'pic.png')).toEqual(Array.from(PNG));
    expect(await journal.redo()).toMatchObject({ ok: true, deleted: ['pic.png'] });
    expect(bytesAt(port, 'pic.png')).toBeNull();
    expect((await journal.undo()).ok).toBe(true);
    expect(bytesAt(port, 'pic.png')).toEqual(Array.from(PNG));
    // Kept once, for the step's life.
    expect(live.size).toBe(1);
  });

  it('is sent at the kept file’s version: a file replaced between the two refuses the step', async () => {
    const port = await withPicture({});
    const { keep, live } = memoryKeep(port, {
      // Someone writes the picture just after the folder kept it.
      after: async () => {
        await port.put([{ kind: 'write', path: 'pic.png', bytes: new Blob([PNG_2]) }]);
      },
    });
    const journal = createJournal({ port, keep });
    expect(
      await journal
        .port('Delete pic.png', { unkept: 'refuse' })
        .put([{ kind: 'delete', path: 'pic.png' }])
    ).toMatchObject({ ok: false, code: 'HOST_FILE_CHANGED' });
    expect(bytesAt(port, 'pic.png')).toEqual(Array.from(PNG_2));
    expect(journal.labels()).toEqual({ undo: null, redo: null });
    expect(live.size).toBe(0);
  });

  it('at a writer’s own bytes base: refused as a conflict when the kept file is not at it, nothing kept', async () => {
    // The file was replaced before the keep by one at the writer's version, and
    // then by another: the delete would be sent at the writer's base, not the
    // kept file's. Here the file the writer saw comes back after the keep.
    const port = await withPicture({});
    const seen = await bytesVersion(PNG);
    await port.put([{ kind: 'write', path: 'pic.png', bytes: new Blob([PNG_2]) }]);
    const { keep, live } = memoryKeep(port, {
      after: async () => {
        await port.put([{ kind: 'write', path: 'pic.png', bytes: new Blob([PNG]) }]);
      },
    });
    const journal = createJournal({ port, keep });
    expect(
      await journal
        .port('Delete pic.png', { unkept: 'refuse' })
        .put([{ kind: 'delete', path: 'pic.png', base: seen }])
    ).toMatchObject({ ok: false, code: 'HOST_FILE_CHANGED' });
    // Nothing deleted, nothing kept, no step.
    expect(bytesAt(port, 'pic.png')).toEqual(Array.from(PNG));
    expect(journal.labels()).toEqual({ undo: null, redo: null });
    expect(live.size).toBe(0);
  });

  it('at a writer’s own bytes base that is the kept file’s: a step, undone to the same bytes', async () => {
    const port = await withPicture({});
    const { keep, live } = memoryKeep(port);
    const journal = createJournal({ port, keep });
    const deleting = journal.port('Delete pic.png', { unkept: 'refuse' });
    expect(
      await deleting.put([{ kind: 'delete', path: 'pic.png', base: await bytesVersion(PNG) }])
    ).toMatchObject({ ok: true });
    expect(live.size).toBe(1);
    expect((await journal.undo()).ok).toBe(true);
    expect(bytesAt(port, 'pic.png')).toEqual(Array.from(PNG));
  });

  it('of a folder with a picture and a note is one step, and undo brings both back', async () => {
    const port = await withPicture({ 'docs/note.md': '# Note\n' }, { 'docs/pic.png': PNG });
    const { keep } = memoryKeep(port);
    const journal = createJournal({ port, keep });
    const answer = await journal.port('Delete docs', { unkept: 'refuse' }).put([
      { kind: 'delete', path: 'docs/note.md' },
      { kind: 'delete', path: 'docs/pic.png' },
    ]);
    expect(answer.ok).toBe(true);
    expect(await port.list()).toEqual([]);
    expect((await journal.undo()).ok).toBe(true);
    expect(port.files()).toEqual({ 'docs/note.md': '# Note\n' });
    expect(bytesAt(port, 'docs/pic.png')).toEqual(Array.from(PNG));
  });

  it('a text over 2 MiB is kept by link too', async () => {
    const big = 'a'.repeat(2 * 1024 * 1024 + 1);
    const port = createMemoryPort({ 'big.txt': big });
    const { keep, live } = memoryKeep(port);
    const journal = createJournal({ port, keep });
    expect(
      (
        await journal
          .port('Delete big.txt', { unkept: 'refuse' })
          .put([{ kind: 'delete', path: 'big.txt' }])
      ).ok
    ).toBe(true);
    expect(live.size).toBe(1);
    expect((await journal.undo()).ok).toBe(true);
    expect(port.bytes('big.txt')?.length).toBe(big.length);
  });

  it('with a folder that cannot keep it: refused to the explorer as today, written for an op', async () => {
    const port = await withPicture({ 'a.md': 'a' });
    const { keep } = memoryKeep(port, { able: false });
    const journal = createJournal({ port, keep });
    await journal.port('Small').put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    expect(
      await journal
        .port('Delete pic.png', { unkept: 'refuse' })
        .put([{ kind: 'delete', path: 'pic.png' }])
    ).toMatchObject({ ok: false, code: 'HOST_CANNOT_UNDO', reason: 'not-text' });
    expect(bytesAt(port, 'pic.png')).toEqual(Array.from(PNG));
    expect(journal.labels().undo).toBe('Small');

    const op = journal.port('An op');
    expect((await op.put([{ kind: 'delete', path: 'pic.png' }])).ok).toBe(true);
    expect(op.unkept).toBe('not-text');
    expect(journal.labels()).toEqual({ undo: null, redo: null });
  });

  it('a link’s delete stays unkept, reason link', async () => {
    const port = await withPicture({});
    const { keep, live } = memoryKeep(port);
    const journal = createJournal({
      port,
      keep,
      files: { kind: async () => 'link', setMode: async () => undefined },
    });
    expect(
      await journal.port('Delete', { unkept: 'refuse' }).put([{ kind: 'delete', path: 'pic.png' }])
    ).toMatchObject({ code: 'HOST_CANNOT_UNDO', reason: 'link' });
    expect(live.size).toBe(0);
  });
});

describe('a bytes create', () => {
  it('is a step: undo deletes the file, redo makes it again from what was kept', async () => {
    const port = createMemoryPort({ 'a.md': 'a' });
    const { keep, live } = memoryKeep(port);
    const journal = createJournal({ port, keep });
    const creating = journal.port('Create new.png', { unkept: 'write' });
    const answer = await creating.put([
      { kind: 'create', path: 'pics/new.png', bytes: new Blob([PNG]) },
    ]);
    expect(answer).toEqual({ ok: true, versions: { 'pics/new.png': await bytesVersion(PNG) } });
    expect(creating.unkept).toBeNull();
    expect(live.size).toBe(1);
    // What redo writes is the kept file, not the body the create was sent with.
    const [step] = journal.steps().undo;
    expect(step.forward).toEqual([
      { kind: 'create', path: 'pics/new.png', bytes: [...live][0].bytes },
    ]);
    expect(step.keptBytes).toBe(PNG.length);
    expect(step.bytes).toBe(0);

    expect(await journal.undo()).toMatchObject({ ok: true, deleted: ['pics/new.png'] });
    expect(bytesAt(port, 'pics/new.png')).toBeNull();
    expect((await journal.redo()).ok).toBe(true);
    expect(bytesAt(port, 'pics/new.png')).toEqual(Array.from(PNG));
  });

  it('refuses the undo as a conflict when the created file changed', async () => {
    const port = createMemoryPort({});
    const { keep } = memoryKeep(port);
    const journal = createJournal({ port, keep });
    await journal.port('Create').put([{ kind: 'create', path: 'new.png', bytes: new Blob([PNG]) }]);
    await port.put([{ kind: 'write', path: 'new.png', bytes: new Blob([PNG_2]) }]);
    expect(await journal.undo()).toMatchObject({
      ok: false,
      code: 'HOST_UNDO_CONFLICT',
      path: 'new.png',
    });
    expect(bytesAt(port, 'new.png')).toEqual(Array.from(PNG_2));
    expect(journal.labels().undo).toBe('Create');
  });

  it('replaced between the write and the keep: stands with no step, says unkept, keeps nothing', async () => {
    const port = createMemoryPort({ 'a.md': 'a' });
    const { keep, live } = memoryKeep(port, {
      // Someone writes the new file after the create and before the folder keeps it.
      before: async () => {
        if (port.bytes('new.png') !== null) {
          await port.put([{ kind: 'write', path: 'new.png', bytes: new Blob([PNG_2]) }]);
        }
      },
    });
    const journal = createJournal({ port, keep });
    await journal.port('Small').put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    const creating = journal.port('Create new.png', { unkept: 'write' });
    const answer = await creating.put([
      { kind: 'create', path: 'new.png', bytes: new Blob([PNG]) },
    ]);
    expect(answer).toEqual({ ok: true, versions: { 'new.png': await bytesVersion(PNG) } });
    expect(creating.unkept).toBe('not-text');
    // The other writer's file is there, and none was kept for a redo.
    expect(bytesAt(port, 'new.png')).toEqual(Array.from(PNG_2));
    expect(live.size).toBe(0);
    expect(journal.labels()).toEqual({ undo: null, redo: null });
  });

  it('with a folder that cannot keep it: written with no step, says unkept, and the journal empties', async () => {
    const port = createMemoryPort({ 'a.md': 'a' });
    const { keep } = memoryKeep(port, { able: false });
    const journal = createJournal({ port, keep });
    await journal.port('Small').put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    const creating = journal.port('Create new.png', { unkept: 'write' });
    const answer = await creating.put([
      { kind: 'create', path: 'new.png', bytes: new Blob([PNG]) },
    ]);
    expect(answer).toMatchObject({ ok: true, versions: { 'new.png': expect.any(String) } });
    expect(creating.unkept).toBe('not-text');
    expect(bytesAt(port, 'new.png')).toEqual(Array.from(PNG));
    expect(journal.labels()).toEqual({ undo: null, redo: null });
  });
});

describe('a kept file removed under the journal (review M5)', () => {
  it('drops the step its undo needs it for, says so, and leaves the older steps within reach', async () => {
    const port = await withPicture({ 'a.md': 'a' });
    let gone = false;
    const { keep, live } = memoryKeep(port, { gone: () => gone });
    const journal = createJournal({ port, keep });
    expect(
      (await journal.port('Create b.md').put([{ kind: 'create', path: 'b.md', content: 'b' }])).ok
    ).toBe(true);
    expect(
      (await journal.port('Delete pic.png').put([{ kind: 'delete', path: 'pic.png' }])).ok
    ).toBe(true);
    gone = true;
    expect(await journal.undo()).toEqual({
      ok: false,
      code: 'HOST_UNDO_CONFLICT',
      message:
        '"Delete pic.png" cannot be undone: the file kept for it is gone from the journal\'s folder, so the step was dropped. Nothing was written.',
    });
    expect(bytesAt(port, 'pic.png')).toBeNull();
    expect(live.size).toBe(0);
    expect(journal.labels()).toEqual({ undo: 'Create b.md', redo: null });
    expect(await journal.undo()).toMatchObject({ ok: true, label: 'Create b.md' });
    expect(port.files()).toEqual({ 'a.md': 'a' });
  });

  it('drops the step its redo needs it for, and leaves the undo side as it was', async () => {
    const port = createMemoryPort({ 'a.md': 'a' });
    let gone = false;
    const { keep } = memoryKeep(port, { gone: () => gone });
    const journal = createJournal({ port, keep });
    expect(
      (await journal.port('Write a.md').put([{ kind: 'write', path: 'a.md', content: 'A' }])).ok
    ).toBe(true);
    const created = journal.port('Create dot.png');
    expect(
      (await created.put([{ kind: 'create', path: 'dot.png', bytes: new Blob([PNG]) }])).ok
    ).toBe(true);
    expect((await journal.undo()).ok).toBe(true);
    gone = true;
    expect(await journal.redo()).toMatchObject({
      ok: false,
      code: 'HOST_UNDO_CONFLICT',
      message: expect.stringContaining('cannot be done again: the file kept for it is gone'),
    });
    expect(bytesAt(port, 'dot.png')).toBeNull();
    expect(journal.labels()).toEqual({ undo: 'Write a.md', redo: null });
  });
});

describe('a bytes write', () => {
  it('is not a step: written with no step through a port that writes, refused by one that asks', async () => {
    const port = await withPicture({ 'a.md': 'a' });
    const { keep, live } = memoryKeep(port);
    const journal = createJournal({ port, keep });
    await journal.port('Small').put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    expect(
      await journal
        .port('Save', { unkept: 'refuse' })
        .put([{ kind: 'write', path: 'pic.png', bytes: new Blob([PNG_2]) }])
    ).toMatchObject({ code: 'HOST_CANNOT_UNDO', reason: 'not-text' });
    const saving = journal.port('Save');
    expect(
      (await saving.put([{ kind: 'write', path: 'pic.png', bytes: new Blob([PNG_2]) }])).ok
    ).toBe(true);
    expect(saving.unkept).toBe('not-text');
    expect(bytesAt(port, 'pic.png')).toEqual(Array.from(PNG_2));
    expect(live.size).toBe(0);
  });
});

describe('the bound on what is kept', () => {
  it('drops the oldest step past it, and lets its kept files go', async () => {
    const port = await withPicture({}, { 'one.png': PNG, 'two.png': PNG });
    const { keep, live } = memoryKeep(port);
    // Room for one picture of 12 bytes, not two.
    const journal = createJournal({ port, keep, maxKeptBytes: 20 });
    await journal.port('Delete one').put([{ kind: 'delete', path: 'one.png' }]);
    await journal.port('Delete two').put([{ kind: 'delete', path: 'two.png' }]);
    expect(journal.steps().undo.map((step) => step.label)).toEqual(['Delete two']);
    expect(live.size).toBe(1);
  });

  it('one step over it is not kept at all: too-large', async () => {
    const port = await withPicture({}, { 'one.png': PNG, 'two.png': PNG });
    const { keep, live } = memoryKeep(port);
    const journal = createJournal({ port, keep, maxKeptBytes: 20 });
    expect(
      await journal.port('Delete both', { unkept: 'refuse' }).put([
        { kind: 'delete', path: 'one.png' },
        { kind: 'delete', path: 'two.png' },
      ])
    ).toMatchObject({ code: 'HOST_CANNOT_UNDO', reason: 'too-large' });
    expect(live.size).toBe(0);
    const creating = journal.port('Create big', { unkept: 'write' });
    expect(
      (
        await creating.put([
          { kind: 'create', path: 'big.bin', bytes: new Blob([new Uint8Array(21)]) },
        ])
      ).ok
    ).toBe(true);
    expect(creating.unkept).toBe('too-large');
    expect(live.size).toBe(0);
  });

  it('counts nothing against the text, nor the text against it', async () => {
    const port = await withPicture({ 'a.md': 'a' });
    const { keep } = memoryKeep(port);
    const journal = createJournal({ port, keep, maxBytes: 4, maxKeptBytes: 12 });
    await journal.port('Delete pic.png').put([{ kind: 'delete', path: 'pic.png' }]);
    await journal.port('Write a').put([{ kind: 'write', path: 'a.md', content: 'AB' }]);
    expect(journal.steps().undo.map((step) => step.label)).toEqual(['Delete pic.png', 'Write a']);
  });
});

describe('kept files are let go with their steps', () => {
  it('by a new step emptying the redo side, and by a write with no step', async () => {
    const port = await withPicture({ 'a.md': 'a' }, { 'one.png': PNG, 'two.png': PNG });
    const { keep, live } = memoryKeep(port);
    const journal = createJournal({ port, keep });
    await journal.port('Delete one').put([{ kind: 'delete', path: 'one.png' }]);
    await journal.undo();
    expect(live.size).toBe(1);
    await journal.port('Write a').put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    expect(live.size).toBe(0);

    await journal.port('Delete two').put([{ kind: 'delete', path: 'two.png' }]);
    expect(live.size).toBe(1);
    await journal.write([{ kind: 'write', path: 'a.md', content: 'again' }]);
    expect(live.size).toBe(0);
  });

  it('by a port that throws in place of answering (review L7)', async () => {
    const port = await withPicture({});
    const { keep, live } = memoryKeep(port);
    const put = port.put.bind(port);
    const throwing = {
      ...port,
      list: () => port.list(),
      get: (path: string) => port.get(path),
      status: () => port.status(),
      put: async (changes: Parameters<typeof put>[0]) => {
        if (changes.some((change) => change.kind === 'delete')) throw new Error('the disk went');
        return put(changes);
      },
    };
    const journal = createJournal({ port: throwing, keep });
    await expect(
      journal
        .port('Delete pic.png', { unkept: 'refuse' })
        .put([{ kind: 'delete', path: 'pic.png' }])
    ).rejects.toThrow('the disk went');
    expect(live.size).toBe(0);
    expect(journal.labels()).toEqual({ undo: null, redo: null });
  });

  it('by the count of steps, and by clear', async () => {
    const port = await withPicture({ 'a.md': 'a' }, { 'one.png': PNG, 'two.png': PNG });
    const { keep, live } = memoryKeep(port);
    const journal = createJournal({ port, keep, maxSteps: 1 });
    await journal.port('Delete one').put([{ kind: 'delete', path: 'one.png' }]);
    await journal.port('Write a').put([{ kind: 'write', path: 'a.md', content: 'A' }]);
    expect(live.size).toBe(0);
    await journal.port('Delete two').put([{ kind: 'delete', path: 'two.png' }]);
    expect(live.size).toBe(1);
    journal.clear();
    expect(live.size).toBe(0);
  });
});
