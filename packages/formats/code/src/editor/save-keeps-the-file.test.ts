// "A save keeps the file" for <code-editor>: with no edit the text comes back
// byte for byte, and one typed letter changes that letter's place and nothing
// else. The one case marked `known` is the rule of common's line-endings.ts: a
// file of mixed line endings takes its first throughout once it is edited. It is
// a finding of the review card
// docs/tasks/stage8/phase7/reviews/a-save-without-an-edit.md, named by its id.
import { describeSaveKeepsFile, type SavedEdit } from '@stillpointlab/common-format/testing';

import './index';

import type { CodeEditor } from './code-editor';
import type { EditorView } from '@codemirror/view';

/** Type `X` after the text's first "Two", as a keystroke would. */
function typeX(el: CodeEditor): void {
  const { view } = el as unknown as { view: EditorView };
  const at = view.state.doc.toString().indexOf('Two');
  if (at < 0) throw new Error('no text reads "Two"');
  view.dispatch({ changes: { from: at + 'Two'.length, insert: 'X' }, userEvent: 'input.type' });
}

const keeps = (name: string, text: string): SavedEdit<CodeEditor> => ({
  name,
  text,
  edit: typeX,
  kept: text.replace('Two', 'TwoX'),
});

describeSaveKeepsFile<CodeEditor>('code-editor', {
  files: [
    { name: 'an empty file', text: '' },
    { name: 'blank lines alone', text: '\n\n\n' },
  ],
  edits: [
    keeps('LF line endings', 'one\nTwo here\nthree\n'),
    keeps('CRLF line endings', 'one\r\nTwo here\r\nthree\r\n'),
    keeps('CR line endings', 'one\rTwo here\rthree\r'),
    keeps('no final newline', 'one\nTwo here'),
    keeps('one line and no line break', 'Two here'),
    keeps('three final newlines', 'Two here\n\n\n'),
    keeps('a byte order mark', '\uFEFFTwo here\n'),
    keeps('spaces and tabs at line ends and starts', 'one   \n\tTwo here\t \n  three \n'),
    keeps(
      'tabs and spaces mixed in the indentation',
      'def f():\n\tif x:\n        return "Two here"\n'
    ),
    keeps(
      'line breaks Unicode has and the editor does not split at',
      'one\u2028Two here\u2029three\u0085four\ffive\vsix\n'
    ),
    keeps(
      'letters in parts, a face, spaces of no width',
      'e\u0301 \u{1F600} Two here \u00a0\u200b\n'
    ),
    keeps('a line of five thousand letters', `${'x'.repeat(5000)} Two here\n`),

    {
      name: 'CODE-L1: mixed line endings: every line takes the file\u2019s first',
      text: 'one\r\nTwo here\nthree\r\n',
      edit: typeX,
      kept: 'one\r\nTwoX here\nthree\r\n',
      known: 'seed a-save-keeps-the-file, CODE-L1',
      written: 'one\r\nTwoX here\r\nthree\r\n',
    },
  ],
});
