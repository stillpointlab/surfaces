// @vitest-environment jsdom
// The bytes editor suite over the sample editor, so the suite is proved apart
// from any real editor. jsdom has no server, so the sample is given a `fetch`
// whose requests wait for the url-preview suite's `load` and `fail` hooks, as a
// media element waits for its `load` event there.
import { afterEach, expect } from 'vitest';

import { describeBytesEditorContract } from './bytes-editor';
import { defineSampleBytesEditor, type SampleBytesEditor } from './sample-bytes-editor';

interface Request {
  signal: AbortSignal;
  answered: boolean;
  load(): void;
  fail(): void;
}

const SOURCE = [0x73, 0x61, 0x6d, 0x70, 0x6c, 0x65]; // "sample"

const requests: Request[] = [];

afterEach(() => {
  requests.length = 0;
});

defineSampleBytesEditor('sample-bytes-editor', {
  fetch: (_url, { signal }) =>
    new Promise((resolve) => {
      const request: Request = {
        signal,
        answered: false,
        load: () => {
          if (request.answered) return;
          request.answered = true;
          resolve({
            ok: true,
            status: 200,
            arrayBuffer: async () => new Uint8Array(SOURCE).buffer,
          });
        },
        fail: () => {
          if (request.answered) return;
          request.answered = true;
          resolve({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) });
        },
      };
      requests.push(request);
    }),
});

/** The newest request: the one the element is waiting on, if it is waiting. */
const newest = () => requests[requests.length - 1];

const frameOf = (el: SampleBytesEditor) => el.shadowRoot?.querySelector<HTMLElement>('.sample');

const press = (name: 'append' | 'undo') => (el: SampleBytesEditor) => {
  el.shadowRoot?.querySelector<HTMLButtonElement>(`button[name="${name}"]`)?.click();
};

describeBytesEditorContract<SampleBytesEditor>('sample-bytes-editor', {
  src: '/files/sample.bin',
  name: 'sample.bin',
  load: () => newest()?.load(),
  fail: () => newest()?.fail(),
  hold: () => {
    const held = newest();
    return { load: () => held?.load(), fail: () => held?.fail() };
  },
  shows: (el, src, name) => {
    expect(frameOf(el)?.dataset.src).toBe(src);
    expect(frameOf(el)?.getAttribute('aria-label')).toBe(name);
  },
  empty: (el) => {
    expect(frameOf(el)?.dataset.src).toBeUndefined();
    expect(frameOf(el)?.querySelector('output')?.textContent).toBe('No file.');
    // Nothing loading: every request it made has been answered or stopped.
    for (const request of requests) expect(request.answered || request.signal.aborted).toBe(true);
  },
  edit: press('append'),
  undo: press('undo'),
  saves: { over: true, copy: '.bin' },
  readBytes: async (bytes) => {
    const read = [...new Uint8Array(await bytes.arrayBuffer())];
    expect(read.slice(0, SOURCE.length)).toEqual(SOURCE);
    expect(read.slice(SOURCE.length).every((byte) => byte === 0x2a)).toBe(true);
  },
});
