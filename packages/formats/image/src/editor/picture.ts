/// <reference lib="dom" />
// The picture's work in the browser: decode, ask whether it moves, show the net
// transform on the fitted canvas, work the full-size picture at a save, and write
// it. Everything here needs a canvas, so it is tested in the browser run.

import { type Writing, writtenProblem } from './kinds';
import { isResampled, orientationMatrix, type Transform } from './transform';
import { words } from './words';

/** The longest side of the copy the editor shows from, so an edit is drawn at once. */
const SHOWN_SIDE_MAX = 4096;

/** How much of a written file is read for its size first: a canvas's encoder writes its header early. */
const HEAD_BYTES = 64 * 1024;

/** The source decoded as the browser shows it: its orientation tag applied. */
export function decode(blob: Blob): Promise<ImageBitmap> {
  return createImageBitmap(blob);
}

/**
 * How a save's full-size work decodes its source: `decode` in the page. It is
 * told the size the editor's own decode gave, for a decoder that checks itself
 * against it (the worker's, `../worker/decode`).
 */
export type Decode = (blob: Blob, size: { width: number; height: number }) => Promise<ImageBitmap>;

interface FrameDecoder {
  tracks: { ready: Promise<void>; selectedTrack: { frameCount: number } | null };
  completed: Promise<void>;
  close(): void;
}

type FrameDecoderClass = new (init: { data: BufferSource; type: string }) => FrameDecoder;

/**
 * How many frames the file has, asked of `ImageDecoder` once it has read the
 * whole file (`frameCount` is not final before). Where the browser has no
 * `ImageDecoder` (Safari), or it cannot read the type, it answers 1: the editor
 * counts a file's frames from its bytes first (`framesIn`), and asks here only
 * where they say it is still.
 */
export async function frameCount(bytes: Uint8Array<ArrayBuffer>, type: string): Promise<number> {
  const Decoder = (globalThis as { ImageDecoder?: FrameDecoderClass }).ImageDecoder;
  if (!Decoder) return 1;
  let decoder: FrameDecoder | null = null;
  try {
    decoder = new Decoder({ data: bytes, type });
    await decoder.tracks.ready;
    await decoder.completed;
    return decoder.tracks.selectedTrack?.frameCount ?? 1;
  } catch {
    return 1;
  } finally {
    decoder?.close();
  }
}

/**
 * Whether this browser writes a picture as `writing` says, asked of a canvas of
 * one pixel. A browser that cannot write a type answers a PNG with no error
 * (Safari, asked for a WebP), which `encode` refuses at a save; asked when a
 * file is opened, the editor offers a copy as a PNG instead and says why.
 */
export async function canWrite(writing: Writing): Promise<boolean> {
  try {
    const canvas = new OffscreenCanvas(1, 1);
    if (!canvas.getContext('2d')) return false;
    const blob = await canvas.convertToBlob({ type: writing.type, quality: writing.quality });
    return blob.type === writing.type;
  } catch {
    return false;
  }
}

/**
 * The copy the editor shows from: the decoded source, made smaller with the
 * one resize that is good in both browsers where it is larger than a screen
 * needs. The source itself where it is not.
 */
export async function shownCopy(bitmap: ImageBitmap): Promise<ImageBitmap> {
  const screenSide =
    typeof screen === 'undefined'
      ? SHOWN_SIDE_MAX
      : Math.max(screen.width, screen.height) * (globalThis.devicePixelRatio || 1);
  const longest = Math.min(SHOWN_SIDE_MAX, Math.ceil(screenSide));
  const scale = longest / Math.max(bitmap.width, bitmap.height);
  if (scale >= 1) return bitmap;
  return createImageBitmap(bitmap, {
    resizeWidth: Math.max(1, Math.round(bitmap.width * scale)),
    resizeHeight: Math.max(1, Math.round(bitmap.height * scale)),
    resizeQuality: 'high',
  });
}

/**
 * Draw the net transform on the canvas the person sees, filling it, from the
 * copy shown (`shown`, the source at a smaller scale or itself).
 */
export function drawShown(canvas: HTMLCanvasElement, shown: ImageBitmap, t: Transform): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  const scaleX = shown.width / t.source.width;
  const scaleY = shown.height / t.source.height;
  const width = t.crop.width * scaleX;
  const height = t.crop.height * scaleY;
  const [laidWidth, laidHeight] = t.orientation.turns % 2 === 0 ? [width, height] : [height, width];
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.setTransform(canvas.width / laidWidth, 0, 0, canvas.height / laidHeight, 0, 0);
  context.transform(...orientationMatrix(t.orientation, width, height));
  context.drawImage(
    shown,
    t.crop.x * scaleX,
    t.crop.y * scaleY,
    width,
    height,
    0,
    0,
    width,
    height
  );
}

/** A canvas the browser can make at this size: one it draws on and reads back. */
export function canvasWorks(width: number, height: number): boolean {
  return canvasAnswers(new OffscreenCanvas(width, height).getContext('2d'));
}

/**
 * Whether a 2D context really draws. A canvas over the browser's limit is made
 * without an error, and then draws nothing (Chromium) or throws on a read
 * (Firefox); so one pixel is drawn and read back, then cleared.
 */
function canvasAnswers(context: OffscreenCanvasRenderingContext2D | null): boolean {
  if (!context) return false;
  try {
    context.fillStyle = '#000';
    context.fillRect(0, 0, 1, 1);
    const alpha = context.getImageData(0, 0, 1, 1).data[3];
    context.clearRect(0, 0, 1, 1);
    return alpha === 255;
  } catch {
    return false;
  }
}

/**
 * The full-size picture the transform makes of the source: decoded once, cut
 * and resized in one step where it is resized (the one resize that is good in
 * both browsers), then laid by its orientation in one exact move of pixels. The
 * canvas it is drawn on is checked before anything is drawn.
 */
export async function render(
  blob: Blob,
  t: Transform,
  decodeWith: Decode = decode
): Promise<OffscreenCanvas> {
  const canvas = new OffscreenCanvas(t.width, t.height);
  const context = canvas.getContext('2d');
  if (!context || !canvasAnswers(context)) throw new Error(words.tooLargeToWork(t.width, t.height));
  const bitmap = await decodeWith(blob, t.source);
  let piece: ImageBitmap | null = null;
  try {
    if (bitmap.width !== t.source.width || bitmap.height !== t.source.height) {
      throw new Error(words.sourceChanged);
    }
    const { crop } = t;
    let from = { x: crop.x, y: crop.y, width: crop.width, height: crop.height };
    if (isResampled(t)) {
      // Resized in the source's axes, so the turn after it is a move of pixels.
      const [width, height] =
        t.orientation.turns % 2 === 0 ? [t.width, t.height] : [t.height, t.width];
      piece = await createImageBitmap(bitmap, crop.x, crop.y, crop.width, crop.height, {
        resizeWidth: width,
        resizeHeight: height,
        resizeQuality: 'high',
      });
      from = { x: 0, y: 0, width, height };
    }
    context.imageSmoothingEnabled = false;
    context.setTransform(...orientationMatrix(t.orientation, from.width, from.height));
    context.drawImage(
      piece ?? bitmap,
      from.x,
      from.y,
      from.width,
      from.height,
      0,
      0,
      from.width,
      from.height
    );
    return canvas;
  } finally {
    bitmap.close();
    piece?.close();
  }
}

/**
 * The file a save writes of `source` under `t`: the full-size picture worked,
 * written, and its canvas let go at once and not when the collector comes, since
 * a full-size picture is large. The page and the format's worker both call it.
 */
export async function written(
  source: Blob,
  t: Transform,
  writing: Writing,
  decodeWith: Decode = decode
): Promise<Blob> {
  const canvas = await render(source, t, decodeWith);
  try {
    return await encode(canvas, writing);
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/**
 * Write the canvas as `writing` says, passing its quality every time, and check
 * the answer: a browser that cannot write a type answers PNG with no error, one
 * over its limit answers nothing, and one may cut the picture to a size it can
 * write (Chromium's WebP and JPEG), so the size is read from the file's first
 * bytes and must be the canvas's. Each rejects, in words a host may show.
 */
export async function encode(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  writing: Writing
): Promise<Blob> {
  let blob: Blob | null;
  try {
    blob =
      'convertToBlob' in canvas
        ? await canvas.convertToBlob({ type: writing.type, quality: writing.quality })
        : await new Promise<Blob | null>((done) =>
            canvas.toBlob(done, writing.type, writing.quality)
          );
  } catch {
    blob = null;
  }
  if (!blob || blob.size === 0) throw new Error(words.wroteNothing(writing.name));
  if (blob.type !== writing.type) throw new Error(words.wroteOther(writing.name, blob.type));
  const { width, height } = canvas;
  const head = new Uint8Array(await blob.slice(0, HEAD_BYTES).arrayBuffer());
  let problem = writtenProblem(head, writing, width, height);
  // A header past the first bytes, as no browser writes one: read the whole file.
  if (problem && blob.size > HEAD_BYTES) {
    problem = writtenProblem(new Uint8Array(await blob.arrayBuffer()), writing, width, height);
  }
  if (problem) throw new Error(problem);
  return blob;
}
