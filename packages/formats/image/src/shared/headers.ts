// What a picture's first bytes say it is, read with no DOM and nothing decoded:
// the kind by its signature, and its size by its header. The editor reads these
// before it decodes anything, so a picture over the bound is refused before it
// can take the memory a decode would. It checks the decoded picture's size
// after, for a header that says less than a browser decodes. The preview reads
// them from a file's first bytes before it shows the picture.
//
// Each reader takes the file's bytes and answers what it found, or `null` for a
// size the header does not give (a file cut short, a field out of place).

/** The kinds a file's signature names. */
export type Signature = 'jpeg' | 'png' | 'gif' | 'webp' | 'avif' | 'bmp' | 'svg';

/** What the header says: the kind, its size where it gives one, and what the kind's row needs. */
export interface Header {
  kind: Signature;
  /** The stored size, in pixels, or `null` when the header does not give it. */
  width: number | null;
  height: number | null;
  /** A PNG's bits a sample (1, 2, 4, 8 or 16). */
  bitDepth?: number;
  /** A WebP whose picture is a `VP8L` chunk: written at quality 1, it stays lossless. */
  lossless?: boolean;
  /** An AVIF whose brand is an image sequence (`avis`): it moves. */
  sequence?: boolean;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** The kind and size the file's first bytes say, or `null` when they name no kind known here. */
export function readHeader(bytes: Uint8Array): Header | null {
  if (startsWith(bytes, PNG_SIGNATURE)) return readPng(bytes);
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return readJpeg(bytes);
  if (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a') return readGif(bytes);
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return readWebp(bytes);
  if (ascii(bytes, 4, 4) === 'ftyp' && isAvifBrand(bytes)) return readAvif(bytes);
  if (ascii(bytes, 0, 2) === 'BM') return readBmp(bytes);
  if (looksLikeSvg(bytes)) return { kind: 'svg', width: null, height: null };
  return null;
}

/** A PNG: the size and bit depth from its first chunk, `IHDR`. */
export function readPng(bytes: Uint8Array): Header {
  const header: Header = { kind: 'png', width: null, height: null };
  // The signature (8), then IHDR's length (4) and type (4), then its fields.
  if (ascii(bytes, 12, 4) !== 'IHDR' || bytes.length < 25) return header;
  header.width = positive(u32be(bytes, 16));
  header.height = positive(u32be(bytes, 20));
  header.bitDepth = bytes[24];
  return header;
}

/** Start-of-frame markers: every SOF but DHT (C4), JPG (C8) and DAC (CC). */
const SOF = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);

/**
 * A JPEG: the size from its frame header, found by walking the segments before
 * it. A height of 0 (given later, by a DNL segment) is a size the header does
 * not give. The size is the stored one: the orientation tag may turn it.
 */
export function readJpeg(bytes: Uint8Array): Header {
  const header: Header = { kind: 'jpeg', width: null, height: null };
  let at = 2;
  while (at + 4 <= bytes.length) {
    if (bytes[at] !== 0xff) return header;
    const marker = bytes[at + 1];
    // Fill bytes before a marker.
    if (marker === 0xff) {
      at += 1;
      continue;
    }
    // Markers that stand alone, with no length.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2;
      continue;
    }
    // The end of the picture or the start of its data, before any frame header.
    if (marker === 0xd9 || marker === 0xda) return header;
    const length = u16be(bytes, at + 2);
    if (length < 2) return header;
    if (SOF.has(marker)) {
      if (at + 9 > bytes.length) return header;
      header.height = positive(u16be(bytes, at + 5));
      header.width = positive(u16be(bytes, at + 7));
      return header;
    }
    at += 2 + length;
  }
  return header;
}

/**
 * A GIF: the larger of its logical screen and how far its first frame reaches
 * (the frame's left plus its width, its top plus its height), each side. The
 * frame may be larger than the screen, and the browsers decode it then at more
 * than the screen says. Tried in Chromium 159 and Firefox 159, which agree in
 * `createImageBitmap`, an `<img>` and `ImageDecoder`: Chromium decodes at that
 * larger size, each side, the frame at its place. Firefox decodes at the
 * frame's own size, its place dropped, where the frame is wider or taller than
 * the screen or the file is a GIF87a, and at the screen's otherwise, cutting a
 * frame that reaches past it. So the answer is Chromium's size, and Firefox's
 * is never past it.
 *
 * The frame's descriptor comes after the screen's fields, the global colour
 * table (at most 768 bytes), and any extensions (a comment, an application's
 * block, a frame's timing), each of sub-blocks of any number. The editor gives
 * the whole file, so the walk is bounded by its bytes alone: each step moves on
 * by at least one byte, and none reads past the end. A file cut before the
 * descriptor's size, a block of no kind a GIF has, or the end of the file
 * before any frame gives no size, as a cut file of any kind does.
 */
export function readGif(bytes: Uint8Array): Header {
  const header: Header = { kind: 'gif', width: null, height: null };
  if (bytes.length < 13) return header;
  // The flags after the screen's size: whether a global colour table follows, and its size.
  const flags = bytes[10];
  let at = 13 + (flags & 0x80 ? 3 * (2 << (flags & 7)) : 0);
  // An extension: 0x21 and its label, then sub-blocks, each its length and its bytes, to a 0.
  while (bytes[at] === 0x21) {
    at += 2;
    while (at < bytes.length && bytes[at] !== 0) at += 1 + bytes[at];
    at += 1;
  }
  // The image descriptor: 0x2C, then the frame's left, top, width and height.
  if (bytes[at] !== 0x2c || at + 9 > bytes.length) return header;
  header.width = positive(Math.max(u16le(bytes, 6), u16le(bytes, at + 1) + u16le(bytes, at + 5)));
  header.height = positive(Math.max(u16le(bytes, 8), u16le(bytes, at + 3) + u16le(bytes, at + 7)));
  return header;
}

/**
 * A BMP: the size from its information header. The old 12-byte header has
 * 16-bit sides; every later one has 32-bit sides, the height negative for a
 * picture stored top down.
 */
export function readBmp(bytes: Uint8Array): Header {
  const header: Header = { kind: 'bmp', width: null, height: null };
  if (bytes.length < 18) return header;
  const size = u32le(bytes, 14);
  if (size === 12) {
    if (bytes.length < 22) return header;
    header.width = positive(u16le(bytes, 18));
    header.height = positive(u16le(bytes, 20));
  } else if (size >= 40) {
    if (bytes.length < 26) return header;
    header.width = positive(i32le(bytes, 18));
    header.height = positive(Math.abs(i32le(bytes, 22)));
  }
  return header;
}

/**
 * A WebP: the size from its first chunk, and whether it is lossless (its
 * picture is a `VP8L` chunk). A `VP8X` file (with alpha, metadata or frames)
 * gives the canvas's size, and the picture's chunk is found among those after it.
 */
export function readWebp(bytes: Uint8Array): Header {
  const header: Header = { kind: 'webp', width: null, height: null };
  const first = ascii(bytes, 12, 4);
  if (first === 'VP8 ') {
    header.lossless = false;
    // The frame tag (3 bytes), the start code 9D 01 2A, then 14-bit sides.
    if (bytes.length < 30 || !startsWith(bytes.subarray(23), [0x9d, 0x01, 0x2a])) return header;
    header.width = positive(u16le(bytes, 26) & 0x3fff);
    header.height = positive(u16le(bytes, 28) & 0x3fff);
  } else if (first === 'VP8L') {
    header.lossless = true;
    // The signature 0x2F, then the sides less one, 14 bits each, little-endian.
    if (bytes.length < 25 || bytes[20] !== 0x2f) return header;
    const bits = u32le(bytes, 21);
    header.width = (bits & 0x3fff) + 1;
    header.height = ((bits >>> 14) & 0x3fff) + 1;
  } else if (first === 'VP8X') {
    if (bytes.length < 30) return header;
    header.width = u24le(bytes, 24) + 1;
    header.height = u24le(bytes, 27) + 1;
    const picture = webpChunks(bytes).find((type) => type === 'VP8L' || type === 'VP8 ');
    if (picture) header.lossless = picture === 'VP8L';
  }
  return header;
}

/** The types of a WebP's chunks after its first, as far as the bytes hold them. */
function webpChunks(bytes: Uint8Array): string[] {
  const types: string[] = [];
  let at = 12;
  while (at + 8 <= bytes.length) {
    types.push(ascii(bytes, at, 4));
    // A chunk's data is padded to an even length.
    const size = u32le(bytes, at + 4);
    at += 8 + size + (size % 2);
  }
  return types.slice(1);
}

/** Whether an ISO file's `ftyp` names AVIF, as its major brand or a compatible one. */
function isAvifBrand(bytes: Uint8Array): boolean {
  return avifBrands(bytes).some((brand) => brand === 'avif' || brand === 'avis');
}

function avifBrands(bytes: Uint8Array): string[] {
  const size = u32be(bytes, 0);
  if (size < 16 || size > bytes.length) return [];
  const brands = [ascii(bytes, 8, 4)];
  for (let at = 16; at + 4 <= size; at += 4) brands.push(ascii(bytes, at, 4));
  return brands;
}

/**
 * An AVIF: the size from its `ispe` boxes (in `meta`, `iprp`, `ipco`). A grid
 * picture's tiles have their own, smaller ones, so the largest is the
 * picture's. Its major brand `avis` is an image sequence.
 */
export function readAvif(bytes: Uint8Array): Header {
  const header: Header = { kind: 'avif', width: null, height: null };
  header.sequence = ascii(bytes, 8, 4) === 'avis';
  let best: [number, number] | null = null;
  const meta = boxes(bytes, 0, bytes.length).find((box) => box.type === 'meta');
  // `meta` is a full box: its version and flags come before its children.
  const iprp = meta && boxes(bytes, meta.start + 4, meta.end).find((box) => box.type === 'iprp');
  const ipco = iprp && boxes(bytes, iprp.start, iprp.end).find((box) => box.type === 'ipco');
  for (const box of ipco ? boxes(bytes, ipco.start, ipco.end) : []) {
    if (box.type !== 'ispe' || box.end - box.start < 12) continue;
    const size: [number, number] = [u32be(bytes, box.start + 4), u32be(bytes, box.start + 8)];
    if (!best || size[0] * size[1] > best[0] * best[1]) best = size;
  }
  if (best) {
    header.width = positive(best[0]);
    header.height = positive(best[1]);
  }
  return header;
}

interface Box {
  type: string;
  /** Where its contents start and end, after its size and type. */
  start: number;
  end: number;
}

/** The ISO boxes between `from` and `to`, as far as the bytes hold them whole. */
function boxes(bytes: Uint8Array, from: number, to: number): Box[] {
  const found: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    let size = u32be(bytes, at);
    let start = at + 8;
    if (size === 1) {
      if (at + 16 > to) break;
      // A 64-bit size: a picture's header boxes are never past 4 GiB.
      size = u32be(bytes, at + 8) * 2 ** 32 + u32be(bytes, at + 12);
      start = at + 16;
    } else if (size === 0) {
      size = to - at;
    }
    if (size < start - at || at + size > to) break;
    found.push({ type: ascii(bytes, at + 4, 4), start, end: at + size });
    at += size;
  }
  return found;
}

/** An SVG: text whose first tag, past a declaration, comments and a doctype, is `<svg`. */
function looksLikeSvg(bytes: Uint8Array): boolean {
  let text = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(0, 4096));
  text = text.replace(/^\uFEFF/, '').trimStart();
  for (;;) {
    const skipped = text
      .replace(/^<\?[\s\S]*?\?>/, '')
      .replace(/^<!--[\s\S]*?-->/, '')
      .replace(/^<!DOCTYPE[^>[]*(\[[\s\S]*?\])?\s*>/i, '')
      .trimStart();
    if (skipped === text) break;
    text = skipped;
  }
  return /^<svg[\s>/]/.test(text);
}

function startsWith(bytes: Uint8Array, prefix: readonly number[]): boolean {
  return prefix.length <= bytes.length && prefix.every((byte, index) => bytes[index] === byte);
}

function ascii(bytes: Uint8Array, at: number, length: number): string {
  if (at + length > bytes.length) return '';
  return String.fromCharCode(...bytes.subarray(at, at + length));
}

/** A side of 0 is no size. */
function positive(value: number): number | null {
  return value > 0 ? value : null;
}

const u16be = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1];
const u16le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u24le = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16);
const u32be = (b: Uint8Array, at: number) =>
  ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0;
const u32le = (b: Uint8Array, at: number) =>
  (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
const i32le = (b: Uint8Array, at: number) =>
  b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24);
