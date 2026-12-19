// The bytes editor contract on <image-editor>, in a browser, since it decodes and
// writes through a canvas: once over a PNG, which saves over and makes a copy,
// and once over a GIF, which makes a copy alone. The editor's reads are answered
// by the test (`./source` is stood in for), so the URL preview suite's hooks can
// say when the current source loads or fails; each answer is the real file.
import { describeBytesEditorContract } from '@stillpointlab/common-format/testing';
import { describe, expect, vi } from 'vitest';

import './index';

import type { ImageEditor } from './image-editor';
import type { SourceAnswer } from './source';

interface Request {
  url: string;
  answer: (outcome: 'load' | 'fail') => void;
}

const requests = vi.hoisted(() => [] as Request[]);
/** Every read the editor asked for, answered or not: the suite's `reads`. */
const reads = vi.hoisted(() => ({ count: 0 }));

vi.mock('./source', () => ({
  fetchSource: (url: string) =>
    new Promise<SourceAnswer>((resolve) => {
      reads.count += 1;
      requests.push({
        url,
        answer: (outcome) => {
          if (outcome === 'fail')
            resolve({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) });
          else void fetch(url).then(resolve);
        },
      });
    }),
}));

/** Answer every read waiting, as the outcome says. A read for a source let go is not heard. */
function answerAll(outcome: 'load' | 'fail'): void {
  for (const request of requests.splice(0)) request.answer(outcome);
}

const media = (name: string) => new URL(`../../dev/media/${name}`, import.meta.url).href;

const frame = (el: ImageEditor) => el.shadowRoot!.querySelector('.image-editor')!;
const button = (el: ImageEditor, name: string) =>
  el.shadowRoot!.querySelector<HTMLButtonElement>(`.image-editor__tool[name="${name}"]`)!;

async function isPng(bytes: Blob): Promise<void> {
  expect(bytes.type).toBe('image/png');
  const head = new Uint8Array(await bytes.slice(0, 8).arrayBuffer());
  expect([...head]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
}

const common = {
  load: () => answerAll('load'),
  fail: () => answerAll('fail'),
  hold: () => {
    const request = requests.pop();
    return {
      load: () => request?.answer('load'),
      fail: () => request?.answer('fail'),
    };
  },
  shows: (el: ImageEditor, _src: string, name: string) => {
    expect(frame(el).getAttribute('aria-label')).toBe(name);
  },
  empty: (el: ImageEditor) => {
    expect(frame(el).hasAttribute('aria-label')).toBe(false);
    expect(el.shadowRoot!.querySelector<HTMLElement>('.image-editor__picture')!.hidden).toBe(true);
  },
  edit: (el: ImageEditor) => button(el, 'turn-right').click(),
  undo: (el: ImageEditor) => button(el, 'undo').click(),
  readBytes: isPng,
  reads: () => reads.count,
};

describe('a PNG: saved over, and copied', () => {
  describeBytesEditorContract<ImageEditor>('image-editor', {
    ...common,
    src: media('quarters.png'),
    name: 'quarters.png',
    saves: { over: true, copy: '.png' },
  });
});

describe('a GIF: copied alone, as a PNG', () => {
  describeBytesEditorContract<ImageEditor>('image-editor', {
    ...common,
    src: media('quarters.gif'),
    name: 'quarters.gif',
    saves: { over: false, copy: '.png' },
  });
});
