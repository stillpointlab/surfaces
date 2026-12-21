// @vitest-environment node
// What the video format knows by a file's first bytes, over the package's own
// samples and the neighbours' it must pass over.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { isIsoFilm, isMatroska, isMpegTs, isVideo } from './knows';

const MEDIA = join(import.meta.dirname, '../dev/media');
const FORMATS = join(import.meta.dirname, '../..');
const head = (path: string) => new Uint8Array(readFileSync(path)).slice(0, 512);

describe('isVideo', () => {
  it.each(['clip.mp4', 'clip.m4v', 'clip.mov', 'hls-fmp4/init.mp4'])(
    'knows %s by its ftyp box',
    (name) => {
      expect(isIsoFilm(head(join(MEDIA, name)))).toBe(true);
      expect(isVideo(head(join(MEDIA, name)))).toBe(true);
    }
  );

  it.each(['clip.webm', 'clip.mkv'])('knows %s by its EBML mark', (name) => {
    expect(isMatroska(head(join(MEDIA, name)))).toBe(true);
    expect(isVideo(head(join(MEDIA, name)))).toBe(true);
  });

  it('knows a segment of a stream', () => {
    expect(isMpegTs(head(join(MEDIA, 'hls-mpegts/index0.m2t')))).toBe(true);
    expect(isVideo(head(join(MEDIA, 'hls-mpegts/index0.m2t')))).toBe(true);
  });

  it('takes WebM sound too: the mark does not say what is inside', () => {
    expect(isVideo(head(join(FORMATS, 'audio/dev/media/tone.weba')))).toBe(true);
  });

  it('passes over a picture and sound in the same container', () => {
    expect(isVideo(head(join(FORMATS, 'image/dev/media/quarters.avif')))).toBe(false);
    expect(isVideo(head(join(FORMATS, 'audio/dev/media/tone.m4a')))).toBe(false);
  });

  it('says no to noise under a film’s ending, a fragment with no ftyp, and a short head', () => {
    expect(isVideo(head(join(MEDIA, 'noise.mp4')))).toBe(false);
    expect(isVideo(head(join(MEDIA, 'hls-fmp4/index0.m4s')))).toBe(false);
    expect(isVideo(new Uint8Array([0x1a, 0x45, 0xdf]))).toBe(false);
    expect(isVideo(new TextEncoder().encode('\0\0\0 fty'))).toBe(false);
  });
});
