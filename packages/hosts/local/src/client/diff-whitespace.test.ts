import { describe, expect, it } from 'vitest';

import { changesNote } from './diff-whitespace';
import { words } from './words';

// What differs is tested where it lives (`@stillpointlab/code-format/diff-options`).
// These hold this host's words to each case: the file on the right, the last
// commit on the left.
describe('changesNote', () => {
  it('says nothing for equal sides, or for changes that are not whitespace', () => {
    expect(changesNote('a\n', 'a\n')).toBeNull();
    expect(changesNote('a\nb\n', 'a\nc\n')).toBeNull();
    expect(changesNote('one line', 'another line')).toBeNull();
  });

  it('says so when line endings alone differ, naming each side’s', () => {
    expect(changesNote('a\nb\n', 'a\r\nb\r\n')).toBe(words.diff.endingsOnly('CRLF', 'LF'));
    expect(changesNote('a\r\nb\r\n', 'a\nb\r\n')).toBe(words.diff.endingsOnly('mixed', 'CRLF'));
    expect(words.diff.endingsOnly('mixed', 'CRLF')).toContain('mixed endings in the file');
    expect(changesNote('a\nb\n', 'a\r\nb\r\n')).toBe(
      'This file differs from the last commit in line endings alone: CRLF in the file, LF in the last commit. No line is marked for that, and git may still count every line as changed.'
    );
  });

  it('says so when whitespace alone differs', () => {
    expect(changesNote('f() {\n  x;\n}\n', 'f() {\n\tx;\n}\n')).toBe(words.diff.whitespaceOnly);
    expect(changesNote('a b\n', 'a  b \n')).toBe(
      'This file differs from the last commit in whitespace alone.'
    );
    // A blank line is a line, not whitespace within one.
    expect(changesNote('a\nb\n', 'a\n\nb\n')).toBeNull();
  });

  it('says both when whitespace and endings differ, and nothing else', () => {
    expect(changesNote('a b\nc\n', 'a  b\r\nc\r\n')).toBe(
      `${words.diff.whitespaceOnly} ${words.diff.endingsToo('CRLF', 'LF')}`
    );
  });

  it('names the endings beside other changes', () => {
    expect(changesNote('a\nb\n', 'a\r\nc\r\n')).toBe(
      'Line endings differ: CRLF in the file, LF in the last commit. No line is marked for that alone.'
    );
    // A side of one line has no ending to compare.
    expect(changesNote('a', 'b\r\nc\r\n')).toBeNull();
  });
});
