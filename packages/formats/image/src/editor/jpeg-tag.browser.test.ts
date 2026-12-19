// A JPEG turned or flipped alone is saved as its own bytes with the orientation
// tag set, on the four-quarter JPEG (stored red, green / blue, white; 120 × 80):
// for each of the eight orientations the editor can reach, what is written
// decodes to the expected corners, and its scan is the source's, so nothing was
// encoded. A file that starts at 3, 5 or 6 is turned on top of its own tag. A
// turn with a crop, and a turn of a file whose EXIF block has no tag, are
// encodes with no tag; four turns are nothing to save.
import { afterEach, describe, expect, it } from 'vitest';

import { readOrientation } from './jpeg-tag';

import './index';

import type { ImageEditor } from './image-editor';

const media = (name: string) => new URL(`../../dev/media/${name}`, import.meta.url).href;

const RED = [255, 0, 0];
const GREEN = [0, 255, 0];
const BLUE = [0, 0, 255];
const WHITE = [255, 255, 255];

afterEach(() => document.body.replaceChildren());

async function opened(file: string) {
  const el = document.createElement('image-editor') as ImageEditor;
  el.style.width = '640px';
  el.style.height = '480px';
  document.body.append(el);
  el.setSource(media(file), file);
  await el.whenReady();
  return el;
}

const tool = (el: ImageEditor, name: string) =>
  el.shadowRoot!.querySelector<HTMLButtonElement>(`.image-editor__tool[name="${name}"]`)!;

const bytesOf = async (blob: Blob) => new Uint8Array(await blob.arrayBuffer());
const fileBytes = async (file: string) => bytesOf(await (await fetch(media(file))).blob());

/**
 * Where the scan starts, found without the module: the last `FF DA`. Inside a
 * scan `FF` is followed only by `00` or a restart marker, and these files have
 * one scan.
 */
function lastSos(bytes: Uint8Array): number {
  for (let at = bytes.length - 2; at >= 0; at -= 1) {
    if (bytes[at] === 0xff && bytes[at + 1] === 0xda) return at;
  }
  return -1;
}

/** Whether the bytes from the scan's start to the end are the source's: nothing was encoded. */
function sameScan(source: Uint8Array, written: Uint8Array): boolean {
  const from = lastSos(source);
  const to = lastSos(written);
  if (written.length - to !== source.length - from) return false;
  return written.subarray(to).every((byte, index) => byte === source[from + index]);
}

/** Whether the bytes hold an EXIF block at all. */
function hasExif(bytes: Uint8Array): boolean {
  const text = String.fromCharCode(...bytes.subarray(0, Math.min(bytes.length, 4096)));
  return text.includes('Exif\0\0');
}

/**
 * The decoded size and the four corners (top left, top right, bottom left,
 * bottom right), each named by the pure colour it is near: a JPEG's corners are
 * within a few levels of it.
 */
async function corners(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext('2d')!;
  context.drawImage(bitmap, 0, 0);
  const { width, height } = bitmap;
  bitmap.close();
  const named = (x: number, y: number) => {
    const pixel = [...context.getImageData(x, y, 1, 1).data.subarray(0, 3)];
    const colour = [RED, GREEN, BLUE, WHITE].find((pure) =>
      pure.every((value, channel) => Math.abs(value - pixel[channel]) <= 24)
    );
    return colour ?? pixel;
  };
  return {
    size: [width, height],
    corners: [named(2, 2), named(width - 3, 2), named(2, height - 3), named(width - 3, height - 3)],
  };
}

/** The corners the stored four quarters show at each value of the tag. */
const AT = {
  1: { size: [120, 80], corners: [RED, GREEN, BLUE, WHITE] },
  2: { size: [120, 80], corners: [GREEN, RED, WHITE, BLUE] },
  3: { size: [120, 80], corners: [WHITE, BLUE, GREEN, RED] },
  4: { size: [120, 80], corners: [BLUE, WHITE, RED, GREEN] },
  5: { size: [80, 120], corners: [RED, BLUE, GREEN, WHITE] },
  6: { size: [80, 120], corners: [BLUE, RED, WHITE, GREEN] },
  7: { size: [80, 120], corners: [WHITE, GREEN, BLUE, RED] },
  8: { size: [80, 120], corners: [GREEN, WHITE, RED, BLUE] },
} as const;

describe('turned or flipped alone: its own bytes with the tag set', () => {
  it.each([
    [2, ['flip-across']],
    [3, ['turn-right', 'turn-right']],
    [4, ['flip-down']],
    [5, ['flip-across', 'turn-left']],
    [6, ['turn-right']],
    [7, ['flip-across', 'turn-right']],
    [8, ['turn-left']],
  ] as const)('at %i: the corners, and the scan is the source’s', async (value, steps) => {
    const source = await fileBytes('quarters.jpg');
    const el = await opened('quarters.jpg');
    for (const step of steps) tool(el, step).click();
    const over = await el.getBytes('over');
    const copy = await el.getBytes('copy');
    const written = await bytesOf(over.bytes);
    expect(over.bytes.type).toBe('image/jpeg');
    expect(await corners(over.bytes)).toEqual(AT[value]);
    expect(readOrientation(written)).toBe(value);
    expect(sameScan(source, written), 'the scan is the source’s').toBe(true);
    // A JPEG with no EXIF block gains the least one: 36 bytes.
    expect(written.length).toBe(source.length + 36);
    expect(await bytesOf(copy.bytes)).toEqual(written);
  });

  it('with no edit, its own bytes untouched', async () => {
    const el = await opened('quarters.jpg');
    const { bytes } = await el.getBytes('over');
    expect(await bytesOf(bytes)).toEqual(await fileBytes('quarters.jpg'));
    expect(await corners(bytes)).toEqual(AT[1]);
  });

  it.each([
    ['quarters-at-1-mm.jpg', ['turn-right'], 6],
    ['quarters-at-1-ii.jpg', ['flip-down'], 4],
    ['quarters-bare.jpg', ['flip-across'], 2],
  ] as const)('%s, %s: the corners, at its length or the block’s', async (file, steps, value) => {
    const source = await fileBytes(file);
    const el = await opened(file);
    for (const step of steps) tool(el, step).click();
    const { bytes } = await el.getBytes('over');
    const written = await bytesOf(bytes);
    expect(await corners(bytes)).toEqual(AT[value]);
    expect(readOrientation(written)).toBe(value);
    expect(sameScan(source, written)).toBe(true);
    expect(written.length).toBe(source.length + (file === 'quarters-bare.jpg' ? 36 : 0));
  });
});

describe('a file that starts turned is turned on top of its own tag', () => {
  it('a file at 6, turned right, decodes upside down', async () => {
    const source = await fileBytes('quarters-at-6.jpg');
    const el = await opened('quarters-at-6.jpg');
    expect(el.shadowRoot!.querySelector('.image-editor__size')!.textContent).toBe('80 × 120');
    tool(el, 'turn-right').click();
    const { bytes } = await el.getBytes('over');
    const written = await bytesOf(bytes);
    // Upside down: white, blue / green, red.
    expect(await corners(bytes)).toEqual({
      size: [120, 80],
      corners: [WHITE, BLUE, GREEN, RED],
    });
    expect(readOrientation(written)).toBe(3);
    expect(sameScan(source, written)).toBe(true);
    expect(written.length).toBe(source.length);
  });

  it.each([
    // At 3 it shows white, blue / green, red; turned right: green, white / red, blue.
    ['quarters-at-3.jpg', ['turn-right'], [80, 120], [GREEN, WHITE, RED, BLUE], 8],
    // At 5 it shows red, blue / green, white; flipped across: blue, red / white, green.
    ['quarters-at-5.jpg', ['flip-across'], [80, 120], [BLUE, RED, WHITE, GREEN], 6],
    // At 5 turned left: blue, white / red, green, 120 × 80.
    ['quarters-at-5.jpg', ['turn-left'], [120, 80], [BLUE, WHITE, RED, GREEN], 4],
    // At 6 turned left: as stored.
    ['quarters-at-6.jpg', ['turn-left'], [120, 80], [RED, GREEN, BLUE, WHITE], 1],
  ] as const)('%s, %s: the corners as seen, turned', async (file, steps, size, expected, value) => {
    const source = await fileBytes(file);
    const el = await opened(file);
    for (const step of steps) tool(el, step).click();
    const { bytes } = await el.getBytes('over');
    const written = await bytesOf(bytes);
    expect(await corners(bytes)).toEqual({ size, corners: expected });
    expect(readOrientation(written)).toBe(value);
    expect(sameScan(source, written)).toBe(true);
  });
});

describe('encoded, as any edit is', () => {
  it('a turn with a crop: an encode with no tag', async () => {
    const source = await fileBytes('quarters-at-1-mm.jpg');
    const el = await opened('quarters-at-1-mm.jpg');
    tool(el, 'turn-right').click();
    tool(el, 'crop').click();
    const field = (name: string) =>
      el.shadowRoot!.querySelector<HTMLInputElement>(`form[name="crop"] input[name="${name}"]`)!;
    field('height').value = '60';
    field('height').dispatchEvent(new Event('input', { bubbles: true }));
    el.shadowRoot!.querySelector<HTMLButtonElement>(
      'form[name="crop"] button[name="apply"]'
    )!.click();
    const { bytes } = await el.getBytes('over');
    const written = await bytesOf(bytes);
    // The top of the picture turned right: blue on the left, red on the right.
    expect(await corners(bytes)).toEqual({ size: [80, 60], corners: [BLUE, RED, BLUE, RED] });
    expect(sameScan(source, written)).toBe(false);
    expect(hasExif(written)).toBe(false);
    expect(readOrientation(written)).toBe(1);
  });

  it.each([
    ['refuse-no-tag.jpg', 'its EXIF block has no orientation tag'],
    ['refuse-xmp-first.jpg', 'an XMP packet comes before its EXIF block'],
  ])('a turn of %s (%s): an encode with no tag', async (file) => {
    const source = await fileBytes(file);
    const el = await opened(file);
    tool(el, 'turn-right').click();
    const { bytes } = await el.getBytes('over');
    const written = await bytesOf(bytes);
    expect(await corners(bytes)).toEqual(AT[6]);
    expect(sameScan(source, written)).toBe(false);
    expect(hasExif(written)).toBe(false);
  });

  it('after a save by the tag, a crop is encoded from the source', async () => {
    const el = await opened('quarters-at-6.jpg');
    tool(el, 'turn-right').click();
    const first = await el.getBytes('over');
    expect(readOrientation(await bytesOf(first.bytes))).toBe(3);
    el.markSaved(first.edit);
    tool(el, 'crop').click();
    const width = el.shadowRoot!.querySelector<HTMLInputElement>(
      'form[name="crop"] input[name="width"]'
    )!;
    width.value = '60';
    width.dispatchEvent(new Event('input', { bubbles: true }));
    el.shadowRoot!.querySelector<HTMLButtonElement>(
      'form[name="crop"] button[name="apply"]'
    )!.click();
    const { bytes } = await el.getBytes('over');
    // The left half of the picture upside down: white over green.
    expect(await corners(bytes)).toEqual({ size: [60, 80], corners: [WHITE, WHITE, GREEN, GREEN] });
    expect(hasExif(await bytesOf(bytes))).toBe(false);
  });
});

describe('nothing to save', () => {
  it('four turns: not unsaved, and its own bytes', async () => {
    const el = await opened('quarters-at-6.jpg');
    const dirty: boolean[] = [];
    el.addEventListener('dirty-change', (event) =>
      dirty.push((event as CustomEvent<{ dirty: boolean }>).detail.dirty)
    );
    for (let i = 0; i < 4; i += 1) tool(el, 'turn-right').click();
    expect(dirty).toEqual([true, false]);
    const { bytes } = await el.getBytes('over');
    expect(await bytesOf(bytes)).toEqual(await fileBytes('quarters-at-6.jpg'));
  });
});
