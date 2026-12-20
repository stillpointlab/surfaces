// "A save keeps the file" for <xmdl-editor>: with no edit the text comes back
// byte for byte. The apply view writes nothing to the template, so the one edit
// is a letter typed in the raw text: here the plain textarea, since this package
// registers no <code-editor>. The one case marked `known` is the rule of common's
// line-endings.ts: a file of mixed line endings takes its first throughout once
// it is edited. It is a finding of the review card
// docs/tasks/stage8/phase7/reviews/a-save-without-an-edit.md, named by its id.
import {
  describeSaveKeepsFile,
  rawSurface,
  rawSwitch,
  type SavedEdit,
} from '@stillpointlab/common-format/testing';

import './index';

import type { XmdlEditor } from './xmdl-editor';

/** Show the raw text and type `X` after its first "Two". */
async function typeX(el: XmdlEditor): Promise<void> {
  if (el.getAttribute('view') !== 'raw') {
    rawSwitch(el).click();
    await el.whenReady();
  }
  const area = rawSurface(el);
  if (!(area instanceof HTMLTextAreaElement)) throw new Error('the raw text is not a textarea');
  // A textarea reports every line break as LF, as it would after a keystroke.
  area.value = area.value.replace('Two', 'TwoX');
  area.dispatchEvent(new Event('input', { bubbles: true }));
}

const keeps = (name: string, text: string): SavedEdit<XmdlEditor> => ({
  name,
  text,
  edit: typeX,
  kept: text.replace('Two', 'TwoX'),
});

const template = (eol: string, tail = eol): string =>
  [
    '---',
    'title:   "Two here"   # a comment',
    'version: 0.1.0',
    'outputFileType: markdown',
    'params:',
    '    - {name: title, type: string, required: true}',
    '---',
    '# {{title}}',
    '',
    '* a list  ',
    '\twith a tab',
  ].join(eol) + tail;

describeSaveKeepsFile<XmdlEditor>('xmdl-editor', {
  files: [
    { name: 'an empty file', text: '' },
    // The apply view cannot read this; it opens as raw text.
    { name: 'a template with no frontmatter', text: '# {{title}}\n' },
  ],
  edits: [
    keeps('LF line endings', template('\n')),
    keeps('CRLF line endings', template('\r\n')),
    keeps('CR line endings', template('\r')),
    keeps('no final newline', template('\n', '')),
    keeps('three final newlines', template('\n', '\n\n\n')),
    keeps('a byte order mark', `\uFEFF${template('\n')}`),
    keeps('a template the apply view cannot read', 'Two here, and no frontmatter\n'),

    {
      name: 'XMDL-L1: mixed line endings: every line takes the file\u2019s first',
      text: '---\r\ntitle: Two here\n---\r\nbody\n',
      edit: typeX,
      kept: '---\r\ntitle: TwoX here\n---\r\nbody\n',
      known: 'seed a-save-keeps-the-file, XMDL-L1',
      written: '---\r\ntitle: TwoX here\r\n---\r\nbody\r\n',
    },
  ],
});
