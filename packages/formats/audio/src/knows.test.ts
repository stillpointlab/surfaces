// @vitest-environment node
/// <reference types="node" />
// What the audio format knows by a file's first bytes, over the package's own samples.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { isAudio } from './knows';

const MEDIA = join(import.meta.dirname, '../dev/media');
const head = (name: string) => new Uint8Array(readFileSync(join(MEDIA, name))).slice(0, 512);
const bytes = (...values: number[]) => new Uint8Array(values);

describe('isAudio', () => {
  it.each([
    'tone.mp3',
    'tone.wav',
    'tone.flac',
    'tone.ogg',
    'tone.oga',
    'tone.opus',
    'tone.m4a',
    'tone.aac',
  ])('knows %s', (name) => {
    expect(isAudio(head(name))).toBe(true);
  });

  it('leaves WebM sound to the video format: the container does not say what is inside', () => {
    expect(isAudio(head('tone.weba'))).toBe(false);
  });

  it('says no to noise under a sound’s ending', () => {
    expect(isAudio(head('noise.mp3'))).toBe(false);
  });

  it('knows an MP3 with no tag by its first frame, layer III or II', () => {
    expect(isAudio(bytes(0xff, 0xfb, 0x90, 0x00))).toBe(true);
    expect(isAudio(bytes(0xff, 0xf3, 0x48, 0xc4))).toBe(true);
    expect(isAudio(bytes(0xff, 0xfd, 0x90, 0x00))).toBe(true);
    // Too short to hold a frame's header, a bit rate that is none, a rate that is none.
    expect(isAudio(bytes(0xff, 0xfb, 0x90))).toBe(false);
    expect(isAudio(bytes(0xff, 0xfb, 0xf0, 0x00))).toBe(false);
    expect(isAudio(bytes(0xff, 0xfb, 0x00, 0x00))).toBe(false);
    expect(isAudio(bytes(0xff, 0xfb, 0x9c, 0x00))).toBe(false);
  });

  it('says no to a UTF-16 text file, whose byte order mark looks like a layer I frame', () => {
    const utf16 = new Uint8Array([
      0xff,
      0xfe,
      ...[...'hello'].flatMap((c) => [c.charCodeAt(0), 0]),
    ]);
    expect(isAudio(utf16)).toBe(false);
    expect(isAudio(bytes(0xfe, 0xff, 0x00, 0x68))).toBe(false);
  });

  it('says no to a JPEG, a film’s MP4, a WebP and a short head', () => {
    expect(isAudio(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe(false);
    expect(isAudio(new TextEncoder().encode('\0\0\0 ftypisom\0\0\x02\0'))).toBe(false);
    expect(isAudio(new TextEncoder().encode('RIFF\x10\0\0\0WEBPVP8 '))).toBe(false);
    expect(isAudio(new TextEncoder().encode('RIFF'))).toBe(false);
    expect(isAudio(new TextEncoder().encode('Ogg'))).toBe(false);
  });
});
