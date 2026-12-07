// The orientation tag's eight values as the transform's `Orientation` (a mirror,
// then quarter turns clockwise), and back. The editor's source is the picture as
// the browser shows it, with the file's own tag already applied; so the value a
// file is written with is the file's orientation followed by the editor's.
//
// Functions of numbers only, with no DOM.

import { isResampled, type Orientation, type Transform, type Turns } from './transform';

/** A value of the EXIF orientation tag (`0x0112`). */
export type TagValue = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export const TAG_VALUES: readonly TagValue[] = [1, 2, 3, 4, 5, 6, 7, 8];

/**
 * How each value lays the stored picture, as a mirror then quarter turns. In
 * EXIF's own words, where its first row and first column are shown: 1 top, left;
 * 2 top, right; 3 bottom, right; 4 bottom, left; 5 left, top; 6 right, top;
 * 7 right, bottom; 8 left, bottom.
 */
const ORIENTATIONS: Record<TagValue, Orientation> = {
  1: { turns: 0, mirror: false },
  2: { turns: 0, mirror: true },
  3: { turns: 2, mirror: false },
  4: { turns: 2, mirror: true },
  5: { turns: 3, mirror: true },
  6: { turns: 1, mirror: false },
  7: { turns: 1, mirror: true },
  8: { turns: 3, mirror: false },
};

/** Whether a number is one of the tag's eight values. */
export function isTagValue(value: number): value is TagValue {
  return Number.isInteger(value) && value >= 1 && value <= 8;
}

/** The orientation a value lays the stored picture by. A value outside 1 to 8 is 1. */
export function orientationOf(value: number): Orientation {
  return { ...ORIENTATIONS[isTagValue(value) ? value : 1] };
}

/** The value that lays the stored picture by `o`. */
export function tagValueOf(o: Orientation): TagValue {
  return TAG_VALUES.find(
    (value) => ORIENTATIONS[value].turns === o.turns && ORIENTATIONS[value].mirror === o.mirror
  )!;
}

/**
 * `second` laid on top of `first`: one orientation that does both. A mirror
 * before turns is the same as the turns the other way after it (M·Rᵗ = R⁻ᵗ·M),
 * so the second's mirror sends the first's turns the other way.
 * Not named `then`: a module that exports `then` is awaited as a promise.
 */
export function followedBy(first: Orientation, second: Orientation): Orientation {
  const turns = second.mirror ? second.turns - first.turns : second.turns + first.turns;
  return { turns: (((turns % 4) + 4) % 4) as Turns, mirror: first.mirror !== second.mirror };
}

/**
 * The value a file at `own` is written with, after the editor's `editor` is laid
 * on the picture as shown. A file at 6 turned right is at 3.
 */
export function laidOn(own: number, editor: Orientation): TagValue {
  return tagValueOf(followedBy(orientationOf(own), editor));
}

/**
 * Whether the transform is an orientation alone: its crop is the whole source,
 * its size is the cropped source's, and it turns or flips. Such a save moves no
 * pixel that the tag cannot say.
 */
export function isOrientationAlone(t: Transform): boolean {
  const { crop, source, orientation } = t;
  const whole =
    crop.x === 0 && crop.y === 0 && crop.width === source.width && crop.height === source.height;
  const turned = orientation.turns !== 0 || orientation.mirror;
  return whole && !isResampled(t) && turned;
}
