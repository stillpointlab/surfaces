// How the code editor indents a file: by a tab, or by 2, 4 or 8 spaces. The
// unit is read from the text the editor is given, so a file is edited in the
// style it is already written in. No DOM and no CodeMirror.

/** One step of indentation: a tab, or this many spaces. */
export type EditorIndent = 'tab' | 2 | 4 | 8;

/** The unit for a file that says nothing itself and whose host gives no default. */
export const DEFAULT_INDENT: EditorIndent = 2;

const WIDTHS = [8, 4, 2] as const;
/** The text looked at: enough to know a file's style, and a bound on a large one. */
const MAX_LINES = 2000;
/** The share of the lines indented with spaces that a width has to divide. */
const AGREEMENT = 0.9;

/** `tab`, `2`, `4` or `8` as an attribute spells it, else `null` (`auto`, missing, anything else). */
export function parseIndent(value: string | null | undefined): EditorIndent | null {
  if (value === 'tab') return 'tab';
  if (value === '2') return 2;
  if (value === '4') return 4;
  if (value === '8') return 8;
  return null;
}

/** The text one step of `indent` inserts. */
export function indentText(indent: EditorIndent): string {
  return indent === 'tab' ? '\t' : ' '.repeat(indent);
}

/**
 * The unit a text is indented with, or `null` when it does not say: no line of
 * its first 2,000 is indented, or its lines agree on no width.
 *
 * Where more indented lines start with a tab than with spaces, a tab. Else the
 * widest of 8, 4 and 2 that divides the leading spaces of nine in ten of the
 * lines indented with spaces. A line that is blank, that starts with one space,
 * or that continues a block comment (` * …`) says nothing about the unit.
 */
export function detectIndent(text: string): EditorIndent | null {
  let tabs = 0;
  const widths: number[] = [];
  let from = 0;
  for (let line = 0; line < MAX_LINES && from <= text.length; line += 1) {
    let to = text.indexOf('\n', from);
    if (to === -1) to = text.length;
    const first = text.charCodeAt(from);
    if (first === 9) {
      tabs += 1;
    } else if (first === 32) {
      let width = 1;
      while (text.charCodeAt(from + width) === 32) width += 1;
      const next = text.charCodeAt(from + width);
      // Blank, mixed with a tab, a comment's continuation, or one space: not counted.
      const blank = from + width >= to || next === 13;
      if (!blank && next !== 9 && next !== 42 && width >= 2) widths.push(width);
    }
    from = to + 1;
  }
  if (tabs > widths.length) return 'tab';
  if (widths.length === 0) return null;
  for (const unit of WIDTHS) {
    const agree = widths.filter((width) => width % unit === 0).length;
    if (agree >= widths.length * AGREEMENT) return unit;
  }
  return null;
}

/**
 * The unit in force: what the host says (`indent`), else what the text says,
 * else the host's default for the file (`indent-default`), else two spaces.
 */
export function resolveIndent(
  text: string,
  said: string | null | undefined,
  fallback: string | null | undefined
): EditorIndent {
  return parseIndent(said) ?? detectIndent(text) ?? parseIndent(fallback) ?? DEFAULT_INDENT;
}
