// @vitest-environment node
// What the image format knows by a file's first bytes, held to what the
// header reader says of the same bytes, over the package's own samples.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { isImage } from './knows';
import { readHeader } from './shared/headers';

const MEDIA = join(import.meta.dirname, '../dev/media');
const head = (name: string) => new Uint8Array(readFileSync(join(MEDIA, name))).slice(0, 512);

describe('isImage', () => {
  const samples = readdirSync(MEDIA).filter((name) =>
    /\.(jpg|png|gif|webp|avif|bmp|svg)$/.test(name)
  );

  it('has a sample of each kind', () => {
    const kinds = new Set(samples.map((name) => readHeader(head(name))?.kind));
    expect([...kinds].sort()).toEqual(['avif', 'bmp', 'gif', 'jpeg', 'png', 'svg', 'webp']);
  });

  it.each(samples)('agrees with the header reader on %s, but for an SVG', (name) => {
    const kind = readHeader(head(name))?.kind ?? null;
    expect(isImage(head(name))).toBe(kind !== null && kind !== 'svg');
  });

  it('does not tell an SVG: it is text', () => {
    expect(isImage(head('square.svg'))).toBe(false);
  });

  it('wants more of a bitmap than its two letters', () => {
    expect(isImage(new TextEncoder().encode('BM'))).toBe(false);
    expect(isImage(new TextEncoder().encode('BMW makes cars, and this is a sentence.'))).toBe(
      false
    );
    const bitmap = new Uint8Array(26);
    bitmap.set([0x42, 0x4d]);
    bitmap[14] = 40;
    expect(isImage(bitmap)).toBe(true);
  });

  it('says no to a film’s MP4, a WAVE and a short head', () => {
    expect(isImage(new TextEncoder().encode('\0\0\0 ftypisom\0\0\x02\0isomiso2avc1mp41'))).toBe(
      false
    );
    expect(isImage(new TextEncoder().encode('RIFF\x10\0\0\0WAVEfmt '))).toBe(false);
    expect(isImage(new Uint8Array([0x89, 0x50, 0x4e]))).toBe(false);
    expect(isImage(new Uint8Array([0xff, 0xd8]))).toBe(false);
    expect(isImage(new TextEncoder().encode('GIF8'))).toBe(false);
  });
});
