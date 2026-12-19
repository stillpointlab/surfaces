// @vitest-environment node
/// <reference types="node" />
// A file's frames, counted from its bytes: the moving pictures in `dev/media/`
// each have three, every still one has one, and a file cut short, or with a
// block no GIF has, is counted as far as it is whole and never under one.
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { extension, gif, png } from '../testing/pictures';

import { framesIn } from './frames';
import { readHeader } from './headers';

const media = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../../dev/media/${name}`, import.meta.url)));

const frames = (bytes: Uint8Array) => framesIn(bytes, readHeader(bytes)!.kind);

describe('framesIn', () => {
  it.each(['moving.gif', 'moving.png', 'moving.webp'])('%s has three frames', (file) => {
    expect(frames(media(file))).toBe(3);
  });

  it.each([
    'quarters.gif',
    'quarters.png',
    'quarters-16.png',
    'quarters.webp',
    'quarters-lossless.webp',
    'alpha.webp',
    'quarters.jpg',
    'quarters.avif',
    'quarters.bmp',
  ])('%s is still: one frame', (file) => {
    expect(frames(media(file))).toBe(1);
  });

  it('counts a GIF’s frames past its extensions, and stops at its trailer', () => {
    const one = gif([4, 4], [0, 0, 4, 4], [...extension(0xf9, 4), ...extension(0xfe, 200)]);
    expect(frames(one)).toBe(1);
    // A frame's descriptor, with no colour table of its own; then its code size, one
    // sub-block of data and the 0 that ends them.
    const descriptor = [0x2c, 0, 0, 0, 0, 4, 0, 4, 0, 0];
    const data = [2, 1, 0xaa, 0];
    const two = new Uint8Array([...one, ...data, ...descriptor, ...data, 0x3b, ...descriptor]);
    expect(frames(two)).toBe(2);
    // A local colour table of four colours is passed over, not read as blocks.
    const local = [0x2c, 0, 0, 0, 0, 4, 0, 4, 0, 0x81, ...new Array<number>(12).fill(0x2c)];
    const three = new Uint8Array([...one, ...data, ...local, ...data, ...descriptor, ...data]);
    expect(frames(three)).toBe(3);
  });

  it('counts a moving GIF cut short as far as its frames are whole', () => {
    const whole = media('moving.gif');
    for (const length of [0, 6, 13, 40, whole.length - 1]) {
      const cut = whole.subarray(0, length);
      const count = framesIn(cut, 'gif');
      expect(count, String(length)).toBeGreaterThanOrEqual(1);
      expect(count, String(length)).toBeLessThanOrEqual(3);
    }
    expect(framesIn(whole.subarray(0, whole.length - 1), 'gif')).toBe(3);
  });

  it('reads a PNG’s frames from its acTL chunk, before its first IDAT alone', () => {
    const still = png(4, 4);
    expect(frames(still)).toBe(1);
    // An acTL chunk of 7 frames after IHDR (the signature and IHDR are 33 bytes).
    const actl = [0, 0, 0, 8, 0x61, 0x63, 0x54, 0x4c, 0, 0, 0, 7, 0, 0, 0, 0, 0, 0, 0, 0];
    const idat = [0, 0, 0, 0, 0x49, 0x44, 0x41, 0x54, 0, 0, 0, 0];
    const head = still.subarray(0, 33);
    expect(framesIn(new Uint8Array([...head, ...actl, ...idat]), 'png')).toBe(7);
    expect(framesIn(new Uint8Array([...head, ...idat, ...actl]), 'png')).toBe(1);
    // An acTL chunk that counts no frame is no moving picture.
    const none = actl.map((byte, at) => (at === 11 ? 0 : byte));
    expect(framesIn(new Uint8Array([...head, ...none, ...idat]), 'png')).toBe(1);
  });

  it('counts a WebP’s ANMF chunks only where its VP8X chunk says it is animated', () => {
    const moving = media('moving.webp');
    const flagged = Uint8Array.from(moving);
    flagged[20] &= ~0x02;
    expect(framesIn(flagged, 'webp')).toBe(1);
    expect(framesIn(moving.subarray(0, 24), 'webp')).toBe(1);
  });

  it('is one for a kind that never moves here, and for no bytes at all', () => {
    expect(framesIn(media('moving.gif'), 'jpeg')).toBe(1);
    for (const kind of ['gif', 'png', 'webp'] as const) {
      expect(framesIn(new Uint8Array(), kind)).toBe(1);
    }
  });
});
