// Every word the image editor shows or rejects with, in one place.

import { STATUS_MESSAGES } from '@stillpointlab/common-format';

import type { Signature } from '../shared/headers';

const grouped = (value: number) => value.toLocaleString('en-US');

/** A count of bytes as a person reads it: in GiB from 1 GiB, in MiB below, to a tenth. */
const inBytes = (value: number) => {
  const [unit, size] = value >= 2 ** 30 ? ['GiB', 2 ** 30] : ['MiB', 2 ** 20];
  return `${(value / size).toLocaleString('en-US', { maximumFractionDigits: 1 })} ${unit}`;
};

/** A kind's name with its article: "a GIF", "an AVIF". */
const KIND_NAMES: Record<Signature, string> = {
  jpeg: 'a JPEG',
  png: 'a PNG',
  gif: 'a GIF',
  webp: 'a WebP',
  avif: 'an AVIF',
  bmp: 'a BMP',
  svg: 'an SVG',
};

export const words = {
  toolbar: 'Picture',
  crop: 'Crop',
  turnLeft: 'Turn left',
  turnRight: 'Turn right',
  flipAcross: 'Flip across',
  flipDown: 'Flip down',
  resize: 'Resize',
  undo: 'Undo',
  redo: 'Redo',
  apply: 'Apply',
  cancel: 'Cancel',
  cropFields: 'Crop box, in pixels',
  resizeFields: 'Size, in pixels',
  left: 'Left',
  top: 'Top',
  width: 'Width',
  height: 'Height',
  keep: 'Keep proportions',
  /** The picture's size now, beside the tools. */
  size: (width: number, height: number) => `${grouped(width)} × ${grouped(height)}`,
  empty: 'No picture selected.',
  loading: STATUS_MESSAGES.loading,
  failed: "Couldn't load this picture.",
  undecodable: 'This picture could not be decoded.',
  unreadable:
    'This file is not a picture the editor can read: its first bytes name no kind it knows, or give no size.',
  tooLarge: (width: number, height: number) =>
    `This picture is ${grouped(width)} × ${grouped(height)} pixels, ` +
    `${grouped(Math.round((width * height) / 100_000) / 10)} megapixels. The editor opens pictures ` +
    'of up to 100 megapixels, with no side over 65,535 pixels.',
  /** A file longer than the editor reads: its length where the answer said it, or `null`. */
  tooLong: (length: number | null, limit: number) =>
    `This file is ${length === null ? `over ${inBytes(limit)}` : inBytes(length)}. The editor ` +
    `opens files of up to ${inBytes(limit)}, and reads no more of one that is longer.`,
  moving: (kind: Signature, frames: number) =>
    `This is ${KIND_NAMES[kind]} that moves: it has ${grouped(frames)} frames. The editor edits ` +
    'a still picture, and a save would keep the first frame alone, so it offers no tool.',
  svg: 'An SVG is edited as its source, not as a picture, so the editor offers no tool for it.',
  /** Why a picture is saved as a copy alone. */
  sixteenBits:
    'This PNG has 16 bits a channel, and the browser reads 8, so a save over it would drop half ' +
    'of each sample. It is saved as a copy, a PNG of 8 bits.',
  notWritten: (kind: Signature) =>
    `The browsers cannot write ${KIND_NAMES[kind]}, so this picture is saved as a copy, a PNG.`,
  /** A kind the table saves over, in a browser that cannot write it: Safari writes no WebP. */
  notWrittenHere: (kind: Signature) =>
    `This browser cannot write ${KIND_NAMES[kind]}, so this picture is saved as a copy, a PNG.`,
  /** A resize field that holds no whole number of 1 or more: empty, 0, or a fraction. */
  notWhole: 'Width and height are whole numbers of pixels, 1 or more.',
  /** A resize past the bound, or past the longest side the picture's type is written with. */
  overBound: (name: string, longest: number) =>
    `The largest picture here is 100 megapixels, and a ${name} is written with no side over ` +
    `${grouped(longest)} pixels.`,
  noSaveOver: 'This picture cannot be saved over.',
  noCopy: 'No copy of this picture can be made.',
  tooLargeToWork: (width: number, height: number) =>
    `This browser cannot make a picture of ${grouped(width)} × ${grouped(height)} pixels, ` +
    'so nothing was saved.',
  sourceChanged: 'The picture decoded at another size than it opened at, so nothing was saved.',
  wroteNothing: (name: string) =>
    `The browser wrote no ${name} for this picture, so nothing was saved.`,
  wroteOther: (name: string, type: string) =>
    `The browser wrote ${type || 'a file of no type'} where ${name} was asked for, so nothing was saved.`,
  /** The encoder answered a picture of another size than asked: Chromium cuts a large WebP or JPEG. */
  wroteSize: (
    name: string,
    width: number,
    height: number,
    wroteWidth: number,
    wroteHeight: number
  ) =>
    `The browser wrote a ${name} of ${grouped(wroteWidth)} × ${grouped(wroteHeight)} pixels where ` +
    `${grouped(width)} × ${grouped(height)} was asked for, so nothing was saved.`,
  wroteUnread: (name: string) =>
    `The browser wrote a file that does not read as a ${name}, so nothing was saved.`,
} as const;
