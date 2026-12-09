// Pictures' first bytes, made by hand: each kind's header of a given size, with
// no picture after it. The header readers' tests and the preview's use them.

/** A PNG's signature and `IHDR`, with no picture after it: enough for its header. */
export function png(width: number, height: number, bitDepth = 8): Uint8Array<ArrayBuffer> {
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
export function jpeg(width: number, height: number): Uint8Array<ArrayBuffer> {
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
export function webp(type: string, data: number[]): Uint8Array<ArrayBuffer> {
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
export function webpX(width: number, height: number): Uint8Array<ArrayBuffer> {
  const side = (n: number) => [(n - 1) & 0xff, ((n - 1) >> 8) & 0xff, ((n - 1) >> 16) & 0xff];
  return webp('VP8X', [0x20, 0, 0, 0, ...side(width), ...side(height)]);
}

/** A lossless WebP: the signature, then its sides less one, 14 bits each. */
export function webpL(width: number, height: number): Uint8Array<ArrayBuffer> {
  const bits = ((width - 1) | ((height - 1) << 14)) >>> 0;
  return webp('VP8L', [0x2f, bits & 0xff, (bits >> 8) & 0xff, (bits >> 16) & 0xff, bits >>> 24]);
}

/**
 * A GIF89a's screen of `screen` and a global colour table of 4 colours, then
 * the `before` blocks, then its first frame's descriptor, placed and sized by
 * `frame` (left, top, width, height), with no picture after it.
 */
export function gif(
  screen: [number, number],
  frame: number[],
  before: number[] = []
): Uint8Array<ArrayBuffer> {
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
export function extension(label: number, length: number): number[] {
  const blocks: number[] = [0x21, label];
  for (let left = length; left > 0; left -= 255) {
    const size = Math.min(255, left);
    blocks.push(size, ...new Array<number>(size).fill(0x41));
  }
  return [...blocks, 0];
}

export function bmp(width: number, height: number, infoSize = 40): Uint8Array<ArrayBuffer> {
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

export const box = (type: string, ...contents: Uint8Array[]): Uint8Array<ArrayBuffer> => {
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

export const ascii = (text: string) => new Uint8Array([...text].map((c) => c.charCodeAt(0)));

export const ispe = (width: number, height: number) => {
  const bytes = new Uint8Array(12);
  new DataView(bytes.buffer).setUint32(4, width);
  new DataView(bytes.buffer).setUint32(8, height);
  return box('ispe', bytes);
};

/** An AVIF's `ftyp` and `meta`, holding `ispe` boxes for the picture and its tiles. */
export function avif(brand: string, sizes: [number, number][]): Uint8Array<ArrayBuffer> {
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
