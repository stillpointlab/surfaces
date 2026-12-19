// How many frames a file holds, counted from its own bytes with no DOM and
// nothing decoded: a GIF's image descriptors, an animated PNG's `acTL` chunk, an
// animated WebP's `ANMF` chunks. The editor asks it of the whole file before it
// asks the browser's `ImageDecoder`, so a browser that has none (Safari) is told
// a picture moves all the same.
//
// Each walk is bounded by the file's bytes: every step moves on by at least one
// byte, and none reads past the end. A file cut short, or a block of no kind its
// format has, ends the count at what was found whole; the answer is never under 1.

import type { Signature } from './headers';

/** The frames in a file of this kind: more than 1 where it moves, 1 for a kind that never does. */
export function framesIn(bytes: Uint8Array, kind: Signature): number {
  if (kind === 'gif') return Math.max(1, gifFrames(bytes));
  if (kind === 'png') return Math.max(1, pngFrames(bytes));
  if (kind === 'webp') return Math.max(1, webpFrames(bytes));
  return 1;
}

/**
 * A GIF's image descriptors, each a frame. After the screen's fields and the
 * global colour table come blocks to the trailer (`0x3B`): an extension (`0x21`,
 * its label, then sub-blocks to a 0), or a picture (`0x2C`, nine bytes of
 * position, size and flags, a local colour table where the flags say one, the
 * code size, then sub-blocks to a 0).
 */
function gifFrames(bytes: Uint8Array): number {
  if (bytes.length < 13) return 0;
  const flags = bytes[10];
  let at = 13 + (flags & 0x80 ? 3 * (2 << (flags & 7)) : 0);
  let frames = 0;
  while (at < bytes.length) {
    if (bytes[at] === 0x21) {
      at = pastSubBlocks(bytes, at + 2);
    } else if (bytes[at] === 0x2c) {
      if (at + 10 > bytes.length) break;
      frames += 1;
      const local = bytes[at + 9];
      // The descriptor, a local colour table, then the code size before the picture's data.
      at = pastSubBlocks(bytes, at + 10 + (local & 0x80 ? 3 * (2 << (local & 7)) : 0) + 1);
    } else {
      // The trailer, or a block no GIF has.
      break;
    }
  }
  return frames;
}

/** Past a run of sub-blocks, each its length and its bytes, and the 0 that ends it. */
function pastSubBlocks(bytes: Uint8Array, from: number): number {
  let at = from;
  while (at < bytes.length && bytes[at] !== 0) at += 1 + bytes[at];
  return at + 1;
}

/**
 * An animated PNG's frames, as its `acTL` chunk counts them. The chunk comes
 * before the first `IDAT`; a PNG with none is still. Each chunk is its length,
 * its type, its data and a check of four bytes.
 */
function pngFrames(bytes: Uint8Array): number {
  let at = 8;
  while (at + 8 <= bytes.length) {
    const length = u32be(bytes, at);
    const type = ascii(bytes, at + 4);
    if (type === 'IDAT' || type === 'IEND') return 1;
    if (type === 'acTL') return at + 12 <= bytes.length ? u32be(bytes, at + 8) : 1;
    at += 12 + length;
  }
  return 1;
}

/**
 * An animated WebP's frames: its `ANMF` chunks, where its `VP8X` chunk's flags
 * say it is animated. A chunk is its type, its size and its data, padded to an
 * even length.
 */
function webpFrames(bytes: Uint8Array): number {
  if (ascii(bytes, 12) !== 'VP8X' || bytes.length < 21 || !(bytes[20] & 0x02)) return 1;
  let frames = 0;
  let at = 12;
  while (at + 8 <= bytes.length) {
    if (ascii(bytes, at) === 'ANMF') frames += 1;
    const size = u32le(bytes, at + 4);
    at += 8 + size + (size % 2);
  }
  return frames;
}

function ascii(bytes: Uint8Array, at: number): string {
  if (at + 4 > bytes.length) return '';
  return String.fromCharCode(...bytes.subarray(at, at + 4));
}

const u32be = (b: Uint8Array, at: number) =>
  ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const u32le = (b: Uint8Array, at: number) =>
  (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
