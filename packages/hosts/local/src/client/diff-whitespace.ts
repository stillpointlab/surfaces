// The Changes view's words about whitespace. What the two sides differ in is
// `@stillpointlab/code-format/diff-options`'s to say, as data; the words here
// are this host's, whose left side is the last commit and whose right side is
// the file.

import { whitespaceDifference, whitespaceNote } from '@stillpointlab/code-format/diff-options';

import { words } from './words';

/**
 * What to say above the Changes view about whitespace, or `null`: the two sides
 * differ in line endings alone or in whitespace alone, or their endings differ
 * beside other changes. `head` is the last commit's text, `file` the file's.
 */
export function changesNote(head: string, file: string): string | null {
  return whitespaceNote(whitespaceDifference(head, file), {
    whitespaceOnly: words.diff.whitespaceOnly,
    endingsOnly: ({ left, right }) => words.diff.endingsOnly(right, left),
    endingsToo: ({ left, right }) => words.diff.endingsToo(right, left),
  });
}
