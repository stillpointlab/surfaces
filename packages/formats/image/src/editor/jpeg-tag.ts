// A JPEG's orientation tag, read and set in its bytes, with no DOM and nothing
// decoded. A JPEG that is only turned or flipped is saved as its own bytes with
// the tag set: the scan, and everything the camera wrote, stay as they were.
//
// Where it cannot be sure what a browser will read, it answers `null`, and the
// save encodes as any other edit does.

import { readJpeg } from '../shared/headers';

import {
  isOrientationAlone,
  isTagValue,
  laidOn,
  orientationOf,
  type TagValue,
} from './orientation-tag';

import type { Transform } from './transform';

/** `Exif` and two zero bytes: how an EXIF block's `APP1` segment begins. */
const EXIF = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
const JFIF = [0x4a, 0x46, 0x49, 0x46, 0x00];
const ORIENTATION = 0x0112;
const SHORT = 3;

/** What a walk of the segments before the scan found. */
interface Walk {
  /** Where the scan starts: its `SOS` marker. */
  scan: number;
  /** Where a new EXIF block goes: after `SOI`, and after a JFIF `APP0` the file begins with. */
  insert: number;
  /** The EXIF block's `APP1` segment, from its marker to its end, where there is one. */
  exif: { start: number; end: number } | null;
}

/** The tag as found in an EXIF block: where its value is, and its byte order. */
interface Tag {
  at: number;
  little: boolean;
  value: number;
}

/**
 * The segments from `SOI` to the start of the scan, or `null` where they cannot
 * be walked there: a byte that is not a marker, a marker with no length, a
 * length past the file's end, the file's end first. A second EXIF block is
 * `null`, and so is an EXIF block after another `APP1` (an XMP packet): Firefox
 * reads the first `APP1` alone, and Chromium the first EXIF block, so the two
 * would not show the file the same way.
 */
function walk(bytes: Uint8Array): Walk | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let at = 2;
  let insert = 2;
  let exif: Walk['exif'] = null;
  let otherApp1 = false;
  while (at + 2 <= bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    // A fill byte before a marker.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    if (marker === 0xda) return at + 4 <= bytes.length ? { scan: at, insert, exif } : null;
    // A marker with no length (SOI, EOI, RSTn, TEM) or none at all: not one a header holds.
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) return null;
    if (at + 4 > bytes.length) return null;
    const length = u16(bytes, at + 2, false);
    const end = at + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    // The JFIF APP0 the file begins with, and an APP0 straight after it (a JFXX extension).
    if (marker === 0xe0 && at === insert && (insert > 2 || startsWith(bytes, at + 4, end, JFIF))) {
      insert = end;
    }
    if (marker === 0xe1) {
      if (startsWith(bytes, at + 4, end, EXIF.slice(0, 4))) {
        if (exif || otherApp1) return null;
        exif = { start: at, end };
      } else otherApp1 = true;
    }
    at = end;
  }
  return null;
}

/**
 * The orientation tag in an EXIF block's first directory: found, `'none'` where
 * the directory has no tag, or `null` where the block is not what its own
 * lengths say, or the tag is there in a shape other than one SHORT, or twice.
 */
function readTag(bytes: Uint8Array, block: { start: number; end: number }): Tag | 'none' | null {
  const tiff = block.start + 4 + EXIF.length;
  const end = block.end;
  if (!startsWith(bytes, block.start + 4, end, EXIF) || tiff + 8 > end) return null;
  const order = String.fromCharCode(bytes[tiff], bytes[tiff + 1]);
  if (order !== 'II' && order !== 'MM') return null;
  const little = order === 'II';
  if (u16(bytes, tiff + 2, little) !== 42) return null;
  const first = u32(bytes, tiff + 4, little);
  if (first < 8 || tiff + first + 2 > end) return null;
  const count = u16(bytes, tiff + first, little);
  const entries = tiff + first + 2;
  // The entries, then the next directory's offset.
  if (entries + 12 * count + 4 > end) return null;
  let found: Tag | null = null;
  for (let index = 0; index < count; index += 1) {
    const entry = entries + 12 * index;
    if (u16(bytes, entry, little) !== ORIENTATION) continue;
    if (found) return null;
    if (u16(bytes, entry + 2, little) !== SHORT || u32(bytes, entry + 4, little) !== 1) return null;
    found = { at: entry + 8, little, value: u16(bytes, entry + 8, little) };
  }
  return found ?? 'none';
}

/** Where the scan starts (its `SOS` marker), or `null` where the segments cannot be walked there. */
export function scanStart(bytes: Uint8Array): number | null {
  return walk(bytes)?.scan ?? null;
}

/**
 * The file's own orientation: the tag's value where it is there as one SHORT in
 * the EXIF block, and 1 where there is no tag, or a value outside 1 to 8, as the
 * browsers read it. Where `withOrientation` refuses a file, a browser may read
 * it another way.
 */
export function readOrientation(bytes: Uint8Array): TagValue {
  const found = walk(bytes);
  const tag = found?.exif ? readTag(bytes, found.exif) : null;
  return tag && tag !== 'none' && isTagValue(tag.value) ? tag.value : 1;
}

/**
 * The file's bytes with its orientation tag set to `value`, or `null` where it
 * will not write. The tag there: its two bytes written over, and the length the
 * same. No EXIF block: the least that holds the tag is written in, after `SOI`
 * and after a JFIF `APP0` the file begins with. `null` where the EXIF block has
 * no tag in its first directory, where the segments cannot be walked to the
 * scan or the block is not what its own lengths say, where the tag is in a
 * shape other than one SHORT, where a second EXIF block follows the first, and
 * where another `APP1` (an XMP packet) comes before the EXIF block.
 * Every byte outside the one `APP1` segment written or changed is the source's.
 */
export function withOrientation(
  bytes: Uint8Array,
  value: TagValue
): Uint8Array<ArrayBuffer> | null {
  if (!isTagValue(value)) return null;
  const found = walk(bytes);
  if (!found) return null;
  if (!found.exif) {
    const block = leastBlock(value);
    const out = new Uint8Array(bytes.length + block.length);
    out.set(bytes.subarray(0, found.insert));
    out.set(block, found.insert);
    out.set(bytes.subarray(found.insert), found.insert + block.length);
    return out;
  }
  const tag = readTag(bytes, found.exif);
  if (!tag || tag === 'none') return null;
  const out = bytes.slice();
  out[tag.at] = tag.little ? value : 0;
  out[tag.at + 1] = tag.little ? 0 : value;
  return out;
}

/**
 * An `APP1` segment that holds the tag alone: `Exif` and two zeros, a TIFF
 * header (big-endian, its first directory at 8), and a directory of one entry
 * and no next one. 36 bytes.
 */
export function leastBlock(value: TagValue): Uint8Array {
  // prettier-ignore
  return new Uint8Array([
    0xff, 0xe1, 0x00, 0x22, // APP1, its length (34)
    ...EXIF,
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // MM, 42, the first directory at 8
    0x00, 0x01, // one entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, value, 0x00, 0x00, // 0x0112, SHORT, 1, the value
    0x00, 0x00, 0x00, 0x00, // no next directory
  ]);
}

/**
 * The bytes a JPEG is saved as where the transform is an orientation alone: its
 * own, with the tag set to the file's orientation followed by the editor's.
 * `null` where it is not an orientation alone, where the tag cannot be set
 * (`withOrientation`), or where the picture as decoded is not the stored one
 * laid by the tag read here: then the browser read the file another way.
 */
export function turnedByTag(bytes: Uint8Array, t: Transform): Uint8Array<ArrayBuffer> | null {
  if (!isOrientationAlone(t)) return null;
  const own = readOrientation(bytes);
  const { width, height } = readJpeg(bytes);
  if (width === null || height === null) return null;
  const [shownWidth, shownHeight] =
    orientationOf(own).turns % 2 === 0 ? [width, height] : [height, width];
  if (shownWidth !== t.source.width || shownHeight !== t.source.height) return null;
  return withOrientation(bytes, laidOn(own, t.orientation));
}

function startsWith(
  bytes: Uint8Array,
  at: number,
  end: number,
  prefix: readonly number[]
): boolean {
  return at + prefix.length <= end && prefix.every((byte, index) => bytes[at + index] === byte);
}

function u16(bytes: Uint8Array, at: number, little: boolean): number {
  return little ? bytes[at] | (bytes[at + 1] << 8) : (bytes[at] << 8) | bytes[at + 1];
}

function u32(bytes: Uint8Array, at: number, little: boolean): number {
  const [a, b, c, d] = little
    ? [bytes[at + 3], bytes[at + 2], bytes[at + 1], bytes[at]]
    : [bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]];
  return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
}
