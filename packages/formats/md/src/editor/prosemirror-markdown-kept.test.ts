// What a block holds that the editor does not show or does not edit, and a save
// of that block must still write: findings MD-H1, H2, H4, H7, H8, H9 and H10 of
// docs/tasks/stage8/phase7/reviews/a-save-without-an-edit.md. Each was lost
// when its block was written anew.
import { DOMParser as ProseMirrorDOMParser, DOMSerializer } from 'prosemirror-model';
import { describe, expect, it } from 'vitest';

import { getMarkdownParser, getMarkdownSerializer } from './prosemirror-markdown';

import type { Node } from 'prosemirror-model';

const parser = getMarkdownParser();
const serializer = getMarkdownSerializer();

/** The text written anew: with no source, every block is the serializer's. */
const rewritten = (markdown: string): string => serializer.serialize(parser.parse(markdown));

/** Written anew, the text reads back as the document it was. */
function expectStable(markdown: string): void {
  const doc = parser.parse(markdown);
  expect(parser.parse(serializer.serialize(doc)).eq(doc)).toBe(true);
}

function nodesOfType(doc: Node, name: string): Node[] {
  const found: Node[] = [];
  doc.descendants((node) => {
    if (node.type.name === name) found.push(node);
  });
  return found;
}

describe('a picture', () => {
  it('keeps the whole of its description, past its first emphasis', () => {
    const [image] = nodesOfType(parser.parse('![a *b* **c** `d` e](pic.png)'), 'image');
    expect(image.attrs.alt).toBe('a b c d e');
    expect(rewritten('![a *b* **c** `d` e](pic.png)')).toBe('![a b c d e](pic.png)');
  });

  it('takes a picture inside its description as that picture\u2019s description', () => {
    const [image] = nodesOfType(parser.parse('![a ![inner](i.png) b](pic.png)'), 'image');
    expect(image.attrs.alt).toBe('a inner b');
  });

  it('has no description when it was given none', () => {
    const [image] = nodesOfType(parser.parse('![](pic.png)'), 'image');
    expect(image.attrs.alt).toBeNull();
    expect(rewritten('![](pic.png)')).toBe('![](pic.png)');
  });

  it('is kept in a table cell, with its title', () => {
    const table = '| a | b |\n| --- | --- |\n| ![i](p.png "t") | c |';
    const [image] = nodesOfType(parser.parse(table), 'image');
    expect(image.attrs).toMatchObject({ src: 'p.png', alt: 'i', title: 't' });
    expect(rewritten(table)).toBe(`${table}\n`);
    expectStable(table);
  });

  it('keeps the link around it in a table cell', () => {
    const table = '| a |\n| --- |\n| [![i](p.png)](https://e.com/x) |';
    expect(rewritten(table)).toBe(`${table}\n`);
  });
});

describe('a table\u2019s column alignment', () => {
  const table = '| L | R | C | N |\n|:--|--:|:-:|---|\n| 1 | 2 | 3 | 4 |';

  it('is read from the row under the header, onto every cell of the column', () => {
    const doc = parser.parse(table);
    const aligns = (name: string): unknown[] =>
      nodesOfType(doc, name).map((cell) => cell.attrs.align);
    expect(aligns('table_header')).toEqual(['left', 'right', 'center', null]);
    expect(aligns('table_cell')).toEqual(['left', 'right', 'center', null]);
  });

  it('is written back in the row under the header', () => {
    expect(rewritten(table)).toBe(
      '| L | R | C | N |\n| :--- | ---: | :---: | --- |\n| 1 | 2 | 3 | 4 |\n'
    );
    expectStable(table);
  });

  it('leaves a table with none as it was written before', () => {
    expect(rewritten('| a | b |\n| --- | --- |\n| 1 | 2 |')).toBe(
      '| a | b |\n| --- | --- |\n| 1 | 2 |\n'
    );
  });

  it('is on the cell\u2019s element, and read back from one', () => {
    const doc = parser.parse(table);
    const dom = DOMSerializer.fromSchema(parser.schema).serializeFragment(doc.content);
    const cells = [...(dom as DocumentFragment).querySelectorAll('td')];
    expect(cells.map((cell) => cell.getAttribute('data-align'))).toEqual([
      'left',
      'right',
      'center',
      null,
    ]);

    const pasted = document.createElement('div');
    pasted.innerHTML =
      '<table><tr><th style="text-align: right">a</th><th align="center">b</th><th>c</th></tr></table>';
    const read = ProseMirrorDOMParser.fromSchema(parser.schema).parse(pasted);
    expect(nodesOfType(read, 'table_header').map((cell) => cell.attrs.align)).toEqual([
      'right',
      'center',
      null,
    ]);
  });
});

describe('a table row\u2019s cells past its header\u2019s columns', () => {
  it('are kept as they were written, and written back', () => {
    const table = '| a | b |\n| --- | --- |\n| 1 | 2 | 3 | 4 \\| x |\n| 5 | 6 |';
    const rows = nodesOfType(parser.parse(table), 'table_row');
    expect(rows.map((row) => row.attrs.rest)).toEqual(['', '3 | 4 \\| x', '']);
    expect(rewritten(table)).toBe(`${table}\n`);
    expectStable(table);
  });

  it('are found in a row written without its outer pipes', () => {
    const rows = nodesOfType(parser.parse('a | b\n--- | ---\n1 | 2 | 3'), 'table_row');
    expect(rows.map((row) => row.attrs.rest)).toEqual(['', '3']);
  });

  it('are none for a row as wide as its header, or narrower', () => {
    const rows = nodesOfType(
      parser.parse('| a | b |\n| --- | --- |\n| 1 | 2 |\n| 3 |'),
      'table_row'
    );
    expect(rows.map((row) => row.attrs.rest)).toEqual(['', '', '']);
  });

  // A table inside a quote or a list has its container's marks on its lines, and
  // its rows' lines are not read: the cells past the header's are not kept there.
  it('are not kept for a table inside a quote', () => {
    const rows = nodesOfType(
      parser.parse('> | a | b |\n> | --- | --- |\n> | 1 | 2 | 3 |'),
      'table_row'
    );
    expect(rows.map((row) => row.attrs.rest)).toEqual(['', '']);
  });
});

describe('a numbered list', () => {
  it('that starts at 0 is written from 0', () => {
    expect(rewritten('0. zero\n1. one')).toBe('0. zero\n1. one');
    expectStable('0. zero\n1. one');
  });

  it('that starts elsewhere is written as before', () => {
    expect(rewritten('5. five\n6. six')).toBe('5. five\n6. six');
    expect(rewritten('1. one\n2. two')).toBe('1. one\n2. two');
  });
});

describe('a code fence\u2019s first line', () => {
  it('keeps the words after the language', () => {
    const fence = '```js title="x" {1,2}\ncode\n```';
    const [block] = nodesOfType(parser.parse(fence), 'code_block');
    expect(block.attrs).toMatchObject({ language: 'js', meta: 'title="x" {1,2}' });
    expect(rewritten(fence)).toBe(fence);
    expectStable(fence);
  });

  it('with a language alone, or nothing, is written as before', () => {
    expect(rewritten('```ts\ncode\n```')).toBe('```ts\ncode\n```');
    expect(rewritten('```\ncode\n```')).toBe('```\ncode\n```');
    const [block] = nodesOfType(parser.parse('```ts\ncode\n```'), 'code_block');
    expect(block.attrs).toMatchObject({ language: 'ts', meta: '' });
  });

  it('takes one space between the language and the rest', () => {
    expect(rewritten('```js    title="x"\ncode\n```')).toBe('```js title="x"\ncode\n```');
  });

  // A backtick fence's first line may hold no backtick, so only a `~~~` fence
  // can have brought one. Written with backticks, the block would not read back.
  it('that holds a backtick keeps its `~~~` fence', () => {
    const fence = '~~~js a`b\ncode ~~~ here\n~~~';
    expect(rewritten(fence)).toBe('~~~~js a`b\ncode ~~~ here\n~~~~');
    expectStable(fence);
  });
});

describe('a code span', () => {
  const codeOf = (markdown: string): string[] => {
    const found: string[] = [];
    parser.parse(markdown).descendants((node) => {
      if (node.isText && node.marks.some((mark) => mark.type.name === 'code')) {
        found.push(node.text ?? '');
      }
    });
    return found;
  };

  it('keeps the spaces at its two ends', () => {
    expect(codeOf('x ``  two  `` y')).toEqual([' two ']);
    expect(rewritten('x ``  two  `` y')).toBe('x `  two  ` y');
    expect(codeOf(rewritten('x ``  two  `` y'))).toEqual([' two ']);
  });

  it('with a space at one end alone, or spaces alone, is written as before', () => {
    expect(rewritten('x ` a` y `b ` z `  ` w')).toBe('x ` a` y `b ` z `  ` w');
    expect(codeOf(rewritten('x ` a` y `b ` z `  ` w'))).toEqual([' a', 'b ', '  ']);
  });

  it('that holds a backtick is written as before', () => {
    expect(rewritten('x `` `tick` `` y')).toBe('x `` `tick` `` y');
    expect(rewritten('x `` a`b `` y')).toBe('x `` a`b `` y');
  });

  it('keeps its spaces and its backticks together', () => {
    const span = 'x ``  `a`  `` y';
    expect(codeOf(span)).toEqual([' `a` ']);
    expect(codeOf(rewritten(span))).toEqual([' `a` ']);
  });

  it('keeps its spaces in a table cell', () => {
    const table = '| a |\n| --- |\n| `  two  ` |';
    expect(rewritten(table)).toBe(`${table}\n`);
  });
});
