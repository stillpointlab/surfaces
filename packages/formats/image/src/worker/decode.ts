// The worker's decode. Firefox decodes `createImageBitmap` on the page's main
// thread even when a worker asks, so the page stalled for the decode of a save
// worked here (0.15 s at 24 megapixels, 0.6 s at 100). `ImageDecoder` decodes
// where it is asked, in both browsers, so the worker asks it first.
//
// It is trusted no further than it was checked. The worker decodes as the page
// does (`createImageBitmap` of the file) where:
//
// - there is no `ImageDecoder` (Safari), it cannot read the type, or it fails;
// - its picture is not the size the editor's own decode gave;
// - its frame is not RGB with no alpha channel (`BGRX`, `RGBX`). Two kinds of
//   frame gave other pixels than `createImageBitmap` of the same file, and a
//   save must not depend on where it was worked:
//   - a frame with alpha: Chromium's, of a lossy WebP with a clear part, is
//     off by up to 4 in 255;
//   - a YUV frame (`I420` and its kin), which is turned to RGB by other code
//     than the file's decoder: Chromium hands a JPEG over so on some machines
//     (this repository's CI, not the machine it was written on), off by 1, and
//     with its orientation tag not applied.
//   So a picture with a clear part still stalls Firefox's page for its decode,
//   as does a GIF there (Firefox's frame of a GIF has alpha).
//
// An RGB frame with no alpha is the page's decode pixel for pixel: the file's
// own decoder made its colours, its orientation tag applied, and there is no
// alpha to round. `work.browser.test.ts` holds every frame it is given to that.

import type { Decode } from '../editor/picture';

/** The frame formats that are RGB with no alpha channel, as `VideoFrame.format` names them. */
const TRUSTED = new Set(['BGRX', 'RGBX']);

interface Frame {
  format: string | null;
  close(): void;
}

interface FrameDecoder {
  decode(options: { frameIndex: number; completeFramesOnly: boolean }): Promise<{ image: Frame }>;
  close(): void;
}

interface FrameDecoderClass {
  new (init: { data: ReadableStream<Uint8Array>; type: string }): FrameDecoder;
  isTypeSupported(type: string): Promise<boolean>;
}

/** The source decoded off the page's main thread where the browser can, as the page decodes it. */
export const decodeOffThread: Decode = async (blob, size) =>
  (await byDecoder(blob, size)) ?? createImageBitmap(blob);

/** The first frame by `ImageDecoder`, or `null` where it is not to be had or not to be trusted. */
export async function byDecoder(
  blob: Blob,
  size: { width: number; height: number }
): Promise<ImageBitmap | null> {
  const Decoder = (globalThis as { ImageDecoder?: FrameDecoderClass }).ImageDecoder;
  if (!Decoder || !blob.type) return null;
  let decoder: FrameDecoder | null = null;
  let frame: Frame | null = null;
  try {
    if (!(await Decoder.isTypeSupported(blob.type))) return null;
    decoder = new Decoder({ data: blob.stream(), type: blob.type });
    frame = (await decoder.decode({ frameIndex: 0, completeFramesOnly: true })).image;
    if (!frame.format || !TRUSTED.has(frame.format)) return null;
    const bitmap = await createImageBitmap(frame as unknown as ImageBitmapSource);
    if (bitmap.width === size.width && bitmap.height === size.height) return bitmap;
    bitmap.close();
    return null;
  } catch {
    return null;
  } finally {
    frame?.close();
    decoder?.close();
  }
}
