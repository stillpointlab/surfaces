// @vitest-environment jsdom
// The bytes editor suite over the sample editor, so the suite is proved apart
// from any real editor. jsdom has no server, so the sample is given a `fetch`
// whose requests wait for the url-preview suite's `load` and `fail` hooks, as a
// media element waits for its `load` event there.
import { afterEach, expect } from 'vitest';

import { describeBytesEditorContract, type BytesEditorContractOptions } from './bytes-editor';
import {
  defineSampleBytesEditor,
  type SampleBytesEditor,
  type SampleBytesEditorOptions,
} from './sample-bytes-editor';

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

/** A `fetch` whose requests wait for the hooks below. */
const held: NonNullable<SampleBytesEditorOptions['fetch']> = (_url, { signal }) =>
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
  });

defineSampleBytesEditor('sample-bytes-editor', { fetch: held });
// One that cannot save over its file and copies it as a PNG, as a GIF's editor
// would, run without an undo: the cases for a save it does not offer, and the
// skipped ones, run too.
defineSampleBytesEditor('sample-bytes-copier', {
  fetch: held,
  saves: () => ({ over: false, copy: '.png' }),
});

/** The newest request: the one the element is waiting on, if it is waiting. */
const newest = () => requests[requests.length - 1];

const frameOf = (el: SampleBytesEditor) => el.shadowRoot?.querySelector<HTMLElement>('.sample');

const press = (name: 'append' | 'undo') => (el: SampleBytesEditor) => {
  el.shadowRoot?.querySelector<HTMLButtonElement>(`button[name="${name}"]`)?.click();
};

const hooks = {
  src: '/files/sample.bin',
  name: 'sample.bin',
  load: () => newest()?.load(),
  fail: () => newest()?.fail(),
  hold: () => {
    const waiting = newest();
    return { load: () => waiting?.load(), fail: () => waiting?.fail() };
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
  reads: () => requests.length,
  readBytes: async (bytes: Blob) => {
    const read = [...new Uint8Array(await bytes.arrayBuffer())];
    expect(read.slice(0, SOURCE.length)).toEqual(SOURCE);
    expect(read.slice(SOURCE.length).every((byte) => byte === 0x2a)).toBe(true);
  },
} satisfies Omit<BytesEditorContractOptions<SampleBytesEditor>, 'saves'>;

describeBytesEditorContract<SampleBytesEditor>('sample-bytes-editor', {
  ...hooks,
  undo: press('undo'),
  saves: { over: true, copy: '.bin' },
});

describeBytesEditorContract<SampleBytesEditor>('sample-bytes-copier', {
  ...hooks,
  saves: { over: false, copy: '.png' },
});
