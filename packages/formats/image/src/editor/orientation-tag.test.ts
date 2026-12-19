// @vitest-environment node
// The tag's values, moved on a small grid of numbers. A value lays a grid as
// EXIF says (where its first row and first column are shown); an orientation
// lays it as the editor's save does (`orientationMatrix`, the move `render` draws
// by). Each value is its orientation, and a file's value with the editor's
// orientation laid on it is the one value that moves the grid both ways at once.
import { describe, expect, it } from 'vitest';

import {
  isOrientationAlone,
  isTagValue,
  laidOn,
  orientationOf,
  TAG_VALUES,
  tagValueOf,
  followedBy,
  type TagValue,
} from './orientation-tag';
import {
  apply,
  crop,
  flip,
  identity,
  type Orientation,
  orientationMatrix,
  resize,
  turn,
  type Turns,
} from './transform';

type Grid = number[][];

/** A grid of 3 columns and 2 rows: every cell its own number. */
const GRID: Grid = [
  [1, 2, 3],
  [4, 5, 6],
];

/** The grid laid by an orientation, as a save moves pixels: each cell's centre through the matrix. */
function lay(grid: Grid, o: Orientation): Grid {
  const height = grid.length;
  const width = grid[0].length;
  const [outWidth, outHeight] = o.turns % 2 === 0 ? [width, height] : [height, width];
  const out: Grid = Array.from({ length: outHeight }, () => Array<number>(outWidth).fill(0));
  const m = orientationMatrix(o, width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [cx, cy] = apply(m, x + 0.5, y + 0.5);
      out[cy - 0.5][cx - 0.5] = grid[y][x];
    }
  }
  return out;
}

/**
 * The stored grid shown as EXIF says for `value`: where the stored first row
 * and first column are seen. Written from the standard's table, not from the
 * module's.
 */
function shown(grid: Grid, value: TagValue): Grid {
  const h = grid.length;
  const w = grid[0].length;
  // Each value: where the stored cell (r, c) is seen, as [row, column].
  const place: Record<TagValue, (r: number, c: number) => [number, number]> = {
    1: (r, c) => [r, c], // first row at the top, first column at the left
    2: (r, c) => [r, w - 1 - c], // top, right
    3: (r, c) => [h - 1 - r, w - 1 - c], // bottom, right
    4: (r, c) => [h - 1 - r, c], // bottom, left
    5: (r, c) => [c, r], // left, top
    6: (r, c) => [c, h - 1 - r], // right, top
    7: (r, c) => [w - 1 - c, h - 1 - r], // right, bottom
    8: (r, c) => [w - 1 - c, r], // left, bottom
  };
  const [outH, outW] = value <= 4 ? [h, w] : [w, h];
  const out: Grid = Array.from({ length: outH }, () => Array<number>(outW).fill(0));
  for (let r = 0; r < h; r += 1) {
    for (let c = 0; c < w; c += 1) {
      const [row, column] = place[value](r, c);
      out[row][column] = grid[r][c];
    }
  }
  return out;
}

const ALL_ORIENTATIONS: Orientation[] = [false, true].flatMap((mirror) =>
  ([0, 1, 2, 3] as Turns[]).map((turns) => ({ turns, mirror }))
);

describe('the eight values', () => {
  it.each(TAG_VALUES)('%i is an orientation and back', (value) => {
    expect(tagValueOf(orientationOf(value))).toBe(value);
  });

  it.each(TAG_VALUES)('%i lays the grid as EXIF says', (value) => {
    expect(lay(GRID, orientationOf(value))).toEqual(shown(GRID, value));
  });

  it('every orientation is one value', () => {
    const values = ALL_ORIENTATIONS.map(tagValueOf);
    expect([...values].sort()).toEqual([...TAG_VALUES]);
  });

  it.each([0, 9, -1, 1.5, Number.NaN, 65_535])('%s, outside 1 to 8, is 1', (value) => {
    expect(isTagValue(value)).toBe(false);
    expect(orientationOf(value)).toEqual({ turns: 0, mirror: false });
  });
});

describe('a value with the editor’s orientation laid on it', () => {
  const pairs = TAG_VALUES.flatMap((own) => ALL_ORIENTATIONS.map((o) => [own, o] as const));

  it.each(pairs)('a file at %i, then %o: one value moves the grid both ways', (own, editor) => {
    // The editor's source is the file as shown; its save lays that by the editor's orientation.
    const expected = lay(shown(GRID, own), editor);
    expect(shown(GRID, laidOn(own, editor))).toEqual(expected);
  });

  it('every pair of orientations, one on the other, moves the grid as the two in turn', () => {
    for (const first of ALL_ORIENTATIONS) {
      for (const second of ALL_ORIENTATIONS) {
        expect(lay(GRID, followedBy(first, second))).toEqual(lay(lay(GRID, first), second));
      }
    }
  });

  it('a file at 6 turned right is at 3', () => {
    const turned = turn(identity(80, 120), 'right').orientation;
    expect(laidOn(6, turned)).toBe(3);
  });

  it('a file at 1 is written with the editor’s own orientation', () => {
    for (const o of ALL_ORIENTATIONS) expect(orientationOf(laidOn(1, o))).toEqual(o);
  });

  it('a file at 3 flipped across is at 4; at 8 flipped down is at 5', () => {
    expect(laidOn(3, flip(identity(120, 80), 'across').orientation)).toBe(4);
    expect(laidOn(8, flip(identity(80, 120), 'down').orientation)).toBe(5);
  });

  it('a turn that undoes the file’s own is 1', () => {
    expect(laidOn(6, turn(identity(80, 120), 'left').orientation)).toBe(1);
  });
});

describe('an orientation alone', () => {
  const t = identity(120, 80);

  it('is a turn or a flip, with the whole source at its own size', () => {
    expect(isOrientationAlone(turn(t, 'right'))).toBe(true);
    expect(isOrientationAlone(flip(t, 'across'))).toBe(true);
    expect(isOrientationAlone(flip(turn(t, 'left'), 'down'))).toBe(true);
  });

  it('is not the source as given, nor four turns', () => {
    expect(isOrientationAlone(t)).toBe(false);
    let four = t;
    for (let i = 0; i < 4; i += 1) four = turn(four, 'right');
    expect(isOrientationAlone(four)).toBe(false);
  });

  it('is not a turn with a crop, or with a resize', () => {
    const turned = turn(t, 'right');
    expect(isOrientationAlone(crop(turned, { x: 0, y: 0, width: 80, height: 60 }))).toBe(false);
    expect(isOrientationAlone(resize(turned, 40, 60))).toBe(false);
  });

  it('is a turn resized back to its own size', () => {
    const turned = turn(t, 'right');
    expect(isOrientationAlone(resize(resize(turned, 40, 60), 80, 120))).toBe(true);
  });
});
