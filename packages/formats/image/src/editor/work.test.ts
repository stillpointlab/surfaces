import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PNG } from './kinds';
import { written } from './picture';
import { identity } from './transform';
import { resetWork, workFull } from './work';

import type { WorkMessage, WorkRequest } from '../worker/protocol';

vi.mock('./picture', () => ({ written: vi.fn() }));

const SOURCE = new Blob(['source'], { type: 'image/png' });
const IN_PAGE = new Blob(['worked in the page'], { type: 'image/png' });
const IN_WORKER = new Blob(['worked in the worker'], { type: 'image/png' });
const T = identity(4, 3);
const WRITING = PNG;

/** A worker the test speaks for. */
class FakeWorker {
  onmessage: ((event: MessageEvent<WorkMessage>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  onmessageerror: ((event: MessageEvent) => void) | null = null;
  asked: WorkRequest[] = [];
  ended = false;
  refusesToBeAsked = false;

  postMessage(request: WorkRequest): void {
    if (this.refusesToBeAsked) throw new DOMException('could not be cloned', 'DataCloneError');
    this.asked.push(request);
  }
  terminate(): void {
    this.ended = true;
  }
  says(message: WorkMessage): void {
    this.onmessage?.({ data: message } as MessageEvent<WorkMessage>);
  }
  fails(): Event {
    const event = new Event('error', { cancelable: true });
    this.onerror?.(event as ErrorEvent);
    return event;
  }
}

/** A starter that hands out fake workers and keeps each one. */
function starter(): { start: () => Worker; made: FakeWorker[] } {
  const made: FakeWorker[] = [];
  return {
    made,
    start: () => {
      const worker = new FakeWorker();
      made.push(worker);
      return worker as unknown as Worker;
    },
  };
}

describe('a save’s work on the full-size picture', () => {
  beforeEach(() => {
    resetWork();
    vi.mocked(written).mockReset().mockResolvedValue(IN_PAGE);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is done in a worker, asked once and ended when it has answered', async () => {
    const { start, made } = starter();
    const work = workFull(SOURCE, T, WRITING, start);
    const [worker] = made;

    expect(worker.asked).toEqual([{ source: SOURCE, transform: T, writing: WRITING }]);
    expect(worker.ended).toBe(false);
    worker.says({ hello: true });
    worker.says({ ok: true, bytes: IN_WORKER });

    expect(await work).toBe(IN_WORKER);
    expect(worker.ended).toBe(true);
    expect(written).not.toHaveBeenCalled();
  });

  it('rejects in the worker’s words when the work cannot be done, and does not try it again', async () => {
    const { start, made } = starter();
    const work = workFull(SOURCE, T, WRITING, start);
    made[0].says({ hello: true });
    made[0].says({ ok: false, message: 'This browser wrote nothing for a PNG.' });

    await expect(work).rejects.toThrow('This browser wrote nothing for a PNG.');
    expect(made[0].ended).toBe(true);
    expect(written).not.toHaveBeenCalled();
  });

  it('is done in the page where no worker can be made, and no worker is tried after', async () => {
    const start = vi.fn(() => {
      throw new ReferenceError('Worker is not defined');
    });

    expect(await workFull(SOURCE, T, WRITING, start)).toBe(IN_PAGE);
    expect(await workFull(SOURCE, T, WRITING, start)).toBe(IN_PAGE);

    expect(start).toHaveBeenCalledTimes(1);
    expect(written).toHaveBeenCalledTimes(2);
    expect(written).toHaveBeenCalledWith(SOURCE, T, WRITING);
  });

  it('is done in the page when the worker’s file does not load, and no worker is tried after', async () => {
    const { start, made } = starter();
    const work = workFull(SOURCE, T, WRITING, start);
    const event = made[0].fails();

    expect(await work).toBe(IN_PAGE);
    expect(made[0].ended).toBe(true);
    // The page's own error handler is not told of a worker it can do without.
    expect(event.defaultPrevented).toBe(true);

    expect(await workFull(SOURCE, T, WRITING, start)).toBe(IN_PAGE);
    expect(made).toHaveLength(1);
  });

  it('is done again in the page when a worker that started fails at it, and the next save tries a worker', async () => {
    const { start, made } = starter();
    const work = workFull(SOURCE, T, WRITING, start);
    made[0].says({ hello: true });
    made[0].fails();

    expect(await work).toBe(IN_PAGE);
    expect(made[0].ended).toBe(true);

    const next = workFull(SOURCE, T, WRITING, start);
    expect(made).toHaveLength(2);
    made[1].says({ hello: true });
    made[1].says({ ok: true, bytes: IN_WORKER });
    expect(await next).toBe(IN_WORKER);
  });

  it('is done in the page when the worker cannot be asked, or its answer cannot be read', async () => {
    const refusing = starter();
    const first = refusing.start;
    refusing.start = () => {
      const worker = first();
      refusing.made.at(-1)!.refusesToBeAsked = true;
      return worker;
    };
    expect(await workFull(SOURCE, T, WRITING, refusing.start)).toBe(IN_PAGE);
    expect(refusing.made[0].ended).toBe(true);

    resetWork();
    const { start, made } = starter();
    const work = workFull(SOURCE, T, WRITING, start);
    made[0].says({ hello: true });
    made[0].onmessageerror?.({} as MessageEvent);
    expect(await work).toBe(IN_PAGE);
  });

  it('hears the first answer alone', async () => {
    const { start, made } = starter();
    const work = workFull(SOURCE, T, WRITING, start);
    made[0].says({ ok: true, bytes: IN_WORKER });
    made[0].says({ ok: false, message: 'late' });
    made[0].fails();

    expect(await work).toBe(IN_WORKER);
    expect(written).not.toHaveBeenCalled();
  });

  it('gives the page’s own rejection when the work fails there', async () => {
    vi.mocked(written).mockRejectedValue(new Error('The picture is too large to work.'));
    const start = vi.fn(() => {
      throw new Error('no worker');
    });

    await expect(workFull(SOURCE, T, WRITING, start)).rejects.toThrow('too large to work');
  });
});
