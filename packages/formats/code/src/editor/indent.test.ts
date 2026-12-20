import { describe, expect, it } from 'vitest';

import { detectIndent, indentText, parseIndent, resolveIndent } from './indent';

describe('detectIndent', () => {
  it('says nothing for a text with no indented line', () => {
    expect(detectIndent('')).toBeNull();
    expect(detectIndent('a\nb\nc\n')).toBeNull();
    expect(detectIndent('a\n\n   \nb\n')).toBeNull();
  });

  it('reads a tab where most indented lines start with one', () => {
    expect(detectIndent('func main() {\n\tfoo()\n}\n')).toBe('tab');
    expect(detectIndent('all:\n\tcc main.c\n\nclean:\n\trm -f a.out\n')).toBe('tab');
    // One stray line of spaces among tabs.
    expect(detectIndent('a {\n\tb\n\tc\n  d\n}\n')).toBe('tab');
  });

  it('reads the width of spaces', () => {
    expect(detectIndent('if (a) {\n  b();\n  if (c) {\n    d();\n  }\n}\n')).toBe(2);
    expect(detectIndent('def f():\n    if a:\n        return 1\n    return 2\n')).toBe(4);
    expect(detectIndent('a\n        b\n                c\n')).toBe(8);
  });

  it('reads spaces where they outnumber tabs', () => {
    expect(detectIndent('a {\n  b\n  c\n\td\n}\n')).toBe(2);
  });

  it('passes over a block comment’s continuation, one space, and blank lines', () => {
    const text = [
      '/**',
      ' * A comment.',
      ' */',
      'function f() {',
      '    return 1;',
      '',
      '    ',
      '}',
    ].join('\n');
    expect(detectIndent(text)).toBe(4);
    expect(detectIndent('/**\n * only a comment\n */\n')).toBeNull();
  });

  it('holds to the width nine lines in ten agree on, past a line aligned by hand', () => {
    const lines = Array.from({ length: 19 }, () => '    x();');
    expect(detectIndent(['f(a,', '  b);', ...lines].join('\n'))).toBe(4);
    // Odd widths throughout: no unit.
    expect(detectIndent('a\n   b\n   c\n')).toBeNull();
  });

  it('reads a CRLF text as it reads an LF one', () => {
    expect(detectIndent('a {\r\n    b\r\n    \r\n}\r\n')).toBe(4);
  });

  it('looks at the first 2,000 lines', () => {
    const head = Array.from({ length: 2000 }, () => 'x').join('\n');
    expect(detectIndent(`${head}\n\ty\n`)).toBeNull();
  });
});

describe('parseIndent and indentText', () => {
  it('takes the four spellings and nothing else', () => {
    expect(parseIndent('tab')).toBe('tab');
    expect(parseIndent('2')).toBe(2);
    expect(parseIndent('4')).toBe(4);
    expect(parseIndent('8')).toBe(8);
    for (const other of ['auto', '', '3', 'TAB', 'spaces', null, undefined]) {
      expect(parseIndent(other)).toBeNull();
    }
  });

  it('gives the text of one step', () => {
    expect(indentText('tab')).toBe('\t');
    expect(indentText(2)).toBe('  ');
    expect(indentText(8)).toBe('        ');
  });
});

describe('resolveIndent', () => {
  it('takes the host’s word over the text', () => {
    expect(resolveIndent('a\n\tb\n', '4', null)).toBe(4);
    expect(resolveIndent('a\n    b\n', 'tab', '2')).toBe('tab');
  });

  it('takes the text over the host’s default, under auto or no word at all', () => {
    expect(resolveIndent('a\n    b\n', 'auto', 'tab')).toBe(4);
    expect(resolveIndent('a\n\tb\n', null, '2')).toBe('tab');
  });

  it('takes the host’s default for a text that does not say, and two spaces without one', () => {
    expect(resolveIndent('', null, 'tab')).toBe('tab');
    expect(resolveIndent('a\nb\n', 'auto', '4')).toBe(4);
    expect(resolveIndent('a\nb\n', null, null)).toBe(2);
    expect(resolveIndent('', 'nonsense', 'nonsense')).toBe(2);
  });
});
