// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { sanitizeMarkdownHtml } from './markdown';
import { noteLinkAddress, resolveNoteLinks } from './note-links';

describe('resolveNoteLinks', () => {
  const body = (markup: string): HTMLElement => {
    const element = document.createElement('div');
    element.innerHTML = markup;
    return element;
  };
  const links = (root: HTMLElement): (string | null)[] =>
    [...root.querySelectorAll('a')].map((link) => link.getAttribute('href'));

  it('points a link to a file in the folder at that file in the page', () => {
    const root = body(
      [
        '<a href="plan.md">beside</a>',
        '<a href="./deep/b.md">below</a>',
        '<a href="../README.md">above</a>',
        '<a href="/docs/a%20b.md">from the served folder</a>',
        '<a href="plan.md#goals">with a heading</a>',
        '<a href="../art/pic #1.png">a picture, with a # in its name</a>',
      ].join('')
    );
    resolveNoteLinks(root, 'notes/a.md');

    expect(links(root)).toEqual([
      '#/file/notes/plan.md',
      '#/file/notes/deep/b.md',
      '#/file/README.md',
      '#/file/docs/a%20b.md',
      '#/file/notes/plan.md',
      // The `#` in the written address began a fragment, as it does in a browser.
      '#/file/art/pic%20',
    ]);
  });

  it('leaves what is not a file in the folder as written', () => {
    const written = [
      'https://example.com/a.md',
      '//example.com/a.md',
      'mailto:me@example.com',
      '#section',
      '../../outside.md',
      '',
    ];
    const root = body(written.map((href) => `<a href="${href}">x</a>`).join('') + '<a>bare</a>');
    resolveNoteLinks(root, 'notes/a.md');

    expect(links(root)).toEqual([...written, null]);
    expect(root.querySelector('[data-note-href]')).toBeNull();
  });

  it('keeps a followed link in the page, and one that leaves in a tab of its own', () => {
    const root = body(
      sanitizeMarkdownHtml('<a href="plan.md">in</a><a href="https://example.com/">out</a>')
    );
    const [inside, outside] = root.querySelectorAll('a');
    expect(inside.getAttribute('target')).toBe('_blank');

    resolveNoteLinks(root, 'notes/a.md');

    expect(inside.getAttribute('href')).toBe('#/file/notes/plan.md');
    expect(inside.hasAttribute('target')).toBe(false);
    expect(inside.hasAttribute('rel')).toBe(false);
    expect(outside.getAttribute('target')).toBe('_blank');
    expect(outside.getAttribute('rel')).toBe('noopener noreferrer');
  });

  it('reads the address as written when it runs again, and when the note has moved', () => {
    const root = body('<a href="plan.md">a</a><a href="/top.md">b</a>');
    resolveNoteLinks(root, 'notes/a.md');
    resolveNoteLinks(root, 'notes/a.md');
    expect(links(root)).toEqual(['#/file/notes/plan.md', '#/file/top.md']);

    resolveNoteLinks(root, 'elsewhere/a.md');
    expect(links(root)).toEqual(['#/file/elsewhere/plan.md', '#/file/top.md']);
  });
});

describe('noteLinkAddress', () => {
  it('gives the page’s address of a file in the folder, as a link followed from the editor asks', () => {
    expect(noteLinkAddress('notes/a.md', 'plan.md')).toBe('#/file/notes/plan.md');
    expect(noteLinkAddress('notes/a.md', '../README.md#install')).toBe('#/file/README.md');
    expect(noteLinkAddress('a.md', '/docs/a%20b.md')).toBe('#/file/docs/a%20b.md');
  });

  it('gives none for an address that is not a file in the folder', () => {
    for (const written of [
      'https://example.com/',
      'mailto:me@example.com',
      '#goals',
      '../../out.md',
      '//host/x',
      '',
    ]) {
      expect(noteLinkAddress('notes/a.md', written)).toBeNull();
    }
  });
});
