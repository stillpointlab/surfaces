// What a host needs around `<code-diff>` before the element is there: the three
// ways it treats whitespace, the attributes for a choice, and what the two sides
// differ in that the view does not mark. No DOM and no CodeMirror: importing
// this entry defines nothing and loads nothing.
//
// `<code-diff>` reads each side into an editor, which keeps lines and not their
// endings, so a side that is CRLF where the other is LF shows no line as changed
// for that alone. A host says so in words above the view; that is the note.

/** `compare` marks whitespace as any other change, `ignore` passes over it, `show` draws it. */
export type DiffWhitespace = 'compare' | 'ignore' | 'show';

/** The three modes, in the order a control lists them. */
export const DIFF_WHITESPACE: readonly DiffWhitespace[] = ['compare', 'ignore', 'show'];

export interface DiffOptions {
  whitespace: DiffWhitespace;
  /** Soft-wrap long lines. Left out, the attribute is not given and the element's default (on) holds. */
  wrap?: boolean;
  /** Fold long unchanged regions. Left out, the attribute is not given and the element's default (on) holds. */
  collapseUnchanged?: boolean;
}

/**
 * The `<code-diff>` attributes for a host's options: always the two for
 * whitespace, and `wrap` and `collapse-unchanged` where the option is given.
 */
export function diffAttributes(options: DiffOptions): Record<string, string> {
  const attributes: Record<string, string> = {
    'ignore-whitespace': String(options.whitespace === 'ignore'),
    'show-whitespace': String(options.whitespace === 'show'),
  };
  if (options.wrap !== undefined) attributes.wrap = String(options.wrap);
  if (options.collapseUnchanged !== undefined) {
    attributes['collapse-unchanged'] = String(options.collapseUnchanged);
  }
  return attributes;
}

/** A text's line endings. */
export type LineEndings = 'CRLF' | 'LF' | 'mixed';

/** A text's line endings: `CRLF`, `LF`, both (`mixed`), or `null` for a text of one line. */
export function lineEndings(text: string): LineEndings | null {
  const crlf = text.includes('\r\n');
  const lf = /(^|[^\r])\n/.test(text);
  return crlf && lf ? 'mixed' : crlf ? 'CRLF' : lf ? 'LF' : null;
}

/** Each side's line endings, where both have some and they are not the same. */
export interface EndingsDifference {
  left: LineEndings;
  right: LineEndings;
}

export interface WhitespaceDifference {
  /**
   * `endings`: the sides differ in line endings and nothing else. `whitespace`:
   * they differ in whitespace within lines and nothing else but, perhaps, their
   * endings. `null`: they differ otherwise, and their endings differ too.
   */
  only: 'endings' | 'whitespace' | null;
  /** The two sides' endings where they differ, else `null`. */
  endings: EndingsDifference | null;
}

const oneEnding = (text: string): string => text.replace(/\r\n?/g, '\n');
/** As `<code-diff>`'s `ignore-whitespace` compares: no whitespace within a line. */
const noWhitespace = (text: string): string => text.replace(/[ \t\r\f\v]/g, '');

/**
 * What the two sides differ in that `<code-diff>` does not mark, as data: line
 * endings alone, whitespace alone, or endings beside other changes. `null` where
 * there is nothing of the kind to say: the sides are the same, or they differ
 * and their endings do not.
 */
export function whitespaceDifference(left: string, right: string): WhitespaceDifference | null {
  if (left === right) return null;
  const [was, now] = [lineEndings(left), lineEndings(right)];
  const endings = was !== null && now !== null && was !== now ? { left: was, right: now } : null;
  if (oneEnding(left) === oneEnding(right)) return endings ? { only: 'endings', endings } : null;
  if (noWhitespace(left) === noWhitespace(right)) return { only: 'whitespace', endings };
  return endings ? { only: null, endings } : null;
}

/** The words of a note. A host gives its own for the ones it says differently. */
export interface DiffNoteWords {
  /** The sides differ in whitespace alone. */
  whitespaceOnly: string;
  /** The sides differ in line endings alone. */
  endingsOnly(endings: EndingsDifference): string;
  /** The endings differ beside other changes, or beside whitespace: a sentence that stands after `whitespaceOnly`. */
  endingsToo(endings: EndingsDifference): string;
}

const endingWord = (ending: LineEndings): string => (ending === 'mixed' ? 'mixed endings' : ending);

/**
 * The default words, which name the sides as the element lays them out. A host
 * that knows what its sides are (a commit, a published version) says that.
 */
export const DIFF_NOTE_WORDS: DiffNoteWords = {
  whitespaceOnly: 'The two sides differ in whitespace alone.',
  endingsOnly: ({ left, right }) =>
    `The two sides differ in line endings alone: ${endingWord(left)} on the left, ${endingWord(right)} on the right. No line is marked for that.`,
  endingsToo: ({ left, right }) =>
    `Line endings differ: ${endingWord(left)} on the left, ${endingWord(right)} on the right. No line is marked for that alone.`,
};

/**
 * The note for a difference, or `null` for none: `words` over the defaults, so
 * a host overrides the ones it wants.
 */
export function whitespaceNote(
  difference: WhitespaceDifference | null,
  words: Partial<DiffNoteWords> = {}
): string | null {
  if (!difference) return null;
  const said = { ...DIFF_NOTE_WORDS, ...words };
  const { only, endings } = difference;
  if (only === 'endings') return endings ? said.endingsOnly(endings) : null;
  if (only === 'whitespace') {
    return endings ? `${said.whitespaceOnly} ${said.endingsToo(endings)}` : said.whitespaceOnly;
  }
  return endings ? said.endingsToo(endings) : null;
}
