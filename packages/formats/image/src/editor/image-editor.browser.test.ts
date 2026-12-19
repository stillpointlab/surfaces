// What needs a canvas, on the four-quarter picture (red, green / blue, white;
// 120 × 80): a crop, each flip and each turn give the expected corners with no
// blended pixel; a resize gives the size asked; each kept kind is written as
// itself; a lossless WebP comes back bit for bit; a 16-bit PNG and a GIF offer a
// copy alone and write a PNG; a moving picture offers nothing; a picture over the
// bound, by its header or as decoded, is refused; an encoder's wrong answer
// rejects. Each test waits for the element's ready signal, never a time.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { readHeader } from '../shared/headers';

import { FIRST_BYTES, JPEG, MAX_BYTES, WEBP_LOSSY, type Writing } from './kinds';
import { canvasWorks, encode } from './picture';
import { resize } from './transform';
import { words } from './words';

import './index';

import type { Edits } from './edits';
import type { ImageEditor } from './image-editor';

const media = (name: string) => new URL(`../../dev/media/${name}`, import.meta.url).href;

const RED = [255, 0, 0, 255];
const GREEN = [0, 255, 0, 255];
const BLUE = [0, 0, 255, 255];
const WHITE = [255, 255, 255, 255];
const PURE = [RED, GREEN, BLUE, WHITE].map((colour) => colour.join());

afterEach(() => document.body.replaceChildren());

async function opened(src: string, name = src.slice(src.lastIndexOf('/') + 1)) {
  const el = document.createElement('image-editor') as ImageEditor;
  el.style.width = '640px';
  el.style.height = '480px';
  document.body.append(el);
  el.setSource(src, name);
  await el.whenReady();
  return el;
}

const $ = <T extends HTMLElement = HTMLElement>(el: ImageEditor, selector: string) =>
  el.shadowRoot!.querySelector<T>(selector)!;
const tool = (el: ImageEditor, name: string) =>
  $<HTMLButtonElement>(el, `.image-editor__tool[name="${name}"]`);
const field = (el: ImageEditor, form: string, name: string) =>
  $<HTMLInputElement>(el, `form[name="${form}"] input[name="${name}"]`);
const statusOf = (el: ImageEditor) => $(el, '.image-editor__stage > .spl-status')?.textContent;

/** Type into a field as a person does: its value, then the `input` the form hears. */
function type(input: HTMLInputElement, value: number): void {
  input.value = String(value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

async function pixelsOf(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, 0, 0);
  const { data, width, height } = context.getImageData(0, 0, bitmap.width, bitmap.height);
  bitmap.close();
  const at = (x: number, y: number) => [
    ...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 4),
  ];
  return { width, height, data, at };
}

/** The four corners, top left, top right, bottom left, bottom right; and that no pixel is blended. */
async function corners(blob: Blob) {
  const picture = await pixelsOf(blob);
  const { width, height, at } = picture;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const pixel = at(x, y).join();
      if (!PURE.includes(pixel)) throw new Error(`a blended pixel at ${x}, ${y}: ${pixel}`);
    }
  }
  return {
    size: [width, height],
    corners: [at(0, 0), at(width - 1, 0), at(0, height - 1), at(width - 1, height - 1)],
  };
}

/**
 * A GIF89a of red alone, its screen `screen` and its one frame `frame`, at 0, 0.
 * Its picture has a clear code before every two pixels, so each code is 3 bits
 * and no table is built. The first `pixels` are coded, all of them by default;
 * fewer leave the rest of the frame out, as a file cut short does.
 */
function redGif(screen: [number, number], frame: [number, number], pixels = frame[0] * frame[1]) {
  const u16 = (n: number) => [n & 0xff, n >> 8];
  const CLEAR = 4;
  const END = 5;
  const codes: number[] = [];
  for (let left = pixels; left > 0; left -= 2) codes.push(CLEAR, ...(left > 1 ? [0, 0] : [0]));
  codes.push(END);
  // The codes, 3 bits each, the first in the lowest bits of the first byte.
  const data = new Uint8Array(Math.ceil((codes.length * 3) / 8));
  codes.forEach((code, index) => {
    for (let bit = 0; bit < 3; bit += 1) {
      if (code & (1 << bit)) data[(index * 3 + bit) >> 3] |= 1 << ((index * 3 + bit) & 7);
    }
  });
  const blocks: number[] = [];
  for (let at = 0; at < data.length; at += 255) {
    const block = data.subarray(at, at + 255);
    blocks.push(block.length, ...block);
  }
  return new Blob(
    [
      new Uint8Array([
        ...[...'GIF89a'].map((c) => c.charCodeAt(0)),
        ...u16(screen[0]),
        ...u16(screen[1]),
        // A global colour table of two colours: red, and black.
        0x80,
        0,
        0,
        255,
        0,
        0,
        0,
        0,
        0,
        0x2c,
        ...u16(0),
        ...u16(0),
        ...u16(frame[0]),
        ...u16(frame[1]),
        0,
        // The codes' smallest size: 2 bits, so a code is 3.
        2,
        ...blocks,
        0,
        0x3b,
      ]),
    ],
    { type: 'image/gif' }
  );
}

describe('crop, flip and turn are exact moves of pixels', () => {
  it.each([
    ['flip across', ['flip-across'], [120, 80], [GREEN, RED, WHITE, BLUE]],
    ['flip down', ['flip-down'], [120, 80], [BLUE, WHITE, RED, GREEN]],
    ['turn right', ['turn-right'], [80, 120], [BLUE, RED, WHITE, GREEN]],
    ['turn left', ['turn-left'], [80, 120], [GREEN, WHITE, RED, BLUE]],
    ['a half turn', ['turn-right', 'turn-right'], [120, 80], [WHITE, BLUE, GREEN, RED]],
    [
      'turn right, then flip across',
      ['turn-right', 'flip-across'],
      [80, 120],
      [RED, BLUE, GREEN, WHITE],
    ],
  ])('%s', async (_, steps, size, expected) => {
    const el = await opened(media('quarters.png'));
    for (const step of steps) tool(el, step).click();
    const { bytes } = await el.getBytes('over');
    expect(await corners(bytes)).toEqual({ size, corners: expected });
  });

  it('a crop by its number fields, applied: the box, at its size', async () => {
    const el = await opened(media('quarters.png'));
    tool(el, 'crop').click();
    expect($(el, 'form[name="crop"]').hidden).toBe(false);
    expect([...['x', 'y', 'width', 'height'].map((name) => field(el, 'crop', name).value)]).toEqual(
      ['0', '0', '120', '80']
    );
    type(field(el, 'crop', 'x'), 30);
    type(field(el, 'crop', 'y'), 20);
    type(field(el, 'crop', 'width'), 60);
    type(field(el, 'crop', 'height'), 40);
    // Nothing changes until Apply.
    expect($(el, '.image-editor__size').textContent).toBe('120 × 80');
    $<HTMLButtonElement>(el, 'form[name="crop"] button[name="apply"]').click();
    expect($(el, '.image-editor__size').textContent).toBe('60 × 40');
    const { bytes } = await el.getBytes('over');
    expect(await corners(bytes)).toEqual({ size: [60, 40], corners: [RED, GREEN, BLUE, WHITE] });
  });

  it('a crop field past the picture is kept inside it, and Apply is not held back by the browser', async () => {
    const el = await opened(media('quarters.png'));
    tool(el, 'crop').click();
    type(field(el, 'crop', 'width'), 0);
    type(field(el, 'crop', 'height'), 500);
    $<HTMLButtonElement>(el, 'form[name="crop"] button[name="apply"]').click();
    expect($(el, '.image-editor__size').textContent).toBe('1 × 80');
  });

  it('a crop box dragged by a corner, and Cancel and Escape put it away with nothing changed', async () => {
    const el = await opened(media('quarters.png'));
    tool(el, 'crop').click();
    const handle = $(el, '.image-editor__handle--se');
    const scale = 120 / $(el, '.image-editor__canvas').getBoundingClientRect().width;
    const from = handle.getBoundingClientRect();
    const pointer = (kind: string, dx: number) =>
      handle.dispatchEvent(
        new PointerEvent(kind, {
          bubbles: true,
          composed: true,
          pointerId: 7,
          button: 0,
          clientX: from.left + 6 + dx,
          clientY: from.top + 6,
        })
      );
    pointer('pointerdown', 0);
    pointer('pointermove', -60 / scale);
    pointer('pointerup', -60 / scale);
    expect(field(el, 'crop', 'width').value).toBe('60');
    expect(field(el, 'crop', 'height').value).toBe('80');

    $<HTMLButtonElement>(el, 'form[name="crop"] button[name="cancel"]').click();
    expect($(el, 'form[name="crop"]').hidden).toBe(true);
    expect($(el, '.image-editor__size').textContent).toBe('120 × 80');

    tool(el, 'crop').click();
    field(el, 'crop', 'width').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true })
    );
    expect($(el, 'form[name="crop"]').hidden).toBe(true);
    expect(el.shadowRoot!.activeElement, 'the focus is back on Crop').toBe(tool(el, 'crop'));
    expect(tool(el, 'undo').disabled).toBe(true);
  });
});

describe('resize', () => {
  const resizeTo = async (el: ImageEditor, width: number, height: number | null) => {
    tool(el, 'resize').click();
    type(field(el, 'resize', 'width'), width);
    if (height !== null) {
      field(el, 'resize', 'keep').checked = false;
      type(field(el, 'resize', 'height'), height);
    }
    $<HTMLButtonElement>(el, 'form[name="resize"] button[name="apply"]').click();
  };

  it('gives the size asked, smaller or larger, its proportions kept unless unlocked', async () => {
    const el = await opened(media('quarters.png'));
    await resizeTo(el, 60, null);
    expect((await pixelsOf((await el.getBytes('over')).bytes)).width).toBe(60);
    expect((await pixelsOf((await el.getBytes('over')).bytes)).height).toBe(40);
    await resizeTo(el, 300, 50);
    const larger = await pixelsOf((await el.getBytes('over')).bytes);
    expect([larger.width, larger.height]).toEqual([300, 50]);
  });

  it('refuses a size past the bound, in words, and changes nothing', async () => {
    const el = await opened(media('quarters.png'));
    await resizeTo(el, 20_000, 20_000);
    expect($(el, '.image-editor__problem').textContent).toBe(words.overBound('PNG', 65_535));
    expect($(el, 'form[name="resize"]').hidden).toBe(false);
    expect($(el, '.image-editor__size').textContent).toBe('120 × 80');
  });

  it.each([
    ['quarters.webp', 'WebP', 16_383, [16_384, 2]],
    ['quarters-lossless.webp', 'WebP', 16_383, [2, 16_384]],
    ['quarters.jpg', 'JPEG', 65_500, [65_501, 2]],
  ])(
    '%s: refuses a side past the longest its type is written with, in words',
    async (file, name, longest, [width, height]) => {
      const el = await opened(media(file));
      await resizeTo(el, width, height);
      expect($(el, '.image-editor__problem').textContent).toBe(words.overBound(name, longest));
      expect($(el, 'form[name="resize"]').hidden).toBe(false);
      expect($(el, '.image-editor__size').textContent).toBe('120 × 80');
    }
  );

  it('a WebP at its longest side is written at the size asked', async () => {
    const el = await opened(media('quarters.webp'));
    await resizeTo(el, 16_383, 2);
    expect($(el, '.image-editor__size').textContent).toBe('16,383 × 2');
    const { bytes } = await el.getBytes('over');
    const header = readHeader(new Uint8Array(await bytes.slice(0, 64).arrayBuffer()));
    expect(header).toMatchObject({ kind: 'webp', width: 16_383, height: 2 });
  });

  it.each([
    ['empty', ''],
    ['0', '0'],
    ['a fraction', '12.5'],
  ])('refuses a field that holds no whole number (%s), in its own words', async (_, value) => {
    const el = await opened(media('quarters.png'));
    tool(el, 'resize').click();
    field(el, 'resize', 'keep').checked = false;
    field(el, 'resize', 'width').value = value;
    $<HTMLButtonElement>(el, 'form[name="resize"] button[name="apply"]').click();
    expect($(el, '.image-editor__problem').textContent).toBe(words.notWhole);
    expect($(el, 'form[name="resize"]').hidden).toBe(false);
    expect($(el, '.image-editor__size').textContent).toBe('120 × 80');
  });
});

describe('each kind written as itself', () => {
  it.each([
    // A JPEG turned alone keeps its own bytes, and the tag turns it: its stored size is the unturned one.
    ['quarters.jpg', 'image/jpeg', { kind: 'jpeg', width: 120, height: 80 }],
    ['quarters.png', 'image/png', { kind: 'png', bitDepth: 8, width: 80, height: 120 }],
    ['quarters.webp', 'image/webp', { kind: 'webp', lossless: false, width: 80, height: 120 }],
    [
      'quarters-lossless.webp',
      'image/webp',
      { kind: 'webp', lossless: true, width: 80, height: 120 },
    ],
  ])('%s, turned, is written as %s, of its own kind', async (file, type, kind) => {
    const el = await opened(media(file));
    expect(el.getSaves().over).toBe(true);
    tool(el, 'turn-right').click();
    const { bytes } = await el.getBytes('over');
    expect(bytes.type).toBe(type);
    // Read from the bytes written: Chromium writes a WebP with its colour profile, in a VP8X file.
    const header = readHeader(new Uint8Array(await bytes.arrayBuffer()));
    expect(header).toMatchObject(kind);
    expect((await pixelsOf(bytes)).width).toBe(80);
  });

  it('a lossless WebP comes back bit for bit', async () => {
    const source = await pixelsOf(await (await fetch(media('quarters-lossless.webp'))).blob());
    const el = await opened(media('quarters-lossless.webp'));
    tool(el, 'flip-across').click();
    const written = await pixelsOf((await el.getBytes('over')).bytes);
    for (let y = 0; y < 80; y += 1) {
      for (let x = 0; x < 120; x += 1) {
        expect(written.at(x, y), `${x}, ${y}`).toEqual(source.at(119 - x, y));
      }
    }
  });

  it('a file with no edit is saved as its own bytes', async () => {
    const file = new Uint8Array(await (await fetch(media('quarters.jpg'))).arrayBuffer());
    const el = await opened(media('quarters.jpg'));
    tool(el, 'turn-right').click();
    tool(el, 'turn-left').click();
    const { bytes } = await el.getBytes('copy');
    expect(new Uint8Array(await bytes.arrayBuffer())).toEqual(file);
  });
});

describe('a copy alone', () => {
  it.each([
    ['quarters-16.png', words.sixteenBits],
    ['quarters.gif', words.notWritten('gif')],
  ])('%s offers a copy alone, says why, and writes a PNG', async (file, note) => {
    const el = await opened(media(file));
    expect(el.getSaves()).toEqual({ over: false, copy: '.png' });
    expect($(el, '.image-editor__note').textContent).toBe(note);
    await expect(el.getBytes('over')).rejects.toThrow(words.noSaveOver);
    tool(el, 'flip-down').click();
    const { bytes } = await el.getBytes('copy');
    expect(bytes.type).toBe('image/png');
    expect(await corners(bytes)).toEqual({
      size: [120, 80],
      corners: [BLUE, WHITE, RED, GREEN],
    });
  });
});

describe('a browser that cannot write the file’s kind', () => {
  /** Safari's answer where a WebP is asked for: a PNG, with no error. */
  function writesNoWebp() {
    const write = OffscreenCanvas.prototype.convertToBlob;
    return vi.spyOn(OffscreenCanvas.prototype, 'convertToBlob').mockImplementation(function (
      this: OffscreenCanvas,
      options?: ImageEncodeOptions
    ) {
      const type = options?.type === 'image/webp' ? 'image/png' : options?.type;
      return write.call(this, { ...options, type });
    });
  }

  it.each(['quarters.webp', 'quarters-lossless.webp'])(
    '%s offers a copy alone, says why when it opens, and writes a PNG',
    async (file) => {
      const spy = writesNoWebp();
      try {
        const el = await opened(media(file));
        expect(el.getSaves()).toEqual({ over: false, copy: '.png' });
        expect($(el, '.image-editor__note').textContent).toBe(words.notWrittenHere('webp'));
        await expect(el.getBytes('over')).rejects.toThrow(words.noSaveOver);
        tool(el, 'flip-down').click();
        const { bytes } = await el.getBytes('copy');
        expect(bytes.type).toBe('image/png');
        expect((await pixelsOf(bytes)).width).toBe(120);
      } finally {
        spy.mockRestore();
      }
    }
  );

  it('a JPEG and a PNG are saved over as before', async () => {
    const spy = writesNoWebp();
    try {
      for (const file of ['quarters.jpg', 'quarters.png']) {
        const el = await opened(media(file));
        expect(el.getSaves().over, file).toBe(true);
        expect($(el, '.image-editor__note').hidden, file).toBe(true);
      }
    } finally {
      spy.mockRestore();
    }
  });

  it('a WebP is saved over where the browser writes one', async () => {
    const el = await opened(media('quarters.webp'));
    expect(el.getSaves()).toEqual({ over: true, copy: '.webp' });
    expect($(el, '.image-editor__note').hidden).toBe(true);
  });
});

describe('a picture that moves, in a browser with no ImageDecoder', () => {
  it.each([
    ['moving.gif', words.moving('gif', 3)],
    ['moving.png', words.moving('png', 3)],
    ['moving.webp', words.moving('webp', 3)],
  ])('%s offers nothing and no tool, its frames counted from its bytes', async (file, message) => {
    vi.stubGlobal('ImageDecoder', undefined);
    try {
      const el = await opened(media(file));
      expect(el.getSaves()).toEqual({ over: false, copy: null });
      expect(statusOf(el)).toBe(message);
      expect($(el, '.image-editor__toolbar').hidden).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('nothing to save', () => {
  it.each([
    ['moving.gif', words.moving('gif', 3)],
    ['moving.png', words.moving('png', 3)],
    ['moving.webp', words.moving('webp', 3)],
    ['square.svg', words.svg],
  ])('%s offers nothing, says why, and shows no tool', async (file, message) => {
    const el = await opened(media(file));
    expect(el.getSaves()).toEqual({ over: false, copy: null });
    expect(statusOf(el)).toBe(message);
    expect($(el, '.image-editor__toolbar').hidden).toBe(true);
  });

  it('a picture over the bound is refused from its header, with its size', async () => {
    const header = new Uint8Array(await (await fetch(media('quarters.png'))).arrayBuffer());
    new DataView(header.buffer).setUint32(16, 20_000);
    new DataView(header.buffer).setUint32(20, 10_000);
    const url = URL.createObjectURL(new Blob([header.subarray(0, 33)]));
    const el = await opened(url, 'huge.png');
    expect(statusOf(el)).toBe(words.tooLarge(20_000, 10_000));
    expect(statusOf(el)).toContain('20,000 × 10,000 pixels, 200 megapixels');
    expect(el.getSaves()).toEqual({ over: false, copy: null });
    URL.revokeObjectURL(url);
  });

  it('a GIF whose frame is larger than its screen opens at the frame’s size', async () => {
    const url = URL.createObjectURL(redGif([40, 30], [120, 80]));
    const el = await opened(url, 'frame.gif');
    expect($(el, '.image-editor__size').textContent).toBe(words.size(120, 80));
    expect(el.getSaves()).toEqual({ over: false, copy: '.png' });
    const copy = await pixelsOf((await el.getBytes('copy')).bytes);
    expect([copy.width, copy.height]).toEqual([120, 80]);
    expect([copy.at(0, 0), copy.at(119, 79)]).toEqual([RED, RED]);
    URL.revokeObjectURL(url);
  });

  it('a GIF over the bound by its frame, not its screen, is refused with the frame’s size', async () => {
    const url = URL.createObjectURL(redGif([100, 100], [12_000, 12_000], 2));
    const el = await opened(url, 'bomb.gif');
    expect(statusOf(el)).toBe(words.tooLarge(12_000, 12_000));
    expect(el.getSaves()).toEqual({ over: false, copy: null });
    expect($(el, '.image-editor__toolbar').hidden).toBe(true);
    URL.revokeObjectURL(url);
  });

  it('a picture that decodes over the bound is refused, whatever its header said, and let go', async () => {
    // The browser's answer for a header that says less than it decodes, of a kind nobody has found.
    const close = vi.fn();
    const decoded = { width: 20_000, height: 10_000, close } as unknown as ImageBitmap;
    const decode = vi.spyOn(globalThis, 'createImageBitmap').mockResolvedValueOnce(decoded);
    try {
      const el = await opened(media('quarters.png'));
      expect(decode).toHaveBeenCalledTimes(1);
      expect(close).toHaveBeenCalledTimes(1);
      expect(statusOf(el)).toBe(words.tooLarge(20_000, 10_000));
      expect(el.getSaves()).toEqual({ over: false, copy: null });
      expect($(el, '.image-editor__toolbar').hidden).toBe(true);
    } finally {
      decode.mockRestore();
    }
  });

  describe('a file past the byte limit, or refused by its first bytes, is not read whole', () => {
    /** A body that gives `chunk` each time it is asked, with no end, and counts what it gave. */
    function endless(chunk: Uint8Array) {
      const seen = { pulled: 0, cancelled: false };
      const body = new ReadableStream<Uint8Array>(
        {
          pull(controller) {
            seen.pulled += 1;
            controller.enqueue(chunk);
          },
          cancel() {
            seen.cancelled = true;
          },
        },
        { highWaterMark: 0 }
      );
      return { body, seen };
    }

    it('a length past 512 MiB: refused in words with its size, and nothing read', async () => {
      const { body, seen } = endless(new Uint8Array(64 * 1024));
      const length = 600 * 1024 * 1024;
      const answer = new Response(body, { headers: { 'content-length': String(length) } });
      const read = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(answer);
      try {
        const el = await opened('/big.png', 'big.png');
        expect(statusOf(el)).toBe(words.tooLong(length, MAX_BYTES));
        expect(statusOf(el)).toContain('600 MiB');
        expect(seen).toEqual({ pulled: 0, cancelled: true });
        expect(el.getSaves()).toEqual({ over: false, copy: null });
      } finally {
        read.mockRestore();
      }
    });

    it('first bytes of no kind, with no length and no end: refused after them', async () => {
      const { body, seen } = endless(new Uint8Array(16 * 1024).fill(0x41));
      const read = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(body));
      try {
        const el = await opened('/noise.png', 'noise.png');
        expect(statusOf(el)).toBe(words.unreadable);
        expect(seen.cancelled).toBe(true);
        expect(seen.pulled * 16 * 1024).toBeLessThanOrEqual(FIRST_BYTES + 32 * 1024);
      } finally {
        read.mockRestore();
      }
    });
  });

  it('a file that is not a picture, and one that is missing, each say so', async () => {
    const url = URL.createObjectURL(new Blob(['not a picture']));
    expect(statusOf(await opened(url, 'notes.png'))).toBe(words.unreadable);
    URL.revokeObjectURL(url);
    expect(statusOf(await opened(media('no-such-picture.png')))).toBe(words.failed);
  });
});

describe('writing', () => {
  const asked = (type: string): Writing => ({
    name: type.slice(6).toUpperCase(),
    type: type as Writing['type'],
    quality: 0.92,
    ending: `.${type.slice(6)}`,
    longest: 65_535,
  });

  it('rejects an answer of another type than asked: a browser writes PNG for a type it cannot', async () => {
    const canvas = new OffscreenCanvas(4, 4);
    canvas.getContext('2d')!.fillRect(0, 0, 4, 4);
    await expect(encode(canvas, asked('image/gif'))).rejects.toThrow(
      words.wroteOther('GIF', 'image/png')
    );
    expect((await encode(canvas, asked('image/png'))).type).toBe('image/png');
  });

  it('rejects an encoder that answers nothing, or no bytes', async () => {
    const nothing = { convertToBlob: async () => null } as unknown as OffscreenCanvas;
    await expect(encode(nothing, asked('image/png'))).rejects.toThrow(words.wroteNothing('PNG'));
    const empty = { convertToBlob: async () => new Blob([], { type: 'image/png' }) };
    await expect(encode(empty as unknown as OffscreenCanvas, asked('image/png'))).rejects.toThrow(
      words.wroteNothing('PNG')
    );
  });

  // Chromium's encoders, which the browser run uses, cut these with no error.
  it.each<[string, number, number, number, Writing]>([
    ['WebP', 16_384, 2, 16_383, WEBP_LOSSY],
    ['JPEG', 65_501, 2, 65_500, JPEG],
  ])(
    'rejects a picture the encoder cut: a %s of %i × %i written %i wide',
    async (_, width, height, cut, writing) => {
      const canvas = new OffscreenCanvas(width, height);
      canvas.getContext('2d')!.fillRect(0, 0, width, height);
      await expect(encode(canvas, writing)).rejects.toThrow(
        words.wroteSize(writing.name, width, height, cut, height)
      );
    }
  );

  it('a save the encoder cut rejects, over and as a copy, and nothing is answered', async () => {
    const el = await opened(media('quarters.webp'));
    const dirty: boolean[] = [];
    el.addEventListener('dirty-change', (event) =>
      dirty.push((event as CustomEvent<{ dirty: boolean }>).detail.dirty)
    );
    // Past the resize's own check, as a transform given to the element's history.
    const edits = (el as unknown as { edits: Edits }).edits;
    edits.push(resize(edits.current, 16_384, 2));
    const cut = words.wroteSize('WebP', 16_384, 2, 16_383, 2);
    await expect(el.getBytes('over')).rejects.toThrow(cut);
    await expect(el.getBytes('copy')).rejects.toThrow(cut);
    expect(dirty).toEqual([]);
    expect(el.getSaves()).toEqual({ over: true, copy: '.webp' });
  });

  it('knows a canvas over the browser’s limit before drawing on it', () => {
    expect(canvasWorks(100, 100)).toBe(true);
    expect(canvasWorks(70_000, 2)).toBe(false);
  });
});

describe('a save that lands after an edit or an undo', () => {
  const dirtyChanges = (el: ImageEditor) => {
    const values: boolean[] = [];
    el.addEventListener('dirty-change', (event) =>
      values.push((event as CustomEvent<{ dirty: boolean }>).detail.dirty)
    );
    return values;
  };

  it('an undo back to the picture as given, while the save is on its way: unsaved once it lands', async () => {
    const el = await opened(media('quarters.png'));
    const dirty = dirtyChanges(el);
    tool(el, 'flip-across').click();
    const sent = await el.getBytes('over');
    expect((await corners(sent.bytes)).corners).toEqual([GREEN, RED, WHITE, BLUE]);
    tool(el, 'undo').click();
    expect(dirty).toEqual([true, false]);

    el.markSaved(sent.edit);
    expect(dirty, 'the file holds the flip').toEqual([true, false, true]);

    // Saved again: the picture as given, and clean.
    const again = await el.getBytes('over');
    expect((await corners(again.bytes)).corners).toEqual([RED, GREEN, BLUE, WHITE]);
    el.markSaved(again.edit);
    expect(dirty).toEqual([true, false, true, false]);
  });

  it('an edit made while the save is on its way stays unsaved, and its undo is clean', async () => {
    const el = await opened(media('quarters.png'));
    const dirty = dirtyChanges(el);
    tool(el, 'flip-across').click();
    const sent = await el.getBytes('over');
    tool(el, 'turn-right').click();
    el.markSaved(sent.edit);
    expect(dirty).toEqual([true]);
    tool(el, 'undo').click();
    expect(dirty).toEqual([true, false]);
    // And an undo past the save is unsaved again.
    tool(el, 'undo').click();
    expect(dirty).toEqual([true, false, true]);
  });

  it('a count it never answered for a save over changes nothing', async () => {
    const el = await opened(media('quarters.png'));
    const dirty = dirtyChanges(el);
    tool(el, 'flip-across').click();
    const copy = await el.getBytes('copy');
    el.markSaved(copy.edit);
    el.markSaved(copy.edit + 1);
    el.markSaved(-1);
    expect(dirty, 'a copy is another file').toEqual([true]);

    const before = await el.getBytes('over');
    el.setSource(media('quarters.png'), 'quarters.png');
    await el.whenReady();
    tool(el, 'flip-across').click();
    el.markSaved(before.edit);
    expect(dirty, 'a count of the source before').toEqual([true, false, true]);
  });

  it('keeps the latest answers alone', async () => {
    const el = await opened(media('quarters.png'));
    // Flipped and flipped back, ten times: each even count answered the flip.
    const counts: number[] = [];
    for (let i = 0; i < 10; i += 1) {
      tool(el, 'flip-across').click();
      counts.push((await el.getBytes('over')).edit);
    }
    const dirty = dirtyChanges(el);
    el.markSaved(counts[0]);
    expect(dirty, 'the first is let go').toEqual([]);
    el.markSaved(counts[8]);
    expect(dirty, 'a late one is kept: the file holds the flip').toEqual([true]);
  });
});

describe('the keys and the tools', () => {
  const key = (target: Element, init: KeyboardEventInit) =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, composed: true, cancelable: true, ...init })
    );

  it('Ctrl+Z undoes and Ctrl+Shift+Z redoes while the focus is in the editor', async () => {
    const el = await opened(media('quarters.png'));
    tool(el, 'turn-right').click();
    tool(el, 'turn-right').focus();
    expect($(el, '.image-editor__size').textContent).toBe('80 × 120');
    key(tool(el, 'turn-right'), { key: 'z', ctrlKey: true });
    expect($(el, '.image-editor__size').textContent).toBe('120 × 80');
    key(tool(el, 'turn-right'), { key: 'Z', ctrlKey: true, shiftKey: true });
    expect($(el, '.image-editor__size').textContent).toBe('80 × 120');
    key(tool(el, 'turn-right'), { key: 'z', ctrlKey: true });
    key(tool(el, 'turn-right'), { key: 'y', ctrlKey: true });
    expect($(el, '.image-editor__size').textContent).toBe('80 × 120');

    // The last Undo, clicked: its button goes out, and the focus stays in the editor.
    tool(el, 'undo').focus();
    tool(el, 'undo').click();
    expect(tool(el, 'undo').disabled).toBe(true);
    expect(el.shadowRoot!.activeElement).not.toBeNull();
    // A number field keeps the keys for its own text.
    tool(el, 'resize').click();
    const width = field(el, 'resize', 'width');
    expect(key(width, { key: 'z', ctrlKey: true })).toBe(true);
  });

  it('one tab stop in the toolbar, and arrow keys between its buttons', async () => {
    const el = await opened(media('quarters.png'));
    const stops = [...el.shadowRoot!.querySelectorAll<HTMLButtonElement>('.image-editor__tool')]
      .filter((button) => button.tabIndex === 0)
      .map((button) => button.name);
    expect(stops).toEqual(['crop']);
    el.focus();
    expect(el.shadowRoot!.activeElement).toBe(tool(el, 'crop'));
    key(tool(el, 'crop'), { key: 'ArrowRight' });
    expect(el.shadowRoot!.activeElement).toBe(tool(el, 'turn-left'));
    expect(tool(el, 'turn-left').tabIndex).toBe(0);
    expect(tool(el, 'crop').tabIndex).toBe(-1);
  });

  it('readonly="true" disables every tool', async () => {
    const el = await opened(media('quarters.png'));
    el.setAttribute('readonly', 'true');
    for (const button of el.shadowRoot!.querySelectorAll<HTMLButtonElement>(
      '.image-editor__tool'
    )) {
      expect(button.disabled, button.name).toBe(true);
    }
    el.removeAttribute('readonly');
    expect(tool(el, 'crop').disabled).toBe(false);
  });

  it('shows the picture on a canvas fitted to its space, no larger than the picture', async () => {
    const el = await opened(media('quarters.png'));
    const canvas = $(el, '.image-editor__canvas').getBoundingClientRect();
    expect([canvas.width, canvas.height]).toEqual([120, 80]);
    // What it shows is the net transform: turned right, blue is at the top left.
    tool(el, 'turn-right').click();
    const shown = $<HTMLCanvasElement>(el, '.image-editor__canvas');
    const corner = shown.getContext('2d')!.getImageData(1, 1, 1, 1).data;
    expect([...corner]).toEqual(BLUE);
    tool(el, 'undo').click();
    el.style.width = '200px';
    tool(el, 'resize').click();
    type(field(el, 'resize', 'width'), 1200);
    $<HTMLButtonElement>(el, 'form[name="resize"] button[name="apply"]').click();
    const fitted = $(el, '.image-editor__canvas').getBoundingClientRect();
    expect(fitted.width).toBeLessThanOrEqual(200);
    expect(Math.round((fitted.width / fitted.height) * 10) / 10).toBe(1.5);
  });
});
