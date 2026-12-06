// @vitest-environment jsdom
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
