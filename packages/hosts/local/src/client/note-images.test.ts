// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { noteImageAddress, noteImagePath, resolveNoteImages } from './note-images';

describe('noteImagePath', () => {
  it.each([
    ['notes/a.md', 'pic.png', 'notes/pic.png'],
    ['notes/a.md', './pic.png', 'notes/pic.png'],
    ['notes/a.md', 'art/pic.png', 'notes/art/pic.png'],
    ['notes/deep/a.md', '../pic.png', 'notes/pic.png'],
    ['notes/a.md', '../pic.png', 'pic.png'],
    ['a.md', 'pic.png', 'pic.png'],
    // From the served folder itself, as a repository's page reads it.
    ['notes/deep/a.md', '/art/pic.png', 'art/pic.png'],
    ['notes/a.md', 'my%20pic.png', 'notes/my pic.png'],
    ['notes/a.md', 'pic.png?raw=true#top', 'notes/pic.png'],
    ['notes/a.md', '  pic.png ', 'notes/pic.png'],
    ['notes/a.md', 'art//pic.png', 'notes/art/pic.png'],
  ])('in %s, %s is %s', (note, address, path) => {
    expect(noteImagePath(note, address)).toBe(path);
  });

  it.each([
    ['another origin', 'https://example.com/pic.png'],
    ['an origin with no scheme', '//example.com/pic.png'],
    ['a data address', 'data:image/png;base64,AAAA'],
    ['a script address', 'javascript:alert(1)'],
    ['nothing', ''],
    ['a fragment alone', '#top'],
    ['a climb out of the folder', '../../pic.png'],
    ['a climb out from the top', '/../pic.png'],
    ['an encoded slash', 'art%2Fpic.png'],
    ['a backslash', 'art\\pic.png'],
    ['what cannot be decoded', '%E0%A4%A.png'],
    ['the served folder itself', '/'],
  ])('leaves %s as written', (_, address) => {
    expect(noteImagePath('notes/a.md', address)).toBeNull();
  });
});

describe('resolveNoteImages', () => {
  const body = (markup: string): HTMLElement => {
    const element = document.createElement('div');
    element.innerHTML = markup;
    return element;
  };
  const sources = (root: HTMLElement): (string | null)[] =>
    [...root.querySelectorAll('img')].map((image) => image.getAttribute('src'));

  it('points a picture beside the note at the raw route, and leaves the others', () => {
    const root = body(
      '<img src="pic.png"><img src="../my art/a b.svg"><img src="https://example.com/x.png"><img src="../../out.png"><img>'
    );
    resolveNoteImages(root, 'notes/a.md');

    expect(sources(root)).toEqual([
      '/api/raw/notes/pic.png',
      '/api/raw/my%20art/a%20b.svg',
      'https://example.com/x.png',
      '../../out.png',
      null,
    ]);
  });

  it('reads the address as written when it runs again, and when the note has moved', () => {
    const root = body('<img src="pic.png"><img src="/top.png">');
    resolveNoteImages(root, 'notes/a.md');
    resolveNoteImages(root, 'notes/a.md');
    expect(sources(root)).toEqual(['/api/raw/notes/pic.png', '/api/raw/top.png']);

    resolveNoteImages(root, 'elsewhere/a.md');
    expect(sources(root)).toEqual(['/api/raw/elsewhere/pic.png', '/api/raw/top.png']);
  });
});

describe('noteImageAddress', () => {
  it('gives the raw route’s address of a file in the folder, as the note’s editor asks', () => {
    expect(noteImageAddress('notes/a.md', 'pic.png')).toBe('/api/raw/notes/pic.png');
    expect(noteImageAddress('notes/a.md', '../art/a b.svg?v=2')).toBe('/api/raw/art/a%20b.svg');
    expect(noteImageAddress('a.md', '/top.png')).toBe('/api/raw/top.png');
  });

  it('gives none for an address that is not a file in the folder', () => {
    for (const written of [
      'https://example.com/x.png',
      'data:image/png;base64,AA==',
      '../../x.png',
      '',
    ]) {
      expect(noteImageAddress('notes/a.md', written)).toBeNull();
    }
  });
});
