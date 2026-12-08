// @vitest-environment node
/// <reference types="node" />
// The kinds, as functions of bytes: each row of the table from a small file of
// that kind (the pictures in `dev/media/`), a `.jpg` that is a PNG, files cut
// short, each header's size, and the bound. What only a browser can say (whether
// a GIF moves) comes in as `rowOf`'s second argument; the browser run asks it.
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { readHeader } from './headers';
import {
  JPEG,
  KINDS,
  MAX_PIXELS,
  MAX_SIDE,
  overBound,
  overWriting,
  PNG,
  rowOf,
  savesOf,
  WEBP_LOSSLESS,
  WEBP_LOSSY,
  type Writing,
  writtenProblem,
} from './kinds';
import { words } from './words';

const media = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../../dev/media/${name}`, import.meta.url)));

const rowFor = (bytes: Uint8Array, moving = false) => rowOf(readHeader(bytes), moving).id;

/** A PNG's signature and `IHDR`, with no picture after it: enough for its header. */
function png(width: number, height: number, bitDepth = 8): Uint8Array {
  const bytes = new Uint8Array(33);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  bytes.set(
    [...'IHDR'].map((c) => c.charCodeAt(0)),
    12
  );
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  bytes[24] = bitDepth;
  bytes[25] = 2;
  return bytes;
}

/** A JPEG's start, an APP0 segment, then a baseline frame header of this size. */
function jpeg(width: number, height: number): Uint8Array {
  return new Uint8Array([
    0xff,
    0xd8,
    0xff,
    0xe0,
    0,
    16,
    0x4a,
    0x46,
    0x49,
    0x46,
    0,
    1,
    1,
    0,
    0,
    1,
    0,
    1,
    0,
    0,
    // Fill bytes before the marker are allowed.
    0xff,
    0xff,
    0xc0,
    0,
    17,
    8,
    height >> 8,
    height & 0xff,
    width >> 8,
    width & 0xff,
    3,
  ]);
}

/** A WebP's RIFF header and a first chunk of `type` holding `data`. */
function webp(type: string, data: number[]): Uint8Array {
  const bytes = new Uint8Array(20 + data.length);
  const view = new DataView(bytes.buffer);
  bytes.set(ascii('RIFF'));
  view.setUint32(4, bytes.length - 8, true);
  bytes.set(ascii(`WEBP${type}`), 8);
  view.setUint32(16, data.length, true);
  bytes.set(data, 20);
  return bytes;
}

/** A `VP8X` WebP, as Chromium writes one with a colour profile: its canvas's sides less one, 24 bits each. */
function webpX(width: number, height: number): Uint8Array {
  const side = (n: number) => [(n - 1) & 0xff, ((n - 1) >> 8) & 0xff, ((n - 1) >> 16) & 0xff];
  return webp('VP8X', [0x20, 0, 0, 0, ...side(width), ...side(height)]);
}

/** A lossless WebP: the signature, then its sides less one, 14 bits each. */
function webpL(width: number, height: number): Uint8Array {
  const bits = ((width - 1) | ((height - 1) << 14)) >>> 0;
  return webp('VP8L', [0x2f, bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, bits >>> 24]);
}

/**
 * A GIF89a's screen of `screen` and a global colour table of 4 colours, then
 * the `before` blocks, then its first frame's descriptor, placed and sized by
 * `frame` (left, top, width, height), with no picture after it.
 */
function gif(screen: [number, number], frame: number[], before: number[] = []): Uint8Array {
  const u16 = (n: number) => [n & 0xff, n >> 8];
  return new Uint8Array([
    ...ascii('GIF89a'),
    ...u16(screen[0]),
    ...u16(screen[1]),
    0x81,
    0,
    0,
    ...new Array<number>(12).fill(0),
    ...before,
    0x2c,
    ...frame.flatMap(u16),
    0,
  ]);
}

/** An extension block: 0x21, its label, its bytes in sub-blocks of up to 255, then a 0. */
function extension(label: number, length: number): number[] {
  const blocks: number[] = [0x21, label];
  for (let left = length; left > 0; left -= 255) {
    const size = Math.min(255, left);
    blocks.push(size, ...new Array<number>(size).fill(0x41));
  }
  return [...blocks, 0];
}

function bmp(width: number, height: number, infoSize = 40): Uint8Array {
  const bytes = new Uint8Array(14 + infoSize);
  const view = new DataView(bytes.buffer);
  bytes.set([0x42, 0x4d]);
  view.setUint32(14, infoSize, true);
  if (infoSize === 12) {
    view.setUint16(18, width, true);
    view.setUint16(20, height, true);
  } else {
    view.setInt32(18, width, true);
    view.setInt32(22, height, true);
  }
  return bytes;
}

const box = (type: string, ...contents: Uint8Array[]): Uint8Array => {
  const size = 8 + contents.reduce((sum, part) => sum + part.length, 0);
  const bytes = new Uint8Array(size);
  new DataView(bytes.buffer).setUint32(0, size);
  bytes.set(
    [...type].map((c) => c.charCodeAt(0)),
    4
  );
  let at = 8;
  for (const part of contents) {
    bytes.set(part, at);
    at += part.length;
  }
  return bytes;
};

const ascii = (text: string) => new Uint8Array([...text].map((c) => c.charCodeAt(0)));

const ispe = (width: number, height: number) => {
  const bytes = new Uint8Array(12);
  new DataView(bytes.buffer).setUint32(4, width);
  new DataView(bytes.buffer).setUint32(8, height);
  return box('ispe', bytes);
};

/** An AVIF's `ftyp` and `meta`, holding `ispe` boxes for the picture and its tiles. */
function avif(brand: string, sizes: [number, number][]): Uint8Array {
  const ftyp = box('ftyp', ascii(brand), new Uint8Array(4), ascii('mif1'), ascii('miaf'));
  const meta = box(
    'meta',
    new Uint8Array(4),
    box('hdlr', new Uint8Array(25)),
    box('iprp', box('ipco', ...sizes.map(([w, h]) => ispe(w, h))))
  );
  const file = new Uint8Array(ftyp.length + meta.length);
  file.set(ftyp);
  file.set(meta, ftyp.length);
  return file;
}

describe('each row of the table, from a file of that kind', () => {
  it.each([
    ['quarters.jpg', 'jpeg', { kind: 'jpeg', width: 120, height: 80 }],
    ['quarters.png', 'png', { kind: 'png', width: 120, height: 80, bitDepth: 8 }],
    [
      'quarters-lossless.webp',
      'webp-lossless',
      { kind: 'webp', width: 120, height: 80, lossless: true },
    ],
    ['quarters.webp', 'webp-lossy', { kind: 'webp', width: 120, height: 80, lossless: false }],
    // A WebP with alpha is a `VP8X` file: its size from that chunk, its kind from the picture's.
    ['alpha.webp', 'webp-lossy', { kind: 'webp', width: 120, height: 80, lossless: false }],
    ['quarters-16.png', 'png-16', { kind: 'png', width: 120, height: 80, bitDepth: 16 }],
    ['quarters.gif', 'copied', { kind: 'gif', width: 120, height: 80 }],
    ['quarters.avif', 'copied', { kind: 'avif', width: 120, height: 80, sequence: false }],
    ['quarters.bmp', 'copied', { kind: 'bmp', width: 12, height: 8 }],
    ['square.svg', 'svg', { kind: 'svg', width: null, height: null }],
  ])('%s is the %s row', (file, row, header) => {
    expect(readHeader(media(file))).toEqual(header);
    expect(rowFor(media(file))).toBe(row);
  });

  it.each(['moving.gif', 'moving.png', 'moving.webp'])(
    '%s is the moving row once it is known to move, whatever its kind',
    (file) => {
      expect(rowFor(media(file), true)).toBe('moving');
      // Its header alone does not say: ImageDecoder is asked (the browser run).
      expect(rowFor(media(file))).not.toBe('moving');
    }
  );

  it('an AVIF image sequence moves by its brand', () => {
    expect(rowFor(avif('avis', [[120, 80]]))).toBe('moving');
    expect(rowFor(avif('avif', [[120, 80]]))).toBe('copied');
  });

  it('every row is reached, and the rows name each id once', () => {
    expect(new Set(KINDS.map((row) => row.id)).size).toBe(KINDS.length);
  });
});

describe('what each row offers', () => {
  it('over, and a copy with the name’s own ending as written, where the kind is kept', () => {
    const jpg = rowOf(readHeader(media('quarters.jpg')));
    expect(savesOf(jpg, 'photo.JPG')).toEqual({ over: true, copy: '.JPG' });
    expect(savesOf(jpg, 'photo.jpeg')).toEqual({ over: true, copy: '.jpeg' });
    // A name with no ending: the type's.
    expect(savesOf(jpg, 'photo')).toEqual({ over: true, copy: '.jpg' });
  });

  it('a copy alone, as a PNG, for a kind not written back', () => {
    for (const file of ['quarters-16.png', 'quarters.gif', 'quarters.avif', 'quarters.bmp']) {
      expect(savesOf(rowOf(readHeader(media(file))), file), file).toEqual({
        over: false,
        copy: '.png',
      });
    }
  });

  it('nothing for a picture that moves, is too large, is an SVG or cannot be read', () => {
    for (const id of ['moving', 'too-large', 'svg', 'unreadable'] as const) {
      const row = KINDS.find((r) => r.id === id)!;
      expect(savesOf(row, 'x.gif'), id).toEqual({ over: false, copy: null });
      expect(row.writes, id).toBeNull();
    }
  });

  it('writes each kept kind as itself, with the quality the table names', () => {
    const written = (file: string) => rowOf(readHeader(media(file))).writes;
    expect(written('quarters.jpg')).toMatchObject({ type: 'image/jpeg', quality: 0.92 });
    expect(written('quarters.png')).toMatchObject({ type: 'image/png' });
    expect(written('quarters-lossless.webp')).toMatchObject({ type: 'image/webp', quality: 1 });
    expect(written('quarters.webp')).toMatchObject({ type: 'image/webp', quality: 0.92 });
    expect(written('quarters.gif')).toMatchObject({ type: 'image/png' });
  });

  it('the words of each row name what it writes, and its longest side', () => {
    for (const row of KINDS) {
      if (!row.writes) continue;
      expect(row.written.startsWith(row.writes.name), row.id).toBe(true);
      if (row.writes.type !== 'image/png') {
        expect(row.written, row.id).toContain(`at ${row.writes.quality}`);
      }
      expect(row.written, row.id).toContain(
        `no side over ${row.writes.longest.toLocaleString('en-US')}`
      );
    }
  });
});

describe('a .jpg that is a PNG', () => {
  it('is a PNG: saved over as a PNG, its copy keeping the name’s ending', () => {
    const row = rowOf(readHeader(media('quarters.png')));
    expect(row.id).toBe('png');
    expect(row.writes?.type).toBe('image/png');
    expect(savesOf(row, 'holiday.jpg')).toEqual({ over: true, copy: '.jpg' });
  });

  it('and a .png that is a JPEG is a JPEG', () => {
    expect(rowFor(media('quarters.jpg'))).toBe('jpeg');
  });
});

describe('a file cut short', () => {
  it.each([
    ['a PNG before its IHDR is whole', media('quarters.png').subarray(0, 20)],
    ['a JPEG before its frame header', media('quarters.jpg').subarray(0, 24)],
    ['a GIF before its screen size', media('quarters.gif').subarray(0, 8)],
    ['a WebP before its size', media('quarters.webp').subarray(0, 24)],
    ['a lossless WebP before its size', media('quarters-lossless.webp').subarray(0, 22)],
    ['a BMP before its size', media('quarters.bmp').subarray(0, 20)],
    ['an AVIF before its ispe', media('quarters.avif').subarray(0, 40)],
  ])('%s cannot be read', (_, bytes) => {
    expect(readHeader(bytes)).not.toBeNull();
    expect(rowFor(bytes)).toBe('unreadable');
  });

  it('nothing, or bytes of no kind known here, cannot be read', () => {
    expect(rowFor(new Uint8Array(0))).toBe('unreadable');
    expect(rowFor(ascii('just some text'))).toBe('unreadable');
    expect(readHeader(ascii('<html><svg></svg></html>'))).toBeNull();
  });
});

describe('each header’s size', () => {
  it('PNG: from IHDR, with its bit depth', () => {
    expect(readHeader(png(300, 200, 16))).toEqual({
      kind: 'png',
      width: 300,
      height: 200,
      bitDepth: 16,
    });
    expect(rowFor(png(300, 200, 4)), 'fewer than 8 bits is the 8-bit row').toBe('png');
  });

  it('JPEG: from the frame header, past fill bytes; a height given later (0) is none', () => {
    expect(readHeader(jpeg(4000, 3000))).toEqual({ kind: 'jpeg', width: 4000, height: 3000 });
    expect(rowFor(jpeg(4000, 0))).toBe('unreadable');
  });

  it('GIF and BMP: little-endian; a BMP stored top down, and the old 12-byte header', () => {
    expect(readHeader(gif([320, 200], [0, 0, 320, 200]))).toEqual({
      kind: 'gif',
      width: 320,
      height: 200,
    });
    expect(readHeader(bmp(640, -480))).toEqual({ kind: 'bmp', width: 640, height: 480 });
    expect(readHeader(bmp(64, 48, 12))).toEqual({ kind: 'bmp', width: 64, height: 48 });
  });

  // The browsers decode a GIF's first frame at more than its screen where the
  // frame is larger: Chromium at the size answered here, Firefox at the frame's
  // own or the screen's (`headers.ts`), so never past it.
  describe('GIF: the larger of the screen and how far the first frame reaches', () => {
    const size = (bytes: Uint8Array) => {
      const header = readHeader(bytes);
      return header && [header.width, header.height];
    };

    it.each([
      ['a frame larger than the screen', [100, 100], [0, 0, 12_000, 12_000], [12_000, 12_000]],
      ['a frame wider alone', [100, 100], [0, 0, 200, 50], [200, 100]],
      ['a frame smaller than the screen', [300, 200], [20, 30, 100, 50], [300, 200]],
      ['a frame placed so it reaches past the screen', [100, 100], [50, 60, 100, 100], [150, 160]],
      ['a screen of no size', [0, 0], [0, 0, 120, 80], [120, 80]],
    ])('%s', (_, screen, frame, answer) => {
      expect(size(gif(screen as [number, number], frame))).toEqual(answer);
    });

    it('a frame that takes it past the bound puts it in the too-large row', () => {
      expect(rowFor(gif([100, 100], [0, 0, 12_000, 12_000]))).toBe('too-large');
      expect(rowFor(gif([100, 100], [65_535, 0, 2, 1]))).toBe('too-large');
    });

    it('past a long comment, an application block and a frame’s timing before the frame', () => {
      const before = [...extension(0xfe, 100_000), ...extension(0xff, 11), ...extension(0xf9, 4)];
      expect(size(gif([100, 100], [0, 0, 300, 200], before))).toEqual([300, 200]);
    });

    it('with no global colour table, the descriptor straight after the screen', () => {
      const bytes = gif([10, 10], [0, 0, 40, 30]);
      const bare = new Uint8Array([...bytes.subarray(0, 10), 0, 0, 0, ...bytes.subarray(25)]);
      expect(size(bare)).toEqual([40, 30]);
    });

    // The screen (13 bytes), the table (12), a comment of 270 (275 with its framing), the descriptor (10).
    it.each([
      ['inside the colour table', 20],
      ['inside an extension', 25 + 40],
      ['inside the descriptor', 25 + 275 + 5],
    ])('cut %s: no size, and so unreadable', (_, length) => {
      const bytes = gif([100, 100], [0, 0, 300, 200], extension(0xfe, 270));
      expect(bytes.length).toBe(25 + 275 + 10);
      expect(size(bytes)).toEqual([300, 200]);
      expect(size(bytes.subarray(0, length))).toEqual([null, null]);
      expect(rowFor(bytes.subarray(0, length))).toBe('unreadable');
    });

    it('a block of no kind a GIF has, or the file’s end before any frame: no size', () => {
      const bytes = gif([100, 100], [0, 0, 300, 200]);
      bytes[25] = 0x3b;
      expect(size(bytes)).toEqual([null, null]);
      bytes[25] = 0x00;
      expect(size(bytes)).toEqual([null, null]);
    });
  });

  it('AVIF: the largest ispe, which is the picture’s and not a tile’s', () => {
    expect(
      readHeader(
        avif('avif', [
          [512, 512],
          [2048, 1536],
          [512, 512],
        ])
      )
    ).toEqual({
      kind: 'avif',
      width: 2048,
      height: 1536,
      sequence: false,
    });
  });

  it('SVG: past a declaration, a comment and a doctype; no size', () => {
    const svg = new TextEncoder().encode(
      '\uFEFF<?xml version="1.0"?>\n<!-- drawn -->\n<!DOCTYPE svg>\n<svg viewBox="0 0 2 2"/>'
    );
    expect(readHeader(svg)).toEqual({ kind: 'svg', width: null, height: null });
  });
});

describe('the bound', () => {
  it('is 100 megapixels, and no side over 65,535', () => {
    expect(MAX_PIXELS).toBe(100_000_000);
    expect(MAX_SIDE).toBe(65_535);
    expect(overBound(10_000, 10_000)).toBe(false);
    expect(overBound(10_000, 10_001)).toBe(true);
    expect(overBound(65_535, 1_525)).toBe(false);
    expect(overBound(65_536, 1)).toBe(true);
    expect(overBound(1, 65_536)).toBe(true);
  });

  it('is checked from the header, before the kind’s own row', () => {
    expect(rowFor(png(10_000, 10_001))).toBe('too-large');
    expect(rowFor(png(65_536, 1))).toBe('too-large');
    expect(rowFor(png(10_000, 10_000))).toBe('png');
    expect(rowFor(jpeg(12_000, 9_000))).toBe('too-large');
    expect(rowFor(bmp(20_000, -20_000))).toBe('too-large');
    // Too large is said before it moves: ImageDecoder is not asked.
    expect(rowFor(png(10_000, 10_001), true)).toBe('too-large');
  });
});

describe('the longest side a save writes, by the type it is written as', () => {
  it('is 16,383 for a WebP, 65,500 for a JPEG and 65,535 for a PNG', () => {
    expect([WEBP_LOSSY, WEBP_LOSSLESS, JPEG, PNG].map((w) => w.longest)).toEqual([
      16_383,
      16_383,
      65_500,
      MAX_SIDE,
    ]);
    const longest = (file: string) => rowOf(readHeader(media(file))).writes?.longest;
    expect(longest('quarters.webp')).toBe(16_383);
    expect(longest('quarters-lossless.webp')).toBe(16_383);
    expect(longest('quarters.jpg')).toBe(65_500);
    expect(longest('quarters.png')).toBe(65_535);
    // A copy alone is a PNG, whatever the file is.
    expect(longest('quarters.gif')).toBe(65_535);
    expect(longest('quarters-16.png')).toBe(65_535);
  });

  it.each<[string, Writing, number]>([
    ['WebP', WEBP_LOSSY, 16_383],
    ['WebP', WEBP_LOSSLESS, 16_383],
    ['JPEG', JPEG, 65_500],
    ['PNG', PNG, 65_535],
  ])('a resize of a %s is refused past %i a side, either way, and past the bound', (_, w, side) => {
    expect(overWriting(w, side, 100)).toBe(false);
    expect(overWriting(w, 100, side)).toBe(false);
    expect(overWriting(w, side + 1, 2)).toBe(true);
    expect(overWriting(w, 2, side + 1)).toBe(true);
    expect(overWriting(w, 10_000, 10_000)).toBe(false);
    expect(overWriting(w, 10_000, 10_001)).toBe(true);
  });

  it('says the type and its side in its words', () => {
    expect(words.overBound('WebP', 16_383)).toBe(
      'The largest picture here is 100 megapixels, and a WebP is written with no side over 16,383 pixels.'
    );
  });
});

describe('the size of a file a save wrote', () => {
  it.each<[string, Writing, (width: number, height: number) => Uint8Array]>([
    ['a PNG', PNG, (width, height) => png(width, height)],
    ['a JPEG', JPEG, jpeg],
    ['a WebP with a colour profile (VP8X)', WEBP_LOSSY, webpX],
    ['a lossless WebP (VP8L)', WEBP_LOSSLESS, webpL],
  ])('%s: none at the size asked; at another, both sizes in words', (_, writing, made) => {
    expect(writtenProblem(made(16_383, 4_000), writing, 16_383, 4_000)).toBeNull();
    expect(writtenProblem(made(16_383, 4_000), writing, 20_000, 4_000)).toBe(
      words.wroteSize(writing.name, 20_000, 4_000, 16_383, 4_000)
    );
    expect(writtenProblem(made(4_000, 16_383), writing, 4_000, 20_000)).toBe(
      words.wroteSize(writing.name, 4_000, 20_000, 4_000, 16_383)
    );
    // Turned: the same sides, the other way round, is another picture.
    expect(writtenProblem(made(200, 300), writing, 300, 200)).not.toBeNull();
  });

  it('the files in dev/media, at their own size', () => {
    expect(writtenProblem(media('quarters.png'), PNG, 120, 80)).toBeNull();
    expect(writtenProblem(media('quarters.jpg'), JPEG, 120, 80)).toBeNull();
    expect(writtenProblem(media('quarters.webp'), WEBP_LOSSY, 120, 80)).toBeNull();
    expect(writtenProblem(media('quarters-lossless.webp'), WEBP_LOSSLESS, 120, 80)).toBeNull();
    expect(writtenProblem(media('quarters.webp'), WEBP_LOSSY, 121, 80)).toBe(
      words.wroteSize('WebP', 121, 80, 120, 80)
    );
  });

  it('a file of another kind than asked, or one that gives no size, is refused', () => {
    expect(writtenProblem(png(10, 10), JPEG, 10, 10)).toBe(words.wroteUnread('JPEG'));
    expect(writtenProblem(jpeg(10, 10), WEBP_LOSSY, 10, 10)).toBe(words.wroteUnread('WebP'));
    expect(writtenProblem(media('quarters.png').subarray(0, 20), PNG, 120, 80)).toBe(
      words.wroteUnread('PNG')
    );
    expect(writtenProblem(new Uint8Array(0), PNG, 120, 80)).toBe(words.wroteUnread('PNG'));
  });
});
