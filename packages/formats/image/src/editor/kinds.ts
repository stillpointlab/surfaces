// What can be saved of a picture, by what its bytes say it is: the one table the
// editor reads, and the README's table is tested against. Adding a kind the
// browsers learn to write is a row here and a test, not a branch in the editor.

import { MAX_SIDE, overBound } from '../shared/bound';
import { type Header, readHeader, type Signature } from '../shared/headers';

import { words } from './words';

import type { Verdict } from '../shared/read';
import type { BytesSaves } from '@stillpointlab/common-format';

// The bound, shared with the preview.
export { FIRST_BYTES, MAX_PIXELS, MAX_SIDE, overBound } from '../shared/bound';

/** The most bytes of a file the editor reads: a longer file is refused, and not read whole. */
export const MAX_BYTES = 512 * 1024 * 1024;

/** How a picture is written: the type asked of the browser, and the quality passed with it. */
export interface Writing {
  /** What the type is called in words. */
  name: string;
  type: 'image/jpeg' | 'image/png' | 'image/webp';
  /**
   * Passed every time, since a browser's default differs by call. PNG ignores it;
   * WebP at 1 is lossless.
   */
  quality: number;
  /** The ending a file of this type has, for a copy where the name gives none. */
  ending: string;
  /**
   * The longest side a save writes of this type. Chromium's encoders cut a
   * WebP to 16,383 pixels a side and a JPEG to 65,500, with no error, so a
   * resize refuses a side past it; a PNG's is the editor's own bound.
   */
  longest: number;
}

export const JPEG: Writing = {
  name: 'JPEG',
  type: 'image/jpeg',
  quality: 0.92,
  ending: '.jpg',
  longest: 65_500,
};
export const PNG: Writing = {
  name: 'PNG',
  type: 'image/png',
  quality: 1,
  ending: '.png',
  longest: MAX_SIDE,
};
export const WEBP_LOSSLESS: Writing = {
  name: 'WebP',
  type: 'image/webp',
  quality: 1,
  ending: '.webp',
  longest: 16_383,
};
export const WEBP_LOSSY: Writing = {
  name: 'WebP',
  type: 'image/webp',
  quality: 0.92,
  ending: '.webp',
  longest: 16_383,
};

/** The kind a file's first bytes name, for each type a save writes. */
const SIGNATURES: Record<Writing['type'], Signature> = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export type RowId =
  | 'jpeg'
  | 'png'
  | 'webp-lossless'
  | 'webp-lossy'
  | 'png-16'
  | 'copied'
  | 'unwritten'
  | 'moving'
  | 'too-large'
  | 'svg'
  | 'unreadable';

/** One row of the table: a kind of file, what it offers, and how it is written. */
export interface KindRow {
  id: RowId;
  /** What the file is, in the README's words. */
  file: string;
  /** Over the file (and a copy beside it), a copy alone, or nothing. */
  saves: 'over' | 'copy' | 'none';
  /** How a save writes it; `null` where nothing is saved. */
  writes: Writing | null;
  /** How it is written, or why it is not, in the README's words. */
  written: string;
  /** Why it offers a copy alone, or nothing: the README's lists. */
  why?: string;
}

export const KINDS: readonly KindRow[] = [
  {
    id: 'jpeg',
    file: 'a JPEG',
    saves: 'over',
    writes: JPEG,
    // A turn or a flip alone is `jpeg-tag.ts`'s, and encodes where the tag cannot be set.
    written:
      'JPEG at 0.92, no side over 65,500; turned or flipped alone, its own bytes with the orientation tag set',
  },
  {
    id: 'png',
    file: 'a PNG of 8 bits a channel, or fewer',
    saves: 'over',
    writes: PNG,
    written: 'PNG, no side over 65,535',
  },
  {
    id: 'webp-lossless',
    file: 'a WebP, lossless (a `VP8L` chunk)',
    saves: 'over',
    writes: WEBP_LOSSLESS,
    written: 'WebP at 1, which is lossless; no side over 16,383',
  },
  {
    id: 'webp-lossy',
    file: 'a WebP, lossy',
    saves: 'over',
    writes: WEBP_LOSSY,
    written: 'WebP at 0.92, no side over 16,383',
  },
  {
    id: 'png-16',
    file: 'a PNG of 16 bits a channel',
    saves: 'copy',
    writes: PNG,
    written: 'PNG of 8 bits, no side over 65,535',
    why: 'the browser reads it as 8 bits a channel, so a save over it would drop half of each sample',
  },
  {
    id: 'copied',
    file: 'a GIF, an AVIF, a BMP',
    saves: 'copy',
    writes: PNG,
    written: 'PNG, no side over 65,535',
    why: 'the browsers cannot write it (Chromium writes no GIF, AVIF or BMP, and a save must not depend on the browser)',
  },
  {
    // Not a row a header gives: the editor puts a JPEG or a WebP here once the browser
    // it runs in has shown that it writes none (`canWrite`, in `picture.ts`).
    id: 'unwritten',
    file: 'a JPEG or a WebP, in a browser that cannot write it',
    saves: 'copy',
    writes: PNG,
    written: 'PNG, no side over 65,535',
    why: 'the browser it is open in cannot write it (Safari writes no WebP, and answers a PNG where one is asked for), which the editor asks once it has read the file, so the save is not refused after the edits are made',
  },
  {
    id: 'moving',
    file: 'moving (more than one frame), any kind',
    saves: 'none',
    writes: null,
    written: 'not edited: the editor says why',
    why: 'a canvas holds its first frame alone, so a save would write that frame as a still',
  },
  {
    id: 'too-large',
    file: 'over 512 MiB, or over 100 megapixels, or a side over 65,535',
    saves: 'none',
    writes: null,
    written: 'not opened: the editor says why',
    why: 'it is past the bound: its length is counted as it is read, and its size checked from its header before it is decoded and from the decoded picture after',
  },
  {
    id: 'svg',
    file: 'an SVG',
    saves: 'none',
    writes: null,
    written: 'not edited here: see below',
    why: 'an SVG is shapes and text, and is edited as its source',
  },
  {
    id: 'unreadable',
    file: 'not a kind named here, or cut short',
    saves: 'none',
    writes: null,
    written: 'not opened: the editor says why',
    why: 'its header gives no kind known here, or no size',
  },
];

/** The table's row by its id. */
export function rowById(id: RowId): KindRow {
  return KINDS.find((row) => row.id === id)!;
}

/**
 * Whether a picture of this size is past what a save as `writing` can write:
 * the editor's bound, or a side past the type's longest. What a resize refuses.
 */
export function overWriting(writing: Writing, width: number, height: number): boolean {
  return overBound(width, height) || width > writing.longest || height > writing.longest;
}

/**
 * Why the file a browser wrote as `writing` is not the picture asked for, in
 * words a host may show, or `null` where it is: its first bytes, read as the
 * editor reads a file it opens, name the kind asked and give the size asked,
 * `width` × `height`. An encoder may cut a picture with no error (Chromium's
 * WebP and JPEG past their longest side), and the file must not be written.
 */
export function writtenProblem(
  bytes: Uint8Array,
  writing: Writing,
  width: number,
  height: number
): string | null {
  const header = readHeader(bytes);
  if (
    header?.kind !== SIGNATURES[writing.type] ||
    header.width === null ||
    header.height === null
  ) {
    return words.wroteUnread(writing.name);
  }
  if (header.width === width && header.height === height) return null;
  return words.wroteSize(writing.name, width, height, header.width, header.height);
}

/**
 * What a file's first bytes, as far as they have come, say before the rest is
 * read: `refuse` where they give a size past the bound, or, once `enough` have
 * come, name no kind known here. Each is what the whole file's header would say,
 * since a header reader answers a size only from bytes it has whole. `read`
 * where they give a size within the bound, or name a kind whose size comes later
 * (a JPEG's frame header past a large EXIF block, a GIF's first frame past long
 * extensions), or an SVG; `more` while they may yet say.
 */
export function firstBytesVerdict(bytes: Uint8Array, enough: boolean): Verdict {
  const header = readHeader(bytes);
  if (!header) return enough ? 'refuse' : 'more';
  if (header.kind === 'svg') return 'read';
  if (header.width === null || header.height === null) return enough ? 'read' : 'more';
  return overBound(header.width, header.height) ? 'refuse' : 'read';
}

/**
 * Whether a file of this kind may move, and so has its frames counted: a GIF,
 * a PNG and a WebP. Counted from its bytes (`framesIn`), and asked of
 * `ImageDecoder` where they say it is still.
 */
export function mayMove(header: Header): boolean {
  return header.kind === 'gif' || header.kind === 'png' || header.kind === 'webp';
}

/**
 * The row a file's header puts it in: its kind, then its size against the
 * bound, then whether it moves (`moving`, counted from its bytes after the size
 * check), then what its kind's row needs (a PNG's bit depth, a WebP's chunk).
 */
export function rowOf(header: Header | null, moving = false): KindRow {
  if (!header) return rowById('unreadable');
  if (header.kind === 'svg') return rowById('svg');
  const { width, height } = header;
  if (width === null || height === null) return rowById('unreadable');
  if (overBound(width, height)) return rowById('too-large');
  if (moving || header.sequence) return rowById('moving');
  switch (header.kind) {
    case 'jpeg':
      return rowById('jpeg');
    case 'png':
      return rowById(header.bitDepth === 16 ? 'png-16' : 'png');
    case 'webp':
      return rowById(header.lossless ? 'webp-lossless' : 'webp-lossy');
    default:
      return rowById('copied');
  }
}

const NO_SAVES: BytesSaves = { over: false, copy: null };

/**
 * What a file of this row, named `name`, offers: over it and a copy with the
 * name's own ending as written (`.JPG`, `.jpeg`), or the type's where the name
 * has none; a copy alone as the type it is written as; or nothing.
 */
export function savesOf(row: KindRow, name: string): BytesSaves {
  if (row.saves === 'none' || !row.writes) return { ...NO_SAVES };
  if (row.saves === 'copy') return { over: false, copy: row.writes.ending };
  return { over: true, copy: endingOf(name) || row.writes.ending };
}

/** A name's ending as it has it, with its dot (`photo.JPG` → `.JPG`), or `''`. */
export function endingOf(name: string): string {
  const file = name.slice(name.lastIndexOf('/') + 1);
  const dot = file.lastIndexOf('.');
  return dot === -1 ? '' : file.slice(dot);
}
