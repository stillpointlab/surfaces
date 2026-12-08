// @vitest-environment node
// How much of a source is read, over made streams that count what is asked of
// them: a length past the limit reads nothing, a body with no length is ended at
// the limit, first bytes that say the file is refused end it after them, and a
// file whose size comes later is read to its end. The editor's own verdict
// (`firstBytesVerdict`) judges the first bytes; the limit is a small one here.
import { describe, expect, it } from 'vitest';

import { readHeader } from './headers';
import { FIRST_BYTES, firstBytesVerdict } from './kinds';
import { type ReadBounds, readSource } from './read';

import type { SourceAnswer } from './source';

const bounds = (limit: number): ReadBounds => ({
  limit,
  first: FIRST_BYTES,
  verdict: firstBytesVerdict,
});

/**
 * An answer whose body gives `chunks` one at a time, as each is asked for, and
 * then `forever` (if given) with no end; it counts the chunks asked for and
 * whether it was ended.
 */
function answer(chunks: Uint8Array[], options: { length?: number; forever?: Uint8Array } = {}) {
  const seen = { pulled: 0, cancelled: false };
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        const next = chunks[seen.pulled] ?? options.forever;
        seen.pulled += 1;
        if (next) controller.enqueue(next);
        else controller.close();
      },
      cancel() {
        seen.cancelled = true;
      },
    },
    { highWaterMark: 0 }
  );
  const headers = new Headers();
  if (options.length !== undefined) headers.set('content-length', String(options.length));
  const source: SourceAnswer = {
    ok: true,
    status: 200,
    headers,
    body,
    arrayBuffer: () => Promise.reject(new Error('read whole by its stream')),
  };
  return { source, seen };
}

/** A PNG's signature and `IHDR` of this size, padded to `length` bytes. */
function png(width: number, height: number, length = 33): Uint8Array {
  const bytes = new Uint8Array(length);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  bytes[24] = 8;
  return bytes;
}

/** Pieces of `size` bytes each, `count` of them, of one byte value. */
const pieces = (count: number, size: number, value = 0) =>
  Array.from({ length: count }, () => new Uint8Array(size).fill(value));

describe('the byte limit', () => {
  it('a length past the limit is ended at once, and nothing is read', async () => {
    const { source, seen } = answer([png(100, 100)], { length: 1_001 });
    expect(await readSource(source, bounds(1_000))).toEqual({ kind: 'over', length: 1_001 });
    expect(seen).toEqual({ pulled: 0, cancelled: true });
  });

  it('a length at the limit is read whole', async () => {
    const { source, seen } = answer([png(100, 100, 1_000)], { length: 1_000 });
    const read = await readSource(source, bounds(1_000));
    expect(read).toMatchObject({ kind: 'whole' });
    expect(read.kind === 'whole' && read.bytes.length).toBe(1_000);
    expect(seen.cancelled).toBe(false);
  });

  it('a body with no length is ended once it passes the limit', async () => {
    const { source, seen } = answer([png(100, 100, 100)], { forever: new Uint8Array(100) });
    expect(await readSource(source, bounds(1_000))).toEqual({ kind: 'over', length: null });
    // Ten pieces of 100 are the limit; the eleventh passes it.
    expect(seen).toEqual({ pulled: 11, cancelled: true });
  });

  it('a body longer than the length it said is ended once it passes the limit', async () => {
    const { source, seen } = answer([png(100, 100, 100)], {
      length: 100,
      forever: new Uint8Array(100),
    });
    expect(await readSource(source, bounds(1_000))).toEqual({ kind: 'over', length: null });
    expect(seen.cancelled).toBe(true);
  });
});

describe('the first bytes', () => {
  it('of no kind known here: ended once enough have come, and those answered', async () => {
    const { source, seen } = answer([], { forever: new Uint8Array(16 * 1024).fill(0x41) });
    const read = await readSource(source, bounds(1 << 30));
    expect(read.kind).toBe('first');
    expect(read.kind === 'first' && read.bytes.length).toBe(FIRST_BYTES);
    expect(seen).toEqual({ pulled: 4, cancelled: true });
  });

  it('a PNG header of 30,000 × 30,000, then a long body: ended after the header', async () => {
    const { source, seen } = answer([png(30_000, 30_000, 4096)], {
      length: 100 * 4096,
      forever: new Uint8Array(4096),
    });
    const read = await readSource(source, bounds(1 << 30));
    expect(read.kind).toBe('first');
    expect(read.kind === 'first' && readHeader(read.bytes)).toMatchObject({
      width: 30_000,
      height: 30_000,
    });
    expect(seen).toEqual({ pulled: 1, cancelled: true });
  });

  it('a header that comes a byte at a time is waited for', async () => {
    const header = png(30_000, 30_000);
    const { source, seen } = answer(
      [...header].map((byte) => new Uint8Array([byte])),
      {
        forever: new Uint8Array(1),
      }
    );
    expect((await readSource(source, bounds(1 << 30))).kind).toBe('first');
    // The PNG's header is read once its bit depth has come too: 25 bytes.
    expect(seen).toEqual({ pulled: 25, cancelled: true });
  });

  it('a JPEG whose frame header comes after 200 kB of segments: read to its end', async () => {
    // SOI, then four APP2 segments of 50,000 bytes each, then a frame header of 6,000 × 4,000.
    const app = new Uint8Array(50_002);
    app.set([0xff, 0xe2, 50_000 >> 8, 50_000 & 0xff]);
    const frame = new Uint8Array([
      0xff,
      0xc0,
      0,
      17,
      8,
      4_000 >> 8,
      4_000 & 0xff,
      6_000 >> 8,
      6_000 & 0xff,
      3,
    ]);
    const parts = [new Uint8Array([0xff, 0xd8]), app, app, app, app, frame, new Uint8Array(1_000)];
    const length = parts.reduce((sum, part) => sum + part.length, 0);
    const { source, seen } = answer(parts, { length });
    const read = await readSource(source, bounds(1 << 30));
    expect(read.kind).toBe('whole');
    expect(read.kind === 'whole' && read.bytes.length).toBe(length);
    expect(read.kind === 'whole' && readHeader(read.bytes)).toEqual({
      kind: 'jpeg',
      width: 6_000,
      height: 4_000,
    });
    expect(seen.cancelled).toBe(false);
  });

  it('a picture within the bound is read whole, its bytes as they came', async () => {
    const chunks = [png(100, 100, 5_000), ...pieces(3, 70_000, 7)];
    const { source } = answer(chunks);
    const read = await readSource(source, bounds(1 << 30));
    expect(read.kind).toBe('whole');
    const bytes = read.kind === 'whole' ? read.bytes : new Uint8Array();
    expect(bytes.length).toBe(5_000 + 210_000);
    expect(bytes.subarray(0, 33)).toEqual(png(100, 100));
    expect(bytes.subarray(5_000).every((byte) => byte === 7)).toBe(true);
  });

  it('a file shorter than enough first bytes, of no kind, is read whole and judged as today', async () => {
    const { source, seen } = answer([new Uint8Array(100).fill(0x41)]);
    expect((await readSource(source, bounds(1 << 30))).kind).toBe('whole');
    expect(seen.cancelled).toBe(false);
  });
});

describe('an answer with no body (a test’s)', () => {
  it('is read whole, as before', async () => {
    const bytes = png(100, 100);
    const read = await readSource(
      { ok: true, status: 200, arrayBuffer: async () => bytes.slice().buffer },
      bounds(1_000)
    );
    expect(read).toEqual({ kind: 'whole', bytes });
  });
});
