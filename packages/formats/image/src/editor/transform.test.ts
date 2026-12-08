// @vitest-environment node
// The net transform and the editor's history, as functions of numbers. Each edit
// is also done "the slow way", as the picture it makes from the one before, so
// the net transform folded from any pair of edits, in either order, can be held
// to the picture the two make one after the other.
import { describe, expect, it } from 'vitest';

import { Edits } from './edits';
import {
  crop,
  flip,
  identity,
  isIdentity,
  isResampled,
  orientationMatrix,
  proportional,
  resize,
  sameTransform,
  toSource,
  type Transform,
  turn,
} from './transform';

/** A picture of numbered pixels: each pixel's number is where it was in the source. */
interface Grid {
  width: number;
  height: number;
  pixels: number[];
}

const source = (width: number, height: number): Grid => ({
  width,
  height,
  pixels: Array.from({ length: width * height }, (_, i) => i),
});

const at = (g: Grid, x: number, y: number) => g.pixels[y * g.width + x];

const made = (width: number, height: number, pick: (x: number, y: number) => number): Grid => {
  const pixels: number[] = [];
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) pixels.push(pick(x, y));
  return { width, height, pixels };
};

/**
 * One edit, three ways: as the transform folds it, as the picture it makes of
 * the one before (exact moves of pixels; a resize has none, see below), and as
 * where a point of its result comes from in the picture before it.
 */
interface Edit {
  name: string;
  fold: (t: Transform) => Transform;
  grid?: (g: Grid) => Grid;
  back: (size: { width: number; height: number }, x: number, y: number) => [number, number];
  /** Its result's size, from the size before it. */
  size: (size: { width: number; height: number }) => { width: number; height: number };
}

const quarterBox = ({ width, height }: { width: number; height: number }) => ({
  x: width / 4,
  y: height / 4,
  width: width / 2,
  height: height / 2,
});

const EDITS: Edit[] = [
  {
    name: 'turn left',
    fold: (t) => turn(t, 'left'),
    grid: (g) => made(g.height, g.width, (x, y) => at(g, g.width - 1 - y, x)),
    back: ({ width }, x, y) => [width - y, x],
    size: ({ width, height }) => ({ width: height, height: width }),
  },
  {
    name: 'turn right',
    fold: (t) => turn(t, 'right'),
    grid: (g) => made(g.height, g.width, (x, y) => at(g, y, g.height - 1 - x)),
    back: ({ height }, x, y) => [y, height - x],
    size: ({ width, height }) => ({ width: height, height: width }),
  },
  {
    name: 'flip across',
    fold: (t) => flip(t, 'across'),
    grid: (g) => made(g.width, g.height, (x, y) => at(g, g.width - 1 - x, y)),
    back: ({ width }, x, y) => [width - x, y],
    size: (size) => size,
  },
  {
    name: 'flip down',
    fold: (t) => flip(t, 'down'),
    grid: (g) => made(g.width, g.height, (x, y) => at(g, x, g.height - 1 - y)),
    back: ({ height }, x, y) => [x, height - y],
    size: (size) => size,
  },
  {
    name: 'crop the middle',
    fold: (t) => crop(t, quarterBox(t)),
    grid: (g) => {
      const box = quarterBox(g);
      return made(box.width, box.height, (x, y) => at(g, box.x + x, box.y + y));
    },
    back: (size, x, y) => [x + quarterBox(size).x, y + quarterBox(size).y],
    size: (size) => ({ width: size.width / 2, height: size.height / 2 }),
  },
  {
    // A resize resamples, so it has no exact picture of pixels: it is held to
    // where each point of the result comes from.
    name: 'resize to twice',
    fold: (t) => resize(t, t.width * 2, t.height * 2),
    back: (_, x, y) => [x / 2, y / 2],
    size: ({ width, height }) => ({ width: width * 2, height: height * 2 }),
  },
  {
    name: 'resize to a half wide',
    fold: (t) => resize(t, t.width / 2, t.height),
    back: (_, x, y) => [x * 2, y],
    size: ({ width, height }) => ({ width: width / 2, height }),
  },
];

/** The picture a transform makes of the source, each pixel sampled at its centre. */
function drawn(g: Grid, t: Transform): Grid {
  return made(t.width, t.height, (x, y) => {
    const [sx, sy] = toSource(t, x + 0.5, y + 0.5);
    return at(g, Math.floor(sx), Math.floor(sy));
  });
}

/** Where a point of the result of `edits` done one after the other comes from in the source. */
function backThrough(
  edits: Edit[],
  start: { width: number; height: number },
  x: number,
  y: number
) {
  const sizes = [start];
  for (const edit of edits) sizes.push(edit.size(sizes[sizes.length - 1]));
  let point: [number, number] = [x, y];
  for (let i = edits.length - 1; i >= 0; i -= 1) point = edits[i].back(sizes[i], ...point);
  return point;
}

const pairs = EDITS.flatMap((first) => EDITS.map((second) => [first, second] as const));

describe('the net transform', () => {
  // 16 × 8: every crop and resize of a pair lands on whole pixels.
  const grid = source(16, 8);

  it.each(pairs.map(([a, b]) => [`${a.name}, then ${b.name}`, a, b] as const))(
    '%s: folded, each point comes from where doing them one after the other takes it',
    (_, a, b) => {
      const t = b.fold(a.fold(identity(16, 8)));
      const size = b.size(a.size({ width: 16, height: 8 }));
      expect([t.width, t.height]).toEqual([size.width, size.height]);
      for (let y = 0; y <= t.height; y += 0.5) {
        for (let x = 0; x <= t.width; x += 0.5) {
          const [sx, sy] = toSource(t, x, y);
          const [ex, ey] = backThrough([a, b], { width: 16, height: 8 }, x, y);
          expect(sx).toBeCloseTo(ex, 9);
          expect(sy).toBeCloseTo(ey, 9);
        }
      }
    }
  );

  const exact = pairs.filter(([a, b]) => a.grid && b.grid);
  it.each(exact.map(([a, b]) => [`${a.name}, then ${b.name}`, a, b] as const))(
    '%s: folded, gives the same pixels as the two done one after the other',
    (_, a, b) => {
      const t = b.fold(a.fold(identity(16, 8)));
      expect(drawn(grid, t)).toEqual(b.grid!(a.grid!(grid)));
      expect(isResampled(t)).toBe(false);
    }
  );

  it('works the source once however many edits: one crop box, one orientation, one size', () => {
    let t = identity(16, 8);
    for (const edit of [...EDITS, ...EDITS.slice(0, 4)]) t = edit.fold(t);
    expect(Object.keys(t).sort()).toEqual(['crop', 'height', 'orientation', 'source', 'width']);
    expect(drawn(grid, t).pixels.length).toBe(t.width * t.height);
  });

  it('lays a piece with whole moves of pixels: every entry of its matrix is -1, 0 or 1', () => {
    for (const turns of [0, 1, 2, 3] as const) {
      for (const mirror of [false, true]) {
        const [a, b, c, d, e, f] = orientationMatrix({ turns, mirror }, 1201, 801);
        for (const entry of [a, b, c, d]) expect([-1, 0, 1]).toContain(entry);
        for (const shift of [e, f]) expect([0, 801, 1201]).toContain(shift);
      }
    }
  });

  it('a crop after a turn lands on the right source pixels', () => {
    // 120 × 80 turned right is 80 × 120; its top-left 40 × 60 is the source's
    // bottom-left 60 × 40.
    const t = crop(turn(identity(120, 80), 'right'), { x: 0, y: 0, width: 40, height: 60 });
    expect(t.crop).toEqual({ x: 0, y: 40, width: 60, height: 40 });
    expect([t.width, t.height]).toEqual([40, 60]);
    expect(isResampled(t)).toBe(false);

    const flipped = crop(flip(identity(120, 80), 'across'), { x: 0, y: 0, width: 30, height: 80 });
    expect(flipped.crop).toEqual({ x: 90, y: 0, width: 30, height: 80 });
  });

  it('a crop after a resize lands on the right source pixels, and keeps the box’s size', () => {
    const half = resize(identity(120, 80), 60, 40);
    const t = crop(half, { x: 30, y: 20, width: 30, height: 20 });
    expect(t.crop).toEqual({ x: 60, y: 40, width: 60, height: 40 });
    expect([t.width, t.height]).toEqual([30, 20]);
    expect(isResampled(t)).toBe(true);

    // A scale that does not divide: the box's edges round to the source's pixels.
    const third = resize(identity(100, 100), 33, 33);
    expect(crop(third, { x: 0, y: 0, width: 10, height: 10 }).crop).toEqual({
      x: 0,
      y: 0,
      width: 30,
      height: 30,
    });

    // After a turn and a resize both.
    const both = crop(resize(turn(identity(120, 80), 'left'), 160, 240), {
      x: 80,
      y: 0,
      width: 80,
      height: 120,
    });
    // Turned left, the source's right edge is the top, so the result's top-right
    // quarter is the source's bottom-right one.
    expect(both.crop).toEqual({ x: 60, y: 40, width: 60, height: 40 });
    expect([both.width, both.height]).toEqual([80, 120]);
  });

  it('a crop box is kept inside the picture, at least one pixel each way', () => {
    const t = crop(identity(10, 10), { x: 9.6, y: -3, width: 0, height: 40 });
    expect(t.crop).toEqual({ x: 9, y: 0, width: 1, height: 10 });
  });

  it('keeps the cropped source’s proportions, from the side given', () => {
    const t = crop(turn(identity(4000, 3000), 'right'), { x: 0, y: 0, width: 3000, height: 2000 });
    expect(proportional(t, 'width', 1500)).toBe(1000);
    expect(proportional(t, 'height', 1000)).toBe(1500);
    expect(proportional(t, 'width', 1)).toBe(1);
  });
});

describe('the history', () => {
  const t0 = identity(120, 80);
  const run = (steps: ((t: Transform) => Transform)[]) => {
    const edits = new Edits(120, 80);
    for (const step of steps) edits.push(step(edits.current));
    return edits;
  };

  it('four turns come back to nothing to save, either way round', () => {
    const right = run(Array(4).fill((t: Transform) => turn(t, 'right')));
    expect(right.dirty).toBe(false);
    expect(isIdentity(right.current)).toBe(true);
    const left = run(Array(4).fill((t: Transform) => turn(t, 'left')));
    expect(left.dirty).toBe(false);
    // And part way, it is something to save.
    expect(run(Array(3).fill((t: Transform) => turn(t, 'left'))).dirty).toBe(true);
  });

  it('two flips come back to nothing to save, each way, and across a turn', () => {
    for (const way of ['across', 'down'] as const) {
      expect(run([(t) => flip(t, way), (t) => flip(t, way)]).dirty, way).toBe(false);
    }
    // A flip across, a half turn and a flip down is where it started.
    const round = run([
      (t) => flip(t, 'across'),
      (t) => turn(turn(t, 'right'), 'right'),
      (t) => flip(t, 'down'),
    ]);
    expect(sameTransform(round.current, t0)).toBe(true);
  });

  it('an undo comes back to nothing to save, and a redo is something again', () => {
    const edits = run([(t) => crop(t, { x: 10, y: 10, width: 50, height: 50 })]);
    expect(edits.dirty).toBe(true);
    expect(edits.undo()).toBe(true);
    expect(edits.dirty).toBe(false);
    expect(edits.undo()).toBe(false);
    expect(edits.redo()).toBe(true);
    expect(edits.dirty).toBe(true);
    expect(edits.redo()).toBe(false);
  });

  it('a save is not a step: an undo past it is unsaved again', () => {
    const edits = run([(t) => turn(t, 'right')]);
    edits.markSaved(edits.current);
    expect(edits.dirty).toBe(false);
    edits.push(flip(edits.current, 'down'));
    expect(edits.dirty).toBe(true);
    edits.undo();
    expect(edits.dirty).toBe(false);
    edits.undo();
    expect(edits.dirty).toBe(true);
    expect(isIdentity(edits.current)).toBe(true);
  });

  it('a save of a transform before an edit made since: still unsaved, and clean back at it', () => {
    const edits = run([(t) => turn(t, 'right')]);
    const saved = edits.current;
    edits.push(flip(edits.current, 'down'));
    edits.markSaved(saved);
    expect(edits.dirty).toBe(true);
    edits.undo();
    expect(edits.dirty).toBe(false);
  });

  it('a save of a transform an undo has since left: unsaved, and clean again at it', () => {
    const edits = run([(t) => flip(t, 'across')]);
    const saved = edits.current;
    edits.undo();
    expect(edits.dirty).toBe(false);
    edits.markSaved(saved);
    // The file holds the flip; the transform now is the source as given.
    expect(edits.dirty).toBe(true);
    edits.redo();
    expect(edits.dirty).toBe(false);
    edits.undo();
    edits.push(flip(edits.current, 'across'));
    expect(edits.dirty, 'the same transform made again').toBe(false);
  });

  it('an edit that changes nothing is no step, and a new one drops what could be redone', () => {
    const edits = new Edits(120, 80);
    expect(edits.push(crop(edits.current, { x: 0, y: 0, width: 120, height: 80 }))).toBe(false);
    expect(edits.canUndo).toBe(false);
    edits.push(turn(edits.current, 'right'));
    edits.undo();
    edits.push(flip(edits.current, 'across'));
    expect(edits.canRedo).toBe(false);
    expect(edits.current.orientation).toEqual({ turns: 0, mirror: true });
  });
});
