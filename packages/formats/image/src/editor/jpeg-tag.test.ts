// @vitest-environment node
/// <reference types="node" />
// The orientation tag in a JPEG's bytes, on the small files in `dev/media/`:
// each is the four-quarter JPEG with segments written in by hand, so its scan is
// that file's. Where the tag is there, two bytes at most change and the length
// does not; where there is no EXIF block, the least block is written in after
// SOI and a JFIF APP0; every refusal answers `null`. In every case written, the
// bytes from the scan's start to the file's end are the source's, and so is
// every byte outside the one APP1 segment written or changed.
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { readJpeg } from '../shared/headers';

import { leastBlock, readOrientation, scanStart, turnedByTag, withOrientation } from './jpeg-tag';
import { orientationOf, TAG_VALUES, type TagValue } from './orientation-tag';
import { crop, flip, identity, resize, type Transform, turn } from './transform';

const media = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../../dev/media/${name}`, import.meta.url)));

/**
 * Where the scan starts, found without the module: the last `FF DA` in the file.
 * Inside a scan `FF` is followed only by `00` or a restart marker, and these
 * files have one scan, so the last `FF DA` is its marker.
 */
function lastSos(bytes: Uint8Array): number {
  for (let at = bytes.length - 2; at >= 0; at -= 1) {
    if (bytes[at] === 0xff && bytes[at + 1] === 0xda) return at;
  }
  throw new Error('no SOS');
}

/** The bytes from the scan's start to the file's end are the source's. */
function expectSameScan(source: Uint8Array, written: Uint8Array): void {
  const from = lastSos(source);
  const to = lastSos(written);
  expect(scanStart(source)).toBe(from);
  expect(scanStart(written)).toBe(to);
  expect(written.length - to).toBe(source.length - from);
  expect(Buffer.from(written.subarray(to)).equals(Buffer.from(source.subarray(from)))).toBe(true);
}

/** The offsets where two files of one length differ. */
function differences(a: Uint8Array, b: Uint8Array): number[] {
  expect(b.length).toBe(a.length);
  const at: number[] = [];
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) at.push(i);
  return at;
}

/** A segment's bytes: its marker, its length, then `payload`. */
function segment(marker: number, payload: number[]): number[] {
  const length = payload.length + 2;
  return [0xff, marker, length >> 8, length & 0xff, ...payload];
}

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

/** `bytes` with `added` put in at `at`. */
function insertAt(bytes: Uint8Array, at: number, added: number[]): Uint8Array {
  return new Uint8Array([...bytes.subarray(0, at), ...added, ...bytes.subarray(at)]);
}

/** Where an EXIF block's orientation value is, found without the module, in a file made here. */
function tagValueAt(bytes: Uint8Array): number {
  for (let at = 0; at + 12 <= bytes.length; at += 1) {
    const be = bytes[at] === 0x01 && bytes[at + 1] === 0x12 && bytes[at + 3] === 0x03;
    const le = bytes[at] === 0x12 && bytes[at + 1] === 0x01 && bytes[at + 2] === 0x03;
    if (be || le) return at + 8;
  }
  throw new Error('no tag');
}

const XMP = segment(0xe1, [...ascii('http://ns.adobe.com/xap/1.0/'), 0, ...ascii('<x:xmpmeta/>')]);

describe('the tag there', () => {
  it.each([
    ['quarters-at-1-mm.jpg', 'big-endian'],
    ['quarters-at-1-ii.jpg', 'little-endian'],
  ])('%s (%s): the two bytes of its value change, and nothing else', (file) => {
    const source = media(file);
    const at = tagValueAt(source);
    for (const value of TAG_VALUES) {
      const written = withOrientation(source, value)!;
      expect(written, `${value}`).not.toBeNull();
      expect(written.length).toBe(source.length);
      for (const offset of differences(source, written)) expect([at, at + 1]).toContain(offset);
      expect(readOrientation(written)).toBe(value);
      expectSameScan(source, written);
    }
    // 1 to 6: one byte of the two.
    expect(differences(source, withOrientation(source, 6)!)).toHaveLength(1);
  });

  it('writes the value in the file’s own byte order', () => {
    const be = withOrientation(media('quarters-at-1-mm.jpg'), 6)!;
    const le = withOrientation(media('quarters-at-1-ii.jpg'), 6)!;
    expect([...be.subarray(tagValueAt(be), tagValueAt(be) + 2)]).toEqual([0x00, 0x06]);
    expect([...le.subarray(tagValueAt(le), tagValueAt(le) + 2)]).toEqual([0x06, 0x00]);
  });

  it('writes over a value outside 1 to 8, which is read as 1', () => {
    const source = media('quarters-at-1-mm.jpg');
    const nine = source.slice();
    nine[tagValueAt(nine) + 1] = 9;
    expect(readOrientation(nine)).toBe(1);
    expect(readOrientation(withOrientation(nine, 8)!)).toBe(8);
  });

  it('does not change the file it is given', () => {
    const source = media('quarters-at-6.jpg');
    const copy = source.slice();
    withOrientation(source, 3);
    expect(source).toEqual(copy);
  });
});

describe('no EXIF block', () => {
  it('after a JFIF APP0: the least block is written in after it, and every other byte is the source’s', () => {
    const source = media('quarters.jpg');
    // SOI (2), then the JFIF APP0: its length, 16, from offset 4.
    expect([...source.subarray(2, 4)]).toEqual([0xff, 0xe0]);
    const after = 4 + ((source[4] << 8) | source[5]);
    const written = withOrientation(source, 6)!;
    expect(written.length).toBe(source.length + 36);
    expect(written).toEqual(insertAt(source, after, [...leastBlock(6)]));
    expect(readOrientation(written)).toBe(6);
    expectSameScan(source, written);
  });

  it('with no APP0: the least block is written in after SOI', () => {
    const source = media('quarters-bare.jpg');
    expect([...source.subarray(2, 4)]).toEqual([0xff, 0xdb]);
    const written = withOrientation(source, 5)!;
    expect(written).toEqual(insertAt(source, 2, [...leastBlock(5)]));
    expect(readOrientation(written)).toBe(5);
    expectSameScan(source, written);
  });

  it('after a JFIF APP0 and the JFXX APP0 that follows it', () => {
    const jfxx = segment(0xe0, [...ascii('JFXX'), 0, 0x10]);
    const source = insertAt(media('quarters.jpg'), 20, jfxx);
    const written = withOrientation(source, 3)!;
    expect(written).toEqual(insertAt(source, 20 + jfxx.length, [...leastBlock(3)]));
    expectSameScan(source, written);
  });

  it('before an XMP packet’s APP1, so it is the first APP1', () => {
    const source = insertAt(media('quarters.jpg'), 20, XMP);
    const written = withOrientation(source, 8)!;
    expect(written).toEqual(insertAt(source, 20, [...leastBlock(8)]));
    expect(readOrientation(written)).toBe(8);
    expectSameScan(source, written);
  });

  it('the least block: an APP1 of 36 bytes, a big-endian TIFF header, one entry', () => {
    expect([...leastBlock(6)]).toEqual([
      ...[0xff, 0xe1, 0x00, 0x22],
      ...ascii('Exif'),
      ...[0, 0],
      ...ascii('MM'),
      ...[0x00, 0x2a, 0x00, 0x00, 0x00, 0x08],
      ...[0x00, 0x01],
      ...[0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00],
      ...[0x00, 0x00, 0x00, 0x00],
    ]);
  });
});

describe('null, so the save encodes', () => {
  it.each([
    ['an EXIF block whose first directory has no tag', 'refuse-no-tag.jpg'],
    ['the tag as a LONG', 'refuse-tag-long.jpg'],
    ['a second EXIF block after the first', 'refuse-two-exif.jpg'],
    ['a first directory longer than its block', 'refuse-ifd-outside.jpg'],
    ['an XMP packet’s APP1 before the EXIF block', 'refuse-xmp-first.jpg'],
    ['a file cut short before its scan', 'refuse-cut-short.jpg'],
  ])('%s (%s)', (_, file) => {
    const source = media(file);
    for (const value of TAG_VALUES) expect(withOrientation(source, value), `${value}`).toBeNull();
  });

  /** The tagged file at 1 (big-endian), changed by `change`. */
  const changed = (change: (bytes: Uint8Array, tag: number) => void) => {
    const bytes = media('quarters-at-1-mm.jpg');
    change(bytes, tagValueAt(bytes) - 8);
    return bytes;
  };

  it.each<[string, Uint8Array]>([
    ['the tag as one SHORT of count 2', changed((b, entry) => (b[entry + 7] = 2))],
    ['the tag as one SSHORT', changed((b, entry) => (b[entry + 3] = 8))],
    ['the tag twice', changed((b, entry) => b.copyWithin(entry + 12, entry, entry + 12))],
    ['a byte order that is neither II nor MM', changed((b) => (b[30] = 0x58))],
    ['a TIFF header that is not 42', changed((b) => (b[33] = 43))],
    ['a first directory past the block', changed((b) => (b[37] = 0xf0))],
    ['a first directory inside the header', changed((b) => (b[37] = 4))],
    ['an EXIF block not followed by two zeros', changed((b) => (b[29] = 1))],
    ['a block whose length is past the file', changed((b) => (b[22] = 0xff))],
    ['a byte between segments that is not a marker', changed((b) => (b[20] = 0x00))],
  ])('%s', (_, bytes) => {
    expect(withOrientation(bytes, 6)).toBeNull();
  });

  it('a file that ends before its scan, or reaches EOI or another SOI first', () => {
    const source = media('quarters.jpg');
    const scan = lastSos(source);
    expect(withOrientation(source.subarray(0, scan), 6)).toBeNull();
    expect(withOrientation(insertAt(source, 20, [0xff, 0xd9]), 6)).toBeNull();
    expect(withOrientation(insertAt(source, 20, [0xff, 0xd8]), 6)).toBeNull();
  });

  it('bytes that are not a JPEG', () => {
    expect(withOrientation(new Uint8Array(), 6)).toBeNull();
    expect(withOrientation(media('quarters.png'), 6)).toBeNull();
  });

  it('a value outside 1 to 8', () => {
    expect(withOrientation(media('quarters.jpg'), 9 as TagValue)).toBeNull();
  });
});

describe('the file’s own value', () => {
  it.each([
    ['quarters.jpg', 1],
    ['quarters-at-1-mm.jpg', 1],
    ['quarters-at-3.jpg', 3],
    ['quarters-at-5.jpg', 5],
    ['quarters-at-6.jpg', 6],
    ['refuse-no-tag.jpg', 1],
  ])('%s is at %i', (file, value) => {
    expect(readOrientation(media(file))).toBe(value);
  });
});

describe('a transform saved by the tag', () => {
  /** The transform over the picture as shown: 80 × 120 for a file at 5 to 8. */
  const shown = (file: string) =>
    ['quarters-at-5.jpg', 'quarters-at-6.jpg'].includes(file)
      ? identity(80, 120)
      : identity(120, 80);

  it.each<[string, (t: Transform) => Transform, number]>([
    ['quarters.jpg', (t) => turn(t, 'right'), 6],
    ['quarters-bare.jpg', (t) => flip(t, 'across'), 2],
    ['quarters-at-1-ii.jpg', (t) => turn(t, 'left'), 8],
    ['quarters-at-6.jpg', (t) => turn(t, 'right'), 3],
    ['quarters-at-6.jpg', (t) => turn(t, 'left'), 1],
    ['quarters-at-3.jpg', (t) => flip(t, 'across'), 4],
    ['quarters-at-5.jpg', (t) => flip(t, 'down'), 8],
  ])('%s, edited, is written at the value laid on its own', (file, edit, value) => {
    const source = media(file);
    const written = turnedByTag(source, edit(shown(file)))!;
    expect(written).not.toBeNull();
    expect(readOrientation(written)).toBe(value);
    expectSameScan(source, written);
  });

  it('answers a file shown at the transform’s size, from every value and for every turn and flip', () => {
    const edits: ((t: Transform) => Transform)[] = [
      (t) => turn(t, 'right'),
      (t) => turn(turn(t, 'right'), 'right'),
      (t) => turn(t, 'left'),
      (t) => flip(t, 'across'),
      (t) => flip(t, 'down'),
      (t) => flip(turn(t, 'right'), 'across'),
      (t) => flip(turn(t, 'left'), 'across'),
    ];
    const files = [
      'quarters.jpg',
      'quarters-bare.jpg',
      'quarters-at-1-ii.jpg',
      'quarters-at-1-mm.jpg',
      'quarters-at-3.jpg',
      'quarters-at-5.jpg',
      'quarters-at-6.jpg',
    ];
    for (const file of files) {
      for (const edit of edits) {
        const t = edit(shown(file));
        const written = turnedByTag(media(file), t);
        expect(written, file).not.toBeNull();
        // Its stored size, laid by the tag it is written with, as a browser shows it.
        const { width, height } = readJpeg(written!);
        const laid = orientationOf(readOrientation(written!)).turns % 2 === 0;
        expect(laid ? [width, height] : [height, width], file).toEqual([t.width, t.height]);
      }
    }
  });

  it('nothing for no edit, a crop, or a resize', () => {
    const source = media('quarters-at-6.jpg');
    const t = identity(80, 120);
    expect(turnedByTag(source, t)).toBeNull();
    expect(
      turnedByTag(source, crop(turn(t, 'right'), { x: 0, y: 0, width: 60, height: 80 }))
    ).toBeNull();
    expect(turnedByTag(source, resize(turn(t, 'right'), 60, 40))).toBeNull();
  });

  it('nothing where the picture as decoded is not the stored one laid by its tag', () => {
    // At 6 the picture is shown 80 × 120; a source of 120 × 80 was read another way.
    expect(turnedByTag(media('quarters-at-6.jpg'), turn(identity(120, 80), 'right'))).toBeNull();
  });

  it('nothing where the tag cannot be set', () => {
    expect(turnedByTag(media('refuse-no-tag.jpg'), turn(identity(120, 80), 'right'))).toBeNull();
  });
});
