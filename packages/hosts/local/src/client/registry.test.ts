// @vitest-environment jsdom
/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { codeFormat, languageFromPath } from '@stillpointlab/code-format/format';
import { needsOf } from '@stillpointlab/common-format/format';
import { imageFormat } from '@stillpointlab/image-format/format';
import { describe, expect, it } from 'vitest';

import { createHostRegistry, SVG_LANGUAGE, svgFormat } from './registry';

describe('the host registry', () => {
  const registry = createHostRegistry();

  it('registers the eight formats and the SVG in order, with code as the fallback', () => {
    expect(registry.formats.map((format) => format.id)).toEqual([
      'md',
      'xmdl',
      'sheet',
      'svg',
      'image',
      'audio',
      'video',
      'pdf',
      'code',
    ]);
    expect(registry.fallback?.id).toBe('code');
  });

  it.each([
    ['README.md', 'md'],
    ['notes.MARKDOWN', 'md'],
    ['brief.xmdl', 'xmdl'],
    ['data/table.csv', 'sheet'],
    ['data/merged.sheet', 'sheet'],
    ['img/dot.PNG', 'image'],
    ['img/shape.svg', 'svg'],
    ['img/Shape.SVG', 'svg'],
    ['music/track.mp3', 'audio'],
    ['music/Track.FLAC', 'audio'],
    ['music/take.weba', 'audio'],
    ['film/clip.mp4', 'video'],
    ['film/Clip.MKV', 'video'],
    ['film/take.webm', 'video'],
    ['film/talk/index.m3u8', 'video'],
    ['papers/report.pdf', 'pdf'],
    ['papers/Scan.PDF', 'pdf'],
    ['src/app.ts', 'code'],
    ['types.d.ts', 'code'],
  ])('opens %s with %s', (path, id) => {
    expect(registry.find(path)?.id).toBe(id);
  });

  it('finds nothing for a file with no known extension', () => {
    expect(registry.find('Makefile')).toBeNull();
    expect(registry.find('notes.txt')).toBeNull();
  });

  it('composes the SVG from the image format’s preview and the code format’s editor, given text', () => {
    expect(svgFormat.needs).toBe('url');
    expect(svgFormat.preview).toBe(imageFormat.preview);
    expect(svgFormat.editor?.tag).toBe(codeFormat.editor?.tag);
    expect(svgFormat.editor?.load).toBe(codeFormat.editor?.load);
    expect(needsOf(svgFormat, 'preview')).toBe('url');
    expect(needsOf(svgFormat, 'editor')).toBe('text');
    // XML's highlighting is the code format's own name for it.
    expect(languageFromPath('shape.xml')).toBe(SVG_LANGUAGE);
  });

  it('hands the editor the source with XML’s language, and the preview the address', () => {
    const editor = Object.assign(document.createElement('div'), {
      content: '',
      setContent(this: { content: string }, text: string) {
        this.content = text;
      },
    });
    svgFormat.apply(editor, { path: 'shape.svg', text: '<svg/>' });
    expect(editor.getAttribute('language')).toBe('XML');
    expect(editor.content).toBe('<svg/>');
    const preview = Object.assign(document.createElement('div'), {
      source: [] as unknown[],
      setSource(this: { source: unknown[] }, ...args: unknown[]) {
        this.source = args;
      },
    });
    svgFormat.apply(preview, { path: 'art/shape.svg', url: '/api/raw/art/shape.svg?rev=1' });
    expect(preview.source).toEqual(['/api/raw/art/shape.svg?rev=1', 'shape.svg']);
    expect(preview.hasAttribute('language')).toBe(false);
  });
});

describe("the host registry, told by a file's first bytes", () => {
  const registry = createHostRegistry();
  const FORMATS = join(import.meta.dirname, '../../../../formats');
  const head = (sample: string) =>
    new Uint8Array(readFileSync(join(FORMATS, sample.replace('/', '/dev/media/')))).slice(0, 512);

  it('asks no file for its bytes before it opens: every ending is settled, or read as text', () => {
    for (const path of [
      'main.ts',
      'seg.ts',
      'film.mp4',
      'film.bin',
      'Makefile',
      'paper.pdf',
      'a.svg',
    ]) {
      expect(registry.asksBytes(path), path).toBe(false);
    }
  });

  it.each([
    ['image/quarters.png', 'image'],
    ['image/quarters.jpg', 'image'],
    ['image/quarters.gif', 'image'],
    ['image/quarters.webp', 'image'],
    ['image/quarters.avif', 'image'],
    ['image/quarters.bmp', 'image'],
    ['audio/tone.mp3', 'audio'],
    ['audio/tone.wav', 'audio'],
    ['audio/tone.flac', 'audio'],
    ['audio/tone.ogg', 'audio'],
    ['audio/tone.opus', 'audio'],
    ['audio/tone.m4a', 'audio'],
    ['audio/tone.aac', 'audio'],
    // WebM's mark does not say sound from film: the video preview plays either.
    ['audio/tone.weba', 'video'],
    ['video/clip.mp4', 'video'],
    ['video/clip.m4v', 'video'],
    ['video/clip.mov', 'video'],
    ['video/clip.webm', 'video'],
    ['video/clip.mkv', 'video'],
    ['video/hls-mpegts/index0.m2t', 'video'],
    ['pdf/text.pdf', 'pdf'],
    ['pdf/password.pdf', 'pdf'],
  ])('tells %s under another ending, or none, as %s', (sample, id) => {
    const bytes = head(sample);
    expect(registry.tell('thing.bin', bytes)?.id).toBe(id);
    expect(registry.tell('thing', bytes)?.id).toBe(id);
    // Under a text format's ending, and under another medium's.
    expect(registry.tell('thing.json', bytes)?.id).toBe(id);
    expect(registry.tell(id === 'pdf' ? 'thing.png' : 'thing.pdf', bytes)?.id).toBe(id);
  });

  it.each([
    'video/noise.mp4',
    'audio/noise.mp3',
    'pdf/not-a-pdf.pdf',
    'pdf/jpx.jp2',
    'image/square.svg',
    'video/hls-fmp4/index0.m4s',
    'video/hls-mpegts/index.m3u8',
  ])('tells nothing of %s', (sample) => {
    expect(registry.tell('thing.bin', head(sample))).toBeNull();
  });

  it('gives a segment under `.ts` to the video format, and TypeScript to none', () => {
    expect(registry.find('stream/seg.ts')?.id).toBe('code');
    expect(registry.tell('stream/seg.ts', head('video/hls-mpegts/index1.m2t'))?.id).toBe('video');
    expect(registry.tell('src/main.ts', new TextEncoder().encode('export {};\n'))).toBeNull();
  });
});
