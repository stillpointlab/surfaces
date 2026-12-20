import { describe, expect, it } from 'vitest';

import {
  DIFF_NOTE_WORDS,
  DIFF_WHITESPACE,
  diffAttributes,
  lineEndings,
  whitespaceDifference,
  whitespaceNote,
} from './diff-options';

describe('diffAttributes', () => {
  it('gives <code-diff> its two whitespace attributes for each mode', () => {
    expect(DIFF_WHITESPACE).toEqual(['compare', 'ignore', 'show']);
    expect(diffAttributes({ whitespace: 'compare' })).toEqual({
      'ignore-whitespace': 'false',
      'show-whitespace': 'false',
    });
    expect(diffAttributes({ whitespace: 'ignore' })).toEqual({
      'ignore-whitespace': 'true',
      'show-whitespace': 'false',
    });
    expect(diffAttributes({ whitespace: 'show' })).toEqual({
      'ignore-whitespace': 'false',
      'show-whitespace': 'true',
    });
  });

  // Context Manager's `applyDiffPrefs` (src/client/utils/diffView.ts at dde0a282), under
  // the names here: its `normal` is `compare` and its `visual` is `show`.
  it('gives all four attributes as Context Manager sets them, for its twelve combinations', () => {
    for (const whitespace of DIFF_WHITESPACE) {
      for (const wrap of [true, false]) {
        for (const collapseUnchanged of [true, false]) {
          expect(diffAttributes({ whitespace, wrap, collapseUnchanged })).toEqual({
            wrap: String(wrap),
            'collapse-unchanged': String(collapseUnchanged),
            'ignore-whitespace': String(whitespace === 'ignore'),
            'show-whitespace': String(whitespace === 'show'),
          });
        }
      }
    }
  });

  it('leaves out wrap and collapse-unchanged where the option is not given', () => {
    expect(Object.keys(diffAttributes({ whitespace: 'compare', wrap: false }))).toEqual([
      'ignore-whitespace',
      'show-whitespace',
      'wrap',
    ]);
    expect(diffAttributes({ whitespace: 'compare', collapseUnchanged: false })).toEqual({
      'ignore-whitespace': 'false',
      'show-whitespace': 'false',
      'collapse-unchanged': 'false',
    });
  });
});

describe('lineEndings', () => {
  it('names a text’s endings', () => {
    expect(lineEndings('a\nb\n')).toBe('LF');
    expect(lineEndings('a\r\nb\r\n')).toBe('CRLF');
    expect(lineEndings('a\r\nb\n')).toBe('mixed');
    expect(lineEndings('\n')).toBe('LF');
    expect(lineEndings('one line')).toBeNull();
    expect(lineEndings('')).toBeNull();
  });
});

describe('whitespaceDifference', () => {
  it('is null for the same text, and for changes that are not whitespace', () => {
    expect(whitespaceDifference('a\n', 'a\n')).toBeNull();
    expect(whitespaceDifference('a\nb\n', 'a\nc\n')).toBeNull();
    expect(whitespaceDifference('one line', 'another line')).toBeNull();
  });

  it('says endings alone, with each side’s', () => {
    expect(whitespaceDifference('a\nb\n', 'a\r\nb\r\n')).toEqual({
      only: 'endings',
      endings: { left: 'LF', right: 'CRLF' },
    });
    expect(whitespaceDifference('a\r\nb\r\n', 'a\nb\r\n')).toEqual({
      only: 'endings',
      endings: { left: 'CRLF', right: 'mixed' },
    });
  });

  it('says whitespace alone', () => {
    expect(whitespaceDifference('f() {\n  x;\n}\n', 'f() {\n\tx;\n}\n')).toEqual({
      only: 'whitespace',
      endings: null,
    });
    expect(whitespaceDifference('a b\n', 'a  b \n')).toEqual({ only: 'whitespace', endings: null });
    // A blank line is a line, not whitespace within one.
    expect(whitespaceDifference('a\nb\n', 'a\n\nb\n')).toBeNull();
  });

  it('says whitespace with the endings where both differ and nothing else does', () => {
    expect(whitespaceDifference('a b\nc\n', 'a  b\r\nc\r\n')).toEqual({
      only: 'whitespace',
      endings: { left: 'LF', right: 'CRLF' },
    });
  });

  it('gives the endings beside a real change', () => {
    expect(whitespaceDifference('a\nb\n', 'a\r\nc\r\n')).toEqual({
      only: null,
      endings: { left: 'LF', right: 'CRLF' },
    });
  });

  it('has no ending to compare for a text of one line', () => {
    expect(whitespaceDifference('a', 'b\r\nc\r\n')).toBeNull();
    expect(whitespaceDifference('a b', 'a  b')).toEqual({ only: 'whitespace', endings: null });
  });
});

describe('whitespaceNote', () => {
  const endings = { left: 'LF', right: 'CRLF' } as const;

  it('says nothing for no difference', () => {
    expect(whitespaceNote(null)).toBeNull();
  });

  it('says the default words, which name the sides as the element lays them out', () => {
    expect(whitespaceNote({ only: 'whitespace', endings: null })).toBe(
      'The two sides differ in whitespace alone.'
    );
    expect(whitespaceNote({ only: 'endings', endings })).toBe(
      'The two sides differ in line endings alone: LF on the left, CRLF on the right. No line is marked for that.'
    );
    expect(whitespaceNote({ only: null, endings })).toBe(
      'Line endings differ: LF on the left, CRLF on the right. No line is marked for that alone.'
    );
    expect(whitespaceNote({ only: 'whitespace', endings })).toBe(
      `${DIFF_NOTE_WORDS.whitespaceOnly} ${DIFF_NOTE_WORDS.endingsToo(endings)}`
    );
    expect(whitespaceNote({ only: 'endings', endings: { left: 'mixed', right: 'LF' } })).toContain(
      'mixed endings on the left'
    );
  });

  it('takes a host’s words for the ones it gives, and the defaults for the rest', () => {
    const words = {
      whitespaceOnly: 'This file differs from the published version in whitespace alone.',
      endingsOnly: ({ left, right }: { left: string; right: string }) =>
        `${right} here, ${left} there.`,
    };
    expect(whitespaceNote({ only: 'whitespace', endings: null }, words)).toBe(words.whitespaceOnly);
    expect(whitespaceNote({ only: 'endings', endings }, words)).toBe('CRLF here, LF there.');
    expect(whitespaceNote({ only: 'whitespace', endings }, words)).toBe(
      `${words.whitespaceOnly} ${DIFF_NOTE_WORDS.endingsToo(endings)}`
    );
  });
});
