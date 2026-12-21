// The descriptor suite over the `./format` entry alone, so the suite sees the tag
// as importing it left it: one file per extension the format opens, each with a
// URL and no text.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createFormatRegistry } from '@stillpointlab/common-format/format';
import { describeFormatDescriptor } from '@stillpointlab/common-format/testing';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { videoFormat } from './format';
import { isMpegTs } from './knows';

// jsdom has no Media Source Extensions: a playlist is given to the player itself,
// as in a browser that plays HLS on its own, and hls.js is not loaded here.
vi.mock('./preview/hls-engine', () => ({ startHls: () => null }));

// jsdom plays nothing: the pause for an element taken out of the page is stood in for.
beforeAll(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
});

const ENDINGS = ['.mp4', '.m4v', '.webm', '.mov', '.mkv', '.m3u8'];

/** The first 512 bytes of the harness's MPEG-TS segments, named `.m2t` there. */
const segmentHead = (name: string) =>
  new Uint8Array(readFileSync(join(import.meta.dirname, '../dev/media/hls-mpegts', name))).slice(
    0,
    512
  );
const SEGMENTS = ['index0.m2t', 'index1.m2t', 'index2.m2t'].map(segmentHead);

describeFormatDescriptor(
  videoFormat,
  ENDINGS.map((ending) => ({ path: `media/clip${ending}`, url: `/files/media/clip${ending}` })),
  // jsdom loads no media: tell the player its length is known, which it waits for.
  {
    load: (element) =>
      element.shadowRoot?.querySelector('video')?.dispatchEvent(new Event('loadedmetadata')),
    // What `knows` tells: a segment of a stream. Two packets and a part are enough.
    heads: [
      ...SEGMENTS,
      SEGMENTS[0].slice(0, 200),
      ...['clip.mp4', 'clip.mov', 'clip.webm', 'clip.mkv'].map((name) =>
        new Uint8Array(readFileSync(join(import.meta.dirname, '../dev/media', name))).slice(0, 512)
      ),
    ],
  }
);

describe('videoFormat', () => {
  it('opens the five endings and a playlist, in any case, and nothing else', () => {
    const registry = createFormatRegistry([videoFormat]);
    for (const ending of ENDINGS) {
      expect(registry.find(`a/b${ending}`)).toBe(videoFormat);
      expect(registry.find(`a/b${ending.toUpperCase()}`)).toBe(videoFormat);
    }
    // `.ogv` plays its sound alone in both browsers, so it is not opened.
    // A segment of a stream is not opened: its playlist is.
    for (const other of [
      'x.ogv',
      'x.3gp',
      'x.mpg',
      'x.ts',
      'x.m4s',
      'x.m2t',
      'x.mpd',
      'x.mp3',
      'x.ogg',
    ]) {
      expect(registry.find(other)).toBeNull();
    }
  });

  it('may open `.ts`, a segment of a stream, by its bytes alone', () => {
    const typescript = { ...videoFormat, id: 'code', opens: ['.ts'], needs: 'text' as const };
    delete (typescript as { knows?: unknown }).knows;
    delete (typescript as { mayOpen?: unknown }).mayOpen;
    const registry = createFormatRegistry([videoFormat, typescript], { fallback: typescript });

    expect(registry.find('stream/index0.ts')).toBe(typescript);
    // Read as text first: a segment is refused there, and told then.
    expect(registry.asksBytes('stream/index0.ts')).toBe(false);
    expect(registry.tell('stream/index0.ts', SEGMENTS[0])).toBe(videoFormat);
    expect(
      registry.tell('src/main.ts', new TextEncoder().encode('export const a = 1;\n'))
    ).toBeNull();
    // A segment under another ending, or none, is told too.
    expect(registry.tell('stream/index0.bin', SEGMENTS[1])).toBe(videoFormat);
  });

  it('knows an MPEG transport stream by the sync byte of each packet', () => {
    for (const head of SEGMENTS) expect(isMpegTs(head)).toBe(true);
    const packets = (count: number) => {
      const bytes = new Uint8Array(count * 188).fill(0xff);
      for (let at = 0; at < bytes.length; at += 188) bytes[at] = 0x47;
      return bytes;
    };
    expect(isMpegTs(packets(2).slice(0, 189))).toBe(true);
    expect(isMpegTs(packets(3).slice(0, 512))).toBe(true);
    // One packet, one byte, nothing: too little to say.
    expect(isMpegTs(packets(1))).toBe(false);
    expect(isMpegTs(new Uint8Array([0x47]))).toBe(false);
    expect(isMpegTs(new Uint8Array(0))).toBe(false);
    // The first packet alone is in step.
    const broken = packets(3);
    broken[376] = 0x00;
    expect(isMpegTs(broken)).toBe(false);
    // A TypeScript file, and one that starts with a G.
    const text = (source: string) => new TextEncoder().encode(source.padEnd(512, ' '));
    expect(isMpegTs(text('export const a = 1;'))).toBe(false);
    expect(isMpegTs(text('Go to the next line.'))).toBe(false);
  });

  it('sets the URL as the source and the file name as its name', async () => {
    await videoFormat.preview.load();
    const element = document.createElement(videoFormat.preview.tag);
    videoFormat.apply(element, { path: 'media/clip.mp4', url: '/files/clip' });

    expect(element.getAttribute('src')).toBe('/files/clip');
    expect(element.getAttribute('name')).toBe('clip.mp4');
  });
});
