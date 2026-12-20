// The format's worker, started for real: a save's full-size work is done in it
// and comes back as the page's own work would, its rejections in the same
// words; and a page whose worker's file is missing still saves.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { byDecoder } from '../worker/decode';
import { startWorker } from '../worker/start';

import { PNG } from './kinds';
import { written } from './picture';
import { flip, identity, turn } from './transform';
import { words } from './words';
import { resetWork, workFull } from './work';

import type { WorkMessage } from '../worker/protocol';

const media = (name: string) => new URL(`../../dev/media/${name}`, import.meta.url).href;

const file = async (name: string): Promise<Blob> => (await fetch(media(name))).blob();

/** The four-quarter picture: red, green / blue, white; 120 × 80. */
const quarters = () => file('quarters.png');

/**
 * Every picture the editor opens, by the kinds and the cases that decode
 * differently: an orientation tag of each sort, 16 bits a channel, a clear
 * part, lossless and lossy, and the first frame of one that moves.
 */
const PICTURES = [
  'quarters.png',
  'quarters-16.png',
  'quarters.jpg',
  'quarters-bare.jpg',
  'quarters-at-1-ii.jpg',
  'quarters-at-1-mm.jpg',
  'quarters-at-3.jpg',
  'quarters-at-5.jpg',
  'quarters-at-6.jpg',
  'quarters.webp',
  'quarters-lossless.webp',
  'quarters.gif',
  'quarters.avif',
  'moving.gif',
  'moving.png',
  'moving.webp',
  // Colour sampled at half size each way, where decoders differ in how they fill it in.
  'noise.jpg',
  'noise-progressive.jpg',
  // A colour profile that is not sRGB (Adobe RGB).
  'profile.jpg',
];

/** Pictures with a clear part, lossy and lossless: their frames have an alpha channel. */
const CLEAR = ['alpha.webp', 'half-clear.png'];

async function pixelsOf(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, 0, 0);
  const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  bitmap.close();
  return { width, height, data };
}

async function pixelsOfBitmap(bitmap: ImageBitmap) {
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, 0, 0);
  const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  bitmap.close();
  return { width, height, data };
}

/** Where two pictures first differ, as words a failure can show; `null` where they do not. */
function firstDifference(a: Uint8ClampedArray, b: Uint8ClampedArray): string | null {
  if (a.length !== b.length) return `${a.length} bytes against ${b.length}`;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) {
      const pixel = (i - (i % 4)) / 4;
      return `pixel ${pixel}: ${a.subarray(pixel * 4, pixel * 4 + 4).join()} against ${b.subarray(pixel * 4, pixel * 4 + 4).join()}`;
    }
  }
  return null;
}

/** The real starter, with every worker's messages kept. */
function watched() {
  const heard: WorkMessage[] = [];
  const workers: Worker[] = [];
  const start = () => {
    const worker = startWorker();
    worker.addEventListener('message', (event: MessageEvent<WorkMessage>) => {
      heard.push(event.data);
    });
    workers.push(worker);
    return worker;
  };
  return { start, heard, workers };
}

describe('the image worker', () => {
  beforeEach(() => resetWork());
  afterEach(() => resetWork());

  it('works a save: it says hello, answers the file, and the file is the page’s own work', async () => {
    const source = await quarters();
    const t = turn(identity(120, 80), 'right');
    const { start, heard, workers } = watched();

    const fromWorker = await workFull(source, t, PNG, start);

    expect(workers).toHaveLength(1);
    expect(heard[0]).toEqual({ hello: true });
    expect(heard[1]).toMatchObject({ ok: true });
    expect(fromWorker.type).toBe('image/png');

    const inPage = await pixelsOf(await written(source, t, PNG));
    const inWorker = await pixelsOf(fromWorker);
    expect([inWorker.width, inWorker.height]).toEqual([80, 120]);
    expect([inWorker.width, inWorker.height]).toEqual([inPage.width, inPage.height]);
    expect(inWorker.data).toEqual(inPage.data);
  });

  it('rejects in the page’s words when the work cannot be done', async () => {
    const source = await quarters();
    // A transform read from another picture: the source is not the size it says.
    const t = identity(100, 100);
    const { start, heard } = watched();

    await expect(workFull(source, t, PNG, start)).rejects.toThrow(words.sourceChanged);
    expect(heard[1]).toEqual({ ok: false, message: words.sourceChanged });
  });

  it('a page whose worker’s file is missing still saves, in the page', async () => {
    const source = await quarters();
    const t = identity(120, 80);
    let started = 0;
    const start = () => {
      started += 1;
      return new Worker(new URL('/no-such-worker.js', location.href), { type: 'module' });
    };

    const first = await pixelsOf(await workFull(source, t, PNG, start));
    const second = await pixelsOf(await workFull(source, t, PNG, start));

    expect([first.width, first.height]).toEqual([120, 80]);
    expect(second.data).toEqual(first.data);
    // The second save does not wait on a worker that will not come.
    expect(started).toBe(1);
  });
});

describe('the worker’s decode, held to the page’s', () => {
  beforeEach(() => resetWork());
  afterEach(() => resetWork());

  // Which frames a browser hands over differs by machine (Chromium gives a JPEG as RGB on
  // one and as YUV on another), so a picture left to the page's decode is not a failure:
  // what must hold is that a frame the worker takes is the page's picture.
  it.each(PICTURES)('%s: a frame the worker takes is the page’s pixels', async (name) => {
    const source = await file(name);
    const page = await createImageBitmap(source);
    const size = { width: page.width, height: page.height };
    const expected = await pixelsOfBitmap(page);

    const decoded = await byDecoder(source, size);

    if (decoded) {
      const got = await pixelsOfBitmap(decoded);
      expect([got.width, got.height]).toEqual([expected.width, expected.height]);
      expect(firstDifference(got.data, expected.data)).toBeNull();
    }
  });

  it('a PNG with no clear part is decoded by ImageDecoder, so the check above is not empty', async () => {
    const source = await quarters();
    const decoded = await byDecoder(source, { width: 120, height: 80 });

    expect(decoded).not.toBeNull();
    decoded?.close();
  });

  it.each(CLEAR)('%s: a picture with a clear part is left to the page’s decode', async (name) => {
    const source = await file(name);
    const page = await createImageBitmap(source);
    const size = { width: page.width, height: page.height };
    page.close();

    expect(await byDecoder(source, size)).toBeNull();
  });

  it.each([...PICTURES, ...CLEAR])(
    '%s: a save worked in the worker is the save worked in the page',
    async (name) => {
      const source = await file(name);
      const page = await createImageBitmap(source);
      // A flip across: every pixel moved, none blended.
      const t = flip(identity(page.width, page.height), 'across');
      page.close();
      const { start, heard } = watched();

      const inWorker = await pixelsOf(await workFull(source, t, PNG, start));

      expect(heard[1]).toMatchObject({ ok: true });
      const inPage = await pixelsOf(await written(source, t, PNG));
      expect([inWorker.width, inWorker.height]).toEqual([inPage.width, inPage.height]);
      expect(firstDifference(inWorker.data, inPage.data)).toBeNull();
    }
  );

  it('a picture that is not the size the editor read is decoded as the page decodes it', async () => {
    const source = await quarters();
    expect(await byDecoder(source, { width: 80, height: 120 })).toBeNull();
  });

  it('a type no decoder reads, and a file with no type, are left to the page’s decode', async () => {
    const source = await quarters();
    const size = { width: 120, height: 80 };
    expect(await byDecoder(new Blob([source], { type: 'image/x-no-such' }), size)).toBeNull();
    expect(await byDecoder(new Blob([source]), size)).toBeNull();
  });
});
