// The edits as one net transform over the decoded source: a crop box in the
// source's pixels, an orientation (a mirror, then quarter turns), and the size
// of the result. Each edit folds into it whatever the order it was made in, so a
// save works the source once: one crop, one turn, at most one resample. Two
// transforms are the same picture when their fields are equal, which is how four
// turns, two flips or an undo come back to "nothing to save".
//
// Functions of numbers only, with no DOM.

/** A box in pixels: its left and top edges, and its size. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type Turns = 0 | 1 | 2 | 3;

/**
 * How the cropped picture is laid: mirrored left to right first, when `mirror`,
 * then turned a quarter clockwise `turns` times. The eight values cover every
 * turn and flip.
 */
export interface Orientation {
  turns: Turns;
  mirror: boolean;
}

export interface Transform {
  /** The decoded source's size: the picture as the browser shows it. */
  readonly source: { readonly width: number; readonly height: number };
  /** The part of the source kept, in its pixels. */
  readonly crop: Readonly<Rect>;
  readonly orientation: Readonly<Orientation>;
  /** The result's size, in pixels. */
  readonly width: number;
  readonly height: number;
}

/** A 2D affine matrix as a canvas takes it: x' = a·x + c·y + e, y' = b·x + d·y + f. */
export type Matrix = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

/** The source as given: nothing cropped, turned or resized. */
export function identity(width: number, height: number): Transform {
  return {
    source: { width, height },
    crop: { x: 0, y: 0, width, height },
    orientation: { turns: 0, mirror: false },
    width,
    height,
  };
}

/** The cropped source's size once it is laid by the orientation, before any resize. */
export function orientedSize(t: Transform): [width: number, height: number] {
  const { width, height } = t.crop;
  return t.orientation.turns % 2 === 0 ? [width, height] : [height, width];
}

/** Whether a save resamples the picture: its size is not the cropped source's. */
export function isResampled(t: Transform): boolean {
  const [width, height] = orientedSize(t);
  return t.width !== width || t.height !== height;
}

/** A quarter turn of the result, to the left (anticlockwise) or the right. */
export function turn(t: Transform, way: 'left' | 'right'): Transform {
  const turns = ((t.orientation.turns + (way === 'right' ? 1 : 3)) % 4) as Turns;
  return { ...t, orientation: { ...t.orientation, turns }, width: t.height, height: t.width };
}

/**
 * A flip of the result: across (left to right) or down (top to bottom). A flip
 * after a turn is the mirror before it, with the turn the other way: a mirror
 * across is M, one down is two turns after M, and M·Rᵗ = R⁻ᵗ·M.
 */
export function flip(t: Transform, way: 'across' | 'down'): Transform {
  const { turns, mirror } = t.orientation;
  const after = way === 'across' ? 4 - turns : 6 - turns;
  return { ...t, orientation: { turns: (after % 4) as Turns, mirror: !mirror } };
}

/** The result at another size. */
export function resize(t: Transform, width: number, height: number): Transform {
  return { ...t, width, height };
}

/**
 * Keep `box`, given in the result's pixels. It is laid back onto the source
 * through the resize and the orientation, its edges rounded to the source's
 * pixels. Where the picture was not resized it stays so; where it was, the
 * result is the box's size.
 */
export function crop(t: Transform, box: Rect): Transform {
  const [ow, oh] = orientedSize(t);
  const scaleX = ow / t.width;
  const scaleY = oh / t.height;
  const [x0, x1] = span(box.x * scaleX, (box.x + box.width) * scaleX, ow);
  const [y0, y1] = span(box.y * scaleY, (box.y + box.height) * scaleY, oh);
  const back = invert(orientationMatrix(t.orientation, t.crop.width, t.crop.height));
  const [ax, ay] = apply(back, x0, y0);
  const [bx, by] = apply(back, x1, y1);
  const kept: Rect = {
    x: t.crop.x + Math.min(ax, bx),
    y: t.crop.y + Math.min(ay, by),
    width: Math.abs(bx - ax),
    height: Math.abs(by - ay),
  };
  const resampled = isResampled(t);
  return {
    ...t,
    crop: kept,
    width: resampled ? box.width : x1 - x0,
    height: resampled ? box.height : y1 - y0,
  };
}

/** Two edges rounded to whole pixels inside `0..limit`, at least one apart. */
function span(from: number, to: number, limit: number): [number, number] {
  let start = Math.min(Math.max(Math.round(from), 0), limit - 1);
  const end = Math.min(Math.max(Math.round(to), start + 1), limit);
  if (end - start < 1) start = end - 1;
  return [start, end];
}

/** Whether two transforms make the same picture. */
export function sameTransform(a: Transform, b: Transform): boolean {
  return (
    a.source.width === b.source.width &&
    a.source.height === b.source.height &&
    a.crop.x === b.crop.x &&
    a.crop.y === b.crop.y &&
    a.crop.width === b.crop.width &&
    a.crop.height === b.crop.height &&
    a.orientation.turns === b.orientation.turns &&
    a.orientation.mirror === b.orientation.mirror &&
    a.width === b.width &&
    a.height === b.height
  );
}

/** Whether the transform is the source as given. */
export function isIdentity(t: Transform): boolean {
  return sameTransform(t, identity(t.source.width, t.source.height));
}

/**
 * The matrix that lays a `width` × `height` piece by `orientation`: the piece's
 * point (x, y) lands at the oriented point it gives, inside the oriented size.
 * Every entry is 0, 1 or -1 and every shift a whole side, so a canvas drawing
 * through it moves pixels exactly, with no blending.
 */
export function orientationMatrix(o: Orientation, width: number, height: number): Matrix {
  const mirror: Matrix = o.mirror ? [-1, 0, 0, 1, width, 0] : [1, 0, 0, 1, 0, 0];
  const turns: Record<Turns, Matrix> = {
    0: [1, 0, 0, 1, 0, 0],
    1: [0, 1, -1, 0, height, 0],
    2: [-1, 0, 0, -1, width, height],
    3: [0, -1, 1, 0, 0, width],
  };
  return compose(turns[o.turns], mirror);
}

/** `outer` after `inner`. */
export function compose(outer: Matrix, inner: Matrix): Matrix {
  const [a, b, c, d, e, f] = outer;
  const [A, B, C, D, E, F] = inner;
  return [
    a * A + c * B,
    b * A + d * B,
    a * C + c * D,
    b * C + d * D,
    a * E + c * F + e,
    b * E + d * F + f,
  ];
}

/** The inverse of an orientation's matrix (its linear part is ±1 or a swap, so whole). */
export function invert(m: Matrix): Matrix {
  const [a, b, c, d, e, f] = m;
  const det = a * d - b * c;
  // `+ 0` makes a -0 plain 0, so two inverses compare equal.
  const ia = d / det + 0;
  const ib = -b / det + 0;
  const ic = -c / det + 0;
  const id = a / det + 0;
  return [ia, ib, ic, id, -(ia * e + ic * f) + 0, -(ib * e + id * f) + 0];
}

export function apply(m: Matrix, x: number, y: number): [number, number] {
  const [a, b, c, d, e, f] = m;
  return [a * x + c * y + e, b * x + d * y + f];
}

/**
 * Where a point of the result (in its pixels, as real numbers) comes from in the
 * source: back through the resize, the orientation and the crop.
 */
export function toSource(t: Transform, x: number, y: number): [number, number] {
  const [ow, oh] = orientedSize(t);
  const back = invert(orientationMatrix(t.orientation, t.crop.width, t.crop.height));
  const [px, py] = apply(back, (x * ow) / t.width, (y * oh) / t.height);
  return [t.crop.x + px, t.crop.y + py];
}

/**
 * The other side for a resize that keeps the cropped source's proportions:
 * the height for a width, or the width for a height. At least 1.
 */
export function proportional(t: Transform, side: 'width' | 'height', value: number): number {
  const [ow, oh] = orientedSize(t);
  const other = side === 'width' ? (value * oh) / ow : (value * ow) / oh;
  return Math.max(1, Math.round(other));
}
