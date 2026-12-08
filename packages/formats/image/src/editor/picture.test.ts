// @vitest-environment node
// Whether a file moves is asked of the browser's ImageDecoder; where there is
// none, or it cannot read the type, the file is taken as still. The rest of
// picture.ts needs a canvas: the browser run.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { frameCount } from './picture';

const bytes = new Uint8Array([0x47, 0x49, 0x46]);

/** An ImageDecoder that reports `frames`, or throws as a browser does for a type it cannot read. */
function decoder(frames: number | 'throws') {
  return class {
    tracks = { ready: Promise.resolve(), selectedTrack: { frameCount: frames as number } };
    completed = Promise.resolve();
    constructor() {
      if (frames === 'throws') throw new DOMException('not supported', 'NotSupportedError');
    }
    close() {}
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('frameCount', () => {
  it('is 1, still, where the browser has no ImageDecoder', async () => {
    vi.stubGlobal('ImageDecoder', undefined);
    expect(await frameCount(bytes, 'image/gif')).toBe(1);
  });

  it('is 1 where ImageDecoder cannot read the type', async () => {
    vi.stubGlobal('ImageDecoder', decoder('throws'));
    expect(await frameCount(bytes, 'image/gif')).toBe(1);
  });

  it('is what ImageDecoder counts once it has read the file', async () => {
    vi.stubGlobal('ImageDecoder', decoder(3));
    expect(await frameCount(bytes, 'image/gif')).toBe(3);
  });
});
