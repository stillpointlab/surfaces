// The worker's rule for a frame it may take, with the browser's decoder played
// by a fake: which frames a real one hands over differs by browser and by
// machine, and `work.browser.test.ts` can only meet the ones its own gives.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { byDecoder, decodeOffThread } from './decode';

const SIZE = { width: 120, height: 80 };
// jsdom's Blob has no `stream()`, which the decoder is handed; the fake reads nothing of it.
const FILE = Object.assign(new Blob(['a picture'], { type: 'image/jpeg' }), {
  stream: () => new ReadableStream<Uint8Array>(),
});

interface Fake {
  format?: string | null;
  supported?: boolean;
  width?: number;
  height?: number;
  fails?: 'construct' | 'decode' | 'bitmap';
}

/** Put a decoder and `createImageBitmap` on the global, and say what was done with them. */
function browser(fake: Fake | null) {
  const seen = { decoderClosed: 0, frameClosed: 0, bitmapsClosed: 0, fromFrame: 0, fromFile: 0 };
  const frame = {
    format: fake && 'format' in fake ? fake.format : 'BGRX',
    close: () => void (seen.frameClosed += 1),
  };
  if (fake) {
    class Decoder {
      static isTypeSupported = () => Promise.resolve(fake!.supported ?? true);
      constructor() {
        if (fake!.fails === 'construct') throw new Error('no decoder for this');
      }
      decode() {
        return fake!.fails === 'decode'
          ? Promise.reject(new Error('could not decode'))
          : Promise.resolve({ image: frame });
      }
      close() {
        seen.decoderClosed += 1;
      }
    }
    vi.stubGlobal('ImageDecoder', Decoder);
  }
  vi.stubGlobal('createImageBitmap', (source: unknown) => {
    if (source === frame) {
      seen.fromFrame += 1;
      if (fake?.fails === 'bitmap') return Promise.reject(new Error('no bitmap of this frame'));
      return Promise.resolve({
        from: 'frame',
        width: fake?.width ?? SIZE.width,
        height: fake?.height ?? SIZE.height,
        close: () => void (seen.bitmapsClosed += 1),
      });
    }
    seen.fromFile += 1;
    return Promise.resolve({ from: 'file', ...SIZE, close: () => undefined });
  });
  return seen;
}

const from = (bitmap: ImageBitmap | null) => (bitmap as { from?: string } | null)?.from ?? null;

afterEach(() => vi.unstubAllGlobals());

describe('the frame the worker takes from ImageDecoder', () => {
  it.each(['BGRX', 'RGBX'])('takes an RGB frame with no alpha (%s)', async (format) => {
    const seen = browser({ format });

    expect(from(await byDecoder(FILE, SIZE))).toBe('frame');
    expect(seen).toMatchObject({ frameClosed: 1, decoderClosed: 1, fromFile: 0 });
  });

  it.each(['BGRA', 'RGBA', 'I420A'])('leaves a frame with alpha (%s)', async (format) => {
    const seen = browser({ format });

    expect(await byDecoder(FILE, SIZE)).toBeNull();
    // Not even made into a bitmap; and both let go.
    expect(seen).toMatchObject({ fromFrame: 0, frameClosed: 1, decoderClosed: 1 });
  });

  it.each(['I420', 'I422', 'I444', 'NV12'])('leaves a YUV frame (%s)', async (format) => {
    const seen = browser({ format });

    expect(await byDecoder(FILE, SIZE)).toBeNull();
    expect(seen).toMatchObject({ fromFrame: 0, frameClosed: 1, decoderClosed: 1 });
  });

  it('leaves a frame of no format, and one of a format it does not know', async () => {
    browser({ format: null });
    expect(await byDecoder(FILE, SIZE)).toBeNull();
    browser({ format: 'RGBX16' });
    expect(await byDecoder(FILE, SIZE)).toBeNull();
  });

  it('leaves a picture that is not the size the editor read, and lets its bitmap go', async () => {
    const seen = browser({ width: 80, height: 120 });

    expect(await byDecoder(FILE, SIZE)).toBeNull();
    expect(seen).toMatchObject({ bitmapsClosed: 1, frameClosed: 1, decoderClosed: 1 });
  });

  it('leaves a type the decoder does not read, and a file with no type', async () => {
    const seen = browser({ supported: false });
    expect(await byDecoder(FILE, SIZE)).toBeNull();
    expect(await byDecoder(new Blob(['a picture']), SIZE)).toBeNull();
    expect(seen.fromFrame).toBe(0);
  });

  it.each(['construct', 'decode', 'bitmap'] as const)(
    'leaves a picture whose decode fails (%s)',
    async (fails) => {
      browser({ fails });

      expect(await byDecoder(FILE, SIZE)).toBeNull();
    }
  );

  it('answers nothing where the browser has no ImageDecoder', async () => {
    browser(null);

    expect(await byDecoder(FILE, SIZE)).toBeNull();
  });
});

describe('the worker’s decode', () => {
  it('is the frame where one is taken', async () => {
    const seen = browser({ format: 'BGRX' });

    expect(from(await decodeOffThread(FILE, SIZE))).toBe('frame');
    expect(seen.fromFile).toBe(0);
  });

  it.each([{ format: 'I420' }, { format: 'BGRA' }, { fails: 'decode' as const }, null])(
    'is the page’s decode of the file where none is (%o)',
    async (fake) => {
      const seen = browser(fake);

      expect(from(await decodeOffThread(FILE, SIZE))).toBe('file');
      expect(seen.fromFile).toBe(1);
    }
  );
});
