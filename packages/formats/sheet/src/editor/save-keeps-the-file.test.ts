// "A save keeps the file" for <sheet-editor>: with no edit the text comes back
// byte for byte, and one cell typed over should change that cell and nothing
// else. The editor gives back the text as set while its rows are what they were;
// once a cell differs it writes every row anew, and for a `.sheet` document the
// envelope too. The cases marked `known` say what that changes today. Each is a
// finding of the review card
// docs/tasks/stage8/phase7/reviews/a-save-without-an-edit.md, named by its id.
import { describeSaveKeepsFile, type SavedEdit } from '@stillpointlab/common-format/testing';

import './index';

import type { SheetEditor } from './sheet-editor';

const SEED = 'seed a-save-keeps-the-file';

const key = (key: string) => new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key });

/** Type `TwoX` over cell A1, which reads `Two`, and commit it with Enter. */
function typeX(el: SheetEditor): void {
  const cell = el.shadowRoot?.querySelector<HTMLTableCellElement>('td[tabindex="0"]');
  if (cell?.textContent !== 'Two') throw new Error('the active cell does not read "Two"');
  cell.dispatchEvent(key('Enter'));
  const textarea = el.shadowRoot?.querySelector<HTMLTextAreaElement>('textarea');
  if (!textarea) throw new Error('no edit control opened');
  textarea.dispatchEvent(new InputEvent('beforeinput', { bubbles: true, cancelable: true }));
  textarea.value = 'TwoX';
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  textarea.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
  textarea.dispatchEvent(key('Enter'));
}

const typed = (text: string): string => text.replace('Two', 'TwoX');

/** A file the editor keeps: the save is the file with the cell typed over. */
const keeps = (name: string, text: string): SavedEdit<SheetEditor> => ({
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
): SavedEdit<SheetEditor> => ({
  name: `${id}: ${name}`,
  text,
  edit: typeX,
  kept: typed(text),
  known: `${SEED}, ${id}`,
  written,
});

describeSaveKeepsFile<SheetEditor>('sheet-editor', {
  kind: 'CSV',
  files: [
    { name: 'an empty file', text: '' },
    { name: 'a line break alone', text: '\n' },
    // The grid cannot read these; they open as raw text.
    { name: 'CR line endings', text: 'Two,b\rc,d\r' },
    { name: 'an unclosed quote', text: 'Two,"b\nc,d\n' },
  ],
  edits: [
    keeps('LF line endings', 'Two,b\nc,d\n'),
    keeps('CRLF line endings', 'Two,b\r\nc,d\r\n'),
    keeps('no final newline', 'Two,b\nc,d'),
    keeps('two final newlines', 'Two,b\nc,d\n\n'),
    keeps('a byte order mark', '\uFEFFTwo,b\nc,d\n'),
    keeps('a blank line between rows', 'Two,b\n\nc,d\n'),
    keeps('cells that need their quotes', 'Two,"b, c"\n"say ""hi""","line one\nline two"\n'),
    keeps('rows of different lengths, and empty last cells', 'Two\nb,c,d\ne,f,\n,,,\n'),
    keeps('spaces and tabs in other cells', 'Two, b ,\t\n c,d  \n'),
    keeps('text a spreadsheet would read as more', 'Two,007,1e5,=SUM(A1),+1,2026-01-02,1.50\n'),

    known(
      'SH-M1',
      'mixed line endings: every row takes the file\u2019s first',
      'Two,b\r\nc,d\ne,f\r\n',
      'TwoX,b\r\nc,d\r\ne,f\r\n'
    ),
    known(
      'SH-L1',
      'quotes a cell did not need go, in every row',
      '"Two","b",""\n"c","d, e",f\n',
      'TwoX,b,\nc,"d, e",f\n'
    ),
  ],
});

/** A `.sheet` document: the envelope's lines, then the body. */
const sheet = (envelope: string[], body: string, eol = '\n'): string =>
  ['---', ...envelope, '---', body].join(eol);

const V1 = 'sheet: stillpoint/v1';
const CSV = 'format: csv';

describeSaveKeepsFile<SheetEditor>('sheet-editor', {
  kind: 'a .sheet document',
  open: (el, text) => el.setDocumentSource(text),
  files: [
    { name: 'a body with a final newline', text: sheet([V1, CSV], 'Two,b\nc,d\n') },
    { name: 'a comment in the envelope', text: sheet(['# budget', V1], 'Two,b\n') },
    // The grid cannot read these; they open as raw text.
    { name: 'a key the format does not know', text: sheet([V1, 'title: Budget'], 'Two,b\n') },
    { name: 'a byte order mark', text: `\uFEFF${sheet([V1, CSV], 'Two,b\n')}` },
  ],
  edits: [
    keeps('the envelope as the editor writes it, no final newline', sheet([V1, CSV], 'Two,b\nc,d')),
    keeps('CRLF line endings', sheet([V1, CSV], 'Two,b\r\nc,d', '\r\n')),
    keeps(
      'a presentation as the editor writes it',
      sheet(
        [
          V1,
          CSV,
          'presentation:',
          '  merges:',
          '    - range: A2:B2',
          '  formats:',
          '    - range: A1',
          '      bold: true',
        ],
        'Two,b\nc,'
      )
    ),

    known(
      'SH-H1',
      'a comment in the envelope goes',
      sheet(['# budget, kept by hand', V1, CSV], 'Two,b'),
      sheet([V1, CSV], 'TwoX,b')
    ),
    known(
      'SH-M2',
      'the final newline goes',
      sheet([V1, CSV], 'Two,b\nc,d\n'),
      sheet([V1, CSV], 'TwoX,b\nc,d')
    ),
    known(
      'SH-M3',
      '`format: csv` is added',
      sheet([V1], 'Two,b\nc,d'),
      sheet([V1, CSV], 'TwoX,b\nc,d')
    ),
    known(
      'SH-M4',
      'the body takes the envelope\u2019s line ending',
      sheet([V1, CSV], 'Two,b\r\nc,d'),
      sheet([V1, CSV], 'TwoX,b\nc,d')
    ),
    known(
      'SH-M5',
      'a blank last line of the body becomes a quoted empty cell',
      sheet([V1, CSV], 'Two,b\nc,d\n\n'),
      sheet([V1, CSV], 'TwoX,b\nc,d\n""')
    ),
    known(
      'SH-L1',
      'quotes a cell did not need go, in every row',
      sheet([V1, CSV], '"Two","b"\n"c","d"'),
      sheet([V1, CSV], 'TwoX,b\nc,d')
    ),
    known(
      'SH-L2',
      'the envelope is spelled the editor\u2019s way',
      sheet(
        [CSV, 'sheet: "stillpoint/v1"', '', 'presentation: {formats: [{bold: true, range: A1}]}'],
        'Two,b'
      ),
      sheet(
        [V1, CSV, 'presentation:', '  formats:', '    - range: A1', '      bold: true'],
        'TwoX,b'
      )
    ),
  ],
});
