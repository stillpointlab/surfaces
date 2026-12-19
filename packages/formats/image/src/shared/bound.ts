// The bound on a picture's size, which the editor opens within and the preview
// shows within: its own module, so the preview has it without the editor's table.

/** The most pixels a picture the editor opens may have, and the longest side. */
export const MAX_PIXELS = 100_000_000;
export const MAX_SIDE = 65_535;
/**
 * How many first bytes are enough to say a file names no kind known here: every
 * signature is in its first 12 bytes (an AVIF's brands in its `ftyp` box, of a
 * few dozen), and an SVG's first tag in its first 4,096.
 */
export const FIRST_BYTES = 64 * 1024;

/** Whether a picture of this size is past the editor's bound. */
export function overBound(width: number, height: number): boolean {
  return width > MAX_SIDE || height > MAX_SIDE || width * height > MAX_PIXELS;
}
