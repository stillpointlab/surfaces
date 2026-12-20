import { describe, expect, it } from 'vitest';

import { parseSheetDocument } from '../document';
import { validateSheetPresentation } from '../presentation/presentation';

import { createDocumentSourceSession } from './source-session';

const BOLD = {
  formats: [{ range: { startRow: 0, endRow: 1, startColumn: 0, endColumn: 1 }, bold: true }],
};

describe('a .sheet document\u2019s source session', () => {
  it('gives back the source while the rows and the presentation are what they were', () => {
    const source = '---\n# kept\nsheet: stillpoint/v1\n---\na,b\n';
    const session = createDocumentSourceSession(source);

    expect(session.serialize([['a', 'b']], session.embeddedPresentation)).toBe(source);
  });

  it('writes the envelope back as its own text when a row changes', () => {
    const envelope = '---\n# kept\nformat: csv\nsheet: "stillpoint/v1"\n\npresentation: {}\n---\n';
    const session = createDocumentSourceSession(`${envelope}a,b\nc,d\n`);
    const rows = [
      ['a', 'B'],
      ['c', 'd'],
    ];

    expect(session.serialize(rows, session.embeddedPresentation)).toBe(`${envelope}a,B\nc,d\n`);
    expect(session.validateCandidate(rows, session.embeddedPresentation)).toBe(true);
  });

  it('writes the body with its own line ending and its final newline or none', () => {
    const crlfBody = createDocumentSourceSession('---\nsheet: stillpoint/v1\n---\na\r\nb\r\n');
    const lfBody = createDocumentSourceSession('---\r\nsheet: stillpoint/v1\r\n---\r\na\nb');

    expect(crlfBody.serialize([['A'], ['b']], crlfBody.embeddedPresentation)).toBe(
      '---\nsheet: stillpoint/v1\n---\nA\r\nb\r\n'
    );
    expect(lfBody.serialize([['A'], ['b']], lfBody.embeddedPresentation)).toBe(
      '---\r\nsheet: stillpoint/v1\r\n---\r\nA\nb'
    );
    expect(crlfBody.serializeRowsForLimit([['A'], ['b']])).toBe('A\r\nb\r\n');
  });

  it('gives a body of one unended row the envelope\u2019s line ending when a row is added', () => {
    const lf = createDocumentSourceSession('---\nsheet: stillpoint/v1\n---\na');
    const crlf = createDocumentSourceSession('---\r\nsheet: stillpoint/v1\r\n---\r\na');
    // The one newline is inside a cell: it is not a row's end.
    const quoted = createDocumentSourceSession('---\nsheet: stillpoint/v1\n---\n"a\r\nb"');

    expect(lf.serialize([['a'], ['b']], lf.embeddedPresentation)).toBe(
      '---\nsheet: stillpoint/v1\n---\na\nb'
    );
    expect(crlf.serialize([['a'], ['b']], crlf.embeddedPresentation)).toBe(
      '---\r\nsheet: stillpoint/v1\r\n---\r\na\r\nb'
    );
    expect(quoted.serialize([['a\r\nb'], ['c']], quoted.embeddedPresentation)).toBe(
      '---\nsheet: stillpoint/v1\n---\n"a\r\nb"\nc'
    );
  });

  it('writes the envelope anew when the presentation changes, and the body in its own style', () => {
    const session = createDocumentSourceSession(
      '---\n# gone\nsheet: stillpoint/v1\n---\na\r\nb\r\n'
    );
    const written =
      '---\nsheet: stillpoint/v1\nformat: csv\npresentation:\n  formats:\n    - range: A1\n      bold: true\n---\na\r\nb\r\n';

    expect(session.serialize([['a'], ['b']], BOLD)).toBe(written);
    expect(session.validateCandidate([['a'], ['b']], BOLD)).toBe(true);
  });

  it('takes a row change under a presentation the file spells in more rules than it needs', () => {
    // Two rules over one cell, and merges out of order: the editor holds them as
    // one rule and in order, and the envelope's text is still what is written.
    const envelope = [
      '---',
      'sheet: stillpoint/v1',
      'presentation:',
      '  merges:',
      '    - range: A2:B2',
      '    - range: A1:B1',
      '  formats:',
      '    - range: A1:B2',
      '      bold: true',
      '    - range: A1',
      '      bold: false',
      '      italic: true',
      '---',
      '',
    ].join('\n');
    const session = createDocumentSourceSession(`${envelope}a,\nb,\n`);
    const rows = [
      ['A', ''],
      ['b', ''],
    ];

    expect(session.editable).toBe(true);
    expect(session.validateCandidate(rows, session.embeddedPresentation)).toBe(true);
    expect(session.serialize(rows, session.embeddedPresentation)).toBe(`${envelope}A,\nb,\n`);
  });

  it('writes the envelope anew when a rule of the file no longer fits the rows', () => {
    // The second rule sets nothing the editor holds, so the presentation it holds
    // is the same with the last row gone. The file's own rule would not fit.
    const source = [
      '---',
      '# a comment',
      'sheet: stillpoint/v1',
      'presentation:',
      '  formats:',
      '    - range: A1',
      '      bold: true',
      '    - range: A3:B3',
      '      bold: false',
      '---',
      'a,b',
      'c,d',
      'e,f',
    ].join('\n');
    const session = createDocumentSourceSession(source);
    const rows = [
      ['a', 'b'],
      ['c', 'd'],
    ];
    const fewer = validateSheetPresentation(session.embeddedPresentation, {
      rows,
      totalRows: 2,
      maxColumns: 2,
      headerRow: false,
    });
    if (!fewer.ok) throw new Error('the presentation the editor holds should fit two rows');

    const written = session.serialize(rows, fewer.presentation);
    const reparsed = parseSheetDocument(written);
    if (!reparsed.ok) throw new Error('the written document should parse');
    const read = validateSheetPresentation(reparsed.document.presentation, {
      rows,
      totalRows: 2,
      maxColumns: 2,
      headerRow: false,
    });

    expect(session.editable).toBe(true);
    expect(read.ok).toBe(true);
    expect(session.validateCandidate(rows, fewer.presentation)).toBe(true);
    expect(written).toBe(
      '---\nsheet: stillpoint/v1\nformat: csv\npresentation:\n  formats:\n    - range: A1\n      bold: true\n---\na,b\nc,d'
    );
  });

  it('gives back the source of a document it cannot read, whatever it is asked to write', () => {
    const source = '---\nsheet: stillpoint/v1\ntitle: Budget\n---\na\n';
    const session = createDocumentSourceSession(source);

    expect(session.editable).toBe(false);
    expect(session.serialize([['b']], {})).toBe(source);
  });
});
