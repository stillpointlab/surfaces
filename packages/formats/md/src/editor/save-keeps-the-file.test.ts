// "A save keeps the file" for <md-editor>: with no edit the text comes back byte
// for byte, and one typed letter should change that letter's place and nothing
// else. Every top-level block the edit did not touch is kept (markdown-source.ts);
// the block it did touch is written anew, and the cases marked `known` say what
// that changes today. Each is a finding of the review card
// docs/tasks/stage8/phase7/reviews/a-save-without-an-edit.md, named by its id.
import { describeSaveKeepsFile, type SavedEdit } from '@stillpointlab/common-format/testing';
import { beforeAll, vi } from 'vitest';

import './prosemirror-editor';

import type { ProseMirrorEditor } from './prosemirror-editor';
import type { EditorView } from 'prosemirror-view';

beforeAll(() => {
  // ProseMirror's focus path uses execCommand, which jsdom does not provide.
  if (typeof document.execCommand !== 'function') {
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: vi.fn(() => false),
    });
  }
});

const SEED = 'seed a-save-keeps-the-file';

/** Type `X` after the document's first "Two", as a keystroke would. */
function typeX(el: ProseMirrorEditor): void {
  const { view } = el as unknown as { view: EditorView };
  let at = -1;
  view.state.doc.descendants((node, offset) => {
    if (at < 0 && node.isText && node.text?.includes('Two')) {
      at = offset + node.text.indexOf('Two') + 'Two'.length;
    }
    return at < 0;
  });
  if (at < 0) throw new Error('no text reads "Two"');
  view.dispatch(view.state.tr.insertText('X', at));
}

const typed = (text: string): string => text.replace('Two', 'TwoX');

/** A file the editor keeps: the save is the file with the letter typed. */
const keeps = (name: string, text: string): SavedEdit<ProseMirrorEditor> => ({
  name,
  text,
  edit: typeX,
  kept: typed(text),
});

/** A file the editor does not keep yet: finding `id`, and what it writes today. */
const known = (
  id: string,
  name: string,
  text: string,
  written: string
): SavedEdit<ProseMirrorEditor> => ({
  name: `${id}: ${name}`,
  text,
  edit: typeX,
  kept: typed(text),
  known: `${SEED}, ${id}`,
  written,
});

// Blocks of every kind, each spelled a way the serializer would not spell it.
// An edit to the paragraph in the middle must leave them all as they are.
const AROUND = [
  'Setext\n======',
  'A paragraph\nwrapped by hand   \nwith a hard break.',
  '* star bullets\n* in a list\n\n* that is loose',
  '1) one\n1) one again',
  '| Name | Value |\n|:-----|------:|\n| ![i](p.png) | 1 | extra |',
  '~~~py title="x"\nprint()\n~~~',
  '    indented code',
  '> a quote\nlazily continued',
  '<div class="x">\n  <b>html</b>\n</div>',
  '***',
  'See [a][x], <https://e.com/a_b>, &copy; and `` a`b ``.',
].join('\n\n');
const DEFINITIONS = '[x]: https://e.com "T"\n';

describeSaveKeepsFile<ProseMirrorEditor>('md-editor', {
  files: [
    { name: 'an empty file', text: '' },
    { name: 'a file of blank lines', text: '\n\n \n' },
    { name: 'frontmatter alone', text: '---\ntitle: x\n---\n' },
  ],
  edits: [
    keeps('LF line endings', 'One.\n\nTwo here.\n\nThree.\n'),
    keeps('CRLF line endings', 'One.\r\n\r\nTwo here.\r\n\r\nThree.\r\n'),
    keeps('CR line endings', 'One.\r\rTwo here.\r\rThree.\r'),
    keeps('no final newline', 'One.\n\nTwo here.'),
    keeps('three final newlines', 'One.\n\nTwo here.\n\n\n'),
    keeps('a byte order mark', '\uFEFFTwo here.\n\nOne.\n'),
    keeps('blank lines before the first block', '\n\nTwo here.\n\nOne.\n'),
    keeps(
      'frontmatter, as it was spelled',
      '---\ntitle:   "Spaced"   # a comment\ntags: [a,  b]\n---\n\nOne.\n\nTwo here.\n'
    ),
    keeps(
      'frontmatter, with the letter typed in it',
      '---\ntitle:   "Two here"   # a comment\ntags: [a,  b]\n---\n\nBody\nwrapped by hand.\n'
    ),
    keeps('frontmatter with no blank line after it', '---\ntitle: x\n---\nTwo here.\n\nOne.\n'),
    keeps(
      'every other block, however it was spelled',
      `---\ncolumn: todo\n---\n\n${AROUND}\n\nTwo here.\n\n${AROUND}\n\n${DEFINITIONS}`
    ),
    keeps('inline HTML in the paragraph', 'Two here <kbd>Ctrl</kbd> and <br> done <!-- c -->.\n'),
    keeps('tabs, runs of spaces and a no-break space', 'Two here\tand  two   spaces\u00a0x.\n'),
    keeps('a nested list written the serializer\u2019s way', '- Two here\n  - child\n- second\n'),

    // High: the saved file says something else.
    known(
      'MD-H1',
      'a picture in a table cell goes when another cell is edited',
      '| Two here | b |\n| --- | --- |\n| ![i](p.png) | c |\n',
      '| TwoX here | b |\n| --- | --- |\n|  | c |\n'
    ),
    known(
      'MD-H2',
      'a table loses its column alignment',
      '| Name | Value | Mid |\n|:-----|------:|:---:|\n| Two here | 1 | m |\n',
      '| Name | Value | Mid |\n| --- | --- | --- |\n| TwoX here | 1 | m |\n'
    ),
    known(
      'MD-H3',
      'two neighbouring lists are written as one, and the whole file is rewritten',
      'A paragraph\nwrapped by hand.\n\n- a\n- b\n\n* Two here\n* d\n',
      'A paragraph wrapped by hand.\n\n- a\n- b\n\n\n- TwoX here\n- d\n'
    ),
    known(
      'MD-H4',
      'a picture\u2019s description stops at its first emphasis',
      'Two here ![a *b* c](pic.png) end.\n',
      'TwoX here ![a ](pic.png) end.\n'
    ),
    known('MD-H5', 'a link with no text goes', 'Two here [](empty.md) end.\n', 'TwoX here  end.\n'),
    known(
      'MD-H6',
      'a heading in a list item leaves the list',
      '- # Two here\n- b\n',
      '- \n\n  # TwoX here\n\n- b\n'
    ),
    known(
      'MD-H7',
      'a list numbered from 0 starts at 1',
      '0. Two here\n1. second\n',
      '1. TwoX here\n2. second\n'
    ),
    known(
      'MD-H8',
      'a code span loses the spaces it kept',
      'Two here ``  two  `` done.\n',
      'TwoX here ` two ` done.\n'
    ),
    known(
      'MD-H9',
      'a table row\u2019s cells past the header\u2019s are deleted',
      '| a | b |\n|---|---|\n| Two here | 2 | 3 |\n',
      '| a | b |\n| --- | --- |\n| TwoX here | 2 |\n'
    ),
    known(
      'MD-H10',
      'a code fence keeps its language and drops the words after it',
      '```js title="x" {1,2}\nTwo here\n```\n',
      '```js\nTwoX here\n```\n'
    ),

    // Medium: text outside the block changes, or another tool reads it differently.
    known(
      'MD-M1',
      'the blank lines after the block become one',
      'One.\n\n\n\nTwo here.\n\n\n\nThree.\n',
      'One.\n\n\n\nTwoX here.\n\nThree.\n'
    ),
    known(
      'MD-M2',
      'a blank line appears between blocks that touched',
      '# Head\nTwo here.\n## Next\nmore\n',
      '# Head\n\nTwoX here.\n\n## Next\nmore\n'
    ),
    known(
      'MD-M3',
      'mixed line endings: the block takes the file\u2019s first',
      'One.\r\n\r\nTwo here.\n\nThree.\r\n',
      'One.\r\n\r\nTwoX here.\r\n\r\nThree.\r\n'
    ),
    known(
      'MD-M4',
      'a loose list goes tight',
      '- Two here\n\n- second\n\n- third\n',
      '- TwoX here\n- second\n- third\n'
    ),
    known(
      'MD-M5',
      'TeX between dollar signs is escaped as text',
      'Two here $$\\sum_i x_i$$ and $2 * 3$ done.\n',
      'TwoX here $$\\\\sum_i x_i$$ and $2 \\* 3$ done.\n'
    ),
    known(
      'MD-M6',
      'a footnote\u2019s definition has its brackets escaped',
      'Ref.[^1]\n\n[^1]: Two here note.\n',
      'Ref.[^1]\n\n\\[^1\\]: TwoX here note.\n'
    ),
    known(
      'MD-M7',
      'an escaped tag is written bare',
      'Two here a &lt;tag&gt; and \\<b> done.\n',
      'TwoX here a <tag> and <b> done.\n'
    ),
    known(
      'MD-M8',
      'a named space becomes the invisible character',
      'Two here&nbsp;x &shy; done.\n',
      'TwoX here\u00a0x \u00ad done.\n'
    ),

    known(
      'MD-M9',
      'a letter typed in CRLF frontmatter writes the frontmatter with LF',
      '---\r\ntitle: Two here\r\ntags: [a,  b]\r\n---\r\n\r\nBody.\r\n',
      '---\ntitle: TwoX here\ntags: [a,  b]\n---\n\r\nBody.\r\n'
    ),

    // Low: the block is spelled another way and reads the same.
    known(
      'MD-L1',
      'a hand-wrapped paragraph is written on one line',
      'Two here is a paragraph\nwrapped by hand\nover three lines.\n',
      'TwoX here is a paragraph wrapped by hand over three lines.\n'
    ),
    known(
      'MD-L2',
      'star and plus bullets become dashes',
      '* first\n* Two here\n* third\n',
      '- first\n- TwoX here\n- third\n'
    ),
    known(
      'MD-L3',
      'a list\u2019s indentation becomes two spaces',
      '-   Two here\n    - child a\n\t- child b\n-   second\n',
      '- TwoX here\n  - child a\n  - child b\n- second\n'
    ),
    known(
      'MD-L4',
      'a numbered list is numbered again',
      '1) Two here\n1) second\n10) tenth\n',
      '1. TwoX here\n2. second\n3. tenth\n'
    ),
    known(
      'MD-L5',
      'a hard break of two spaces becomes a backslash',
      'Two here  \nnext line\n',
      'TwoX here\\\nnext line\n'
    ),
    known(
      'MD-L6',
      'underscore emphasis becomes asterisks',
      'Two here _em_ and __strong__.\n',
      'TwoX here *em* and **strong**.\n'
    ),
    known(
      'MD-L7',
      'escapes are added and dropped',
      'Two here 2 * 3 and a ~ b and 1\\. and \\# and \\!.\n',
      'TwoX here 2 \\* 3 and a \\~ b and 1. and # and !.\n'
    ),
    known(
      'MD-L8',
      'a named character becomes the character',
      'Two here &copy; &amp; &mdash;.\n',
      'TwoX here \u00a9 & \u2014.\n'
    ),
    known(
      'MD-L9',
      'a link is spelled another way',
      "Two here [a][x] [b](<a b.md>) [c](c.md 'T') https://e.com/x e.com <me@example.com>.\n\n[x]: https://e.com\n",
      'TwoX here [a](https://e.com) [b](a%20b.md) [c](c.md "T") <https://e.com/x> [e.com](http://e.com) [me@example.com](mailto:me@example.com).\n\n[x]: https://e.com\n'
    ),
    known(
      'MD-L10',
      'a heading is written with one hash mark style',
      'Two here\n========\n',
      '# TwoX here\n'
    ),
    known(
      'MD-L11',
      'a closed heading loses its closing marks',
      '## Two here ##\n',
      '## TwoX here\n'
    ),
    known(
      'MD-L12',
      'a code block becomes a backtick fence',
      '~~~\nTwo here\n~~~\n\n    indented\n',
      '```\nTwoX here\n```\n\n    indented\n'
    ),
    known(
      'MD-L13',
      'a table is ruled again',
      'Name|Value\n-|-\nTwo here|1\nb   |22\n',
      '| Name | Value |\n| --- | --- |\n| TwoX here | 1 |\n| b | 22 |\n'
    ),
    known(
      'MD-L14',
      'a quote\u2019s lines are joined',
      '>Two here\nlazy line\n> third\n',
      '> TwoX here lazy line third\n'
    ),
    known(
      'MD-L15',
      'the spaces at a block\u2019s end and start go',
      '  Two here.   \n\nNext.\n',
      'TwoX here.\n\nNext.\n'
    ),
  ],
});
