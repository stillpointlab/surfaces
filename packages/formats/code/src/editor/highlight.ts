import type { HighlightStyle } from '@codemirror/language';
import type { Extension } from '@codemirror/state';

type LanguageModule = typeof import('@codemirror/language');

/**
 * The colours of the code: CodeMirror's default highlight style, with each of
 * its colours put under a `--spl-code-*` property a host may set. The default's
 * own colour is the fallback, so a host that sets none sees what it saw before.
 * The default is drawn for a light ground: keywords are `#708` and a variable's
 * definition `#00f`, which do not read on a dark one. A host with a dark scheme
 * sets the properties there.
 *
 * Keyed by the default's colour, so the tags each colour is given to stay
 * CodeMirror's own (`defaultHighlightStyle.specs`).
 */
export const CODE_HIGHLIGHT_TOKENS: Readonly<Record<string, string>> = {
  '#404740': '--spl-code-meta',
  '#708': '--spl-code-keyword',
  // An atom, a boolean, a URL, a label
  '#219': '--spl-code-atom',
  // A number and any other literal; an inserted line of a patch
  '#164': '--spl-code-literal',
  // A string; a deleted line of a patch
  '#a11': '--spl-code-string',
  // A regular expression, an escape
  '#e40': '--spl-code-regexp',
  // A variable where it is defined
  '#00f': '--spl-code-definition',
  // A local variable
  '#30a': '--spl-code-local',
  // A type, a namespace
  '#085': '--spl-code-type',
  '#167': '--spl-code-class',
  // A macro, a special variable
  '#256': '--spl-code-macro',
  // A property where it is defined
  '#00c': '--spl-code-property',
  '#940': '--spl-code-comment',
  '#f00': '--spl-code-invalid',
};

/** A colour of the default style as the value the code is drawn with. */
export function highlightColor(color: string): string {
  const token = Object.hasOwn(CODE_HIGHLIGHT_TOKENS, color) ? CODE_HIGHLIGHT_TOKENS[color] : null;
  return token === null ? color : `var(${token}, ${color})`;
}

/** CodeMirror's default highlight style, with each colour under its property. */
export function codeHighlightStyle(language: LanguageModule): HighlightStyle {
  return language.HighlightStyle.define(
    language.defaultHighlightStyle.specs.map((spec) =>
      typeof spec.color === 'string' ? { ...spec, color: highlightColor(spec.color) } : spec
    )
  );
}

const made = new WeakMap<LanguageModule, Extension>();

/**
 * The highlighting every code view uses: the editor, the preview and both
 * sides of the diff. Made once for the loaded module, so every view shares one
 * set of style rules.
 */
export function codeHighlighting(language: LanguageModule): Extension {
  let extension = made.get(language);
  if (!extension) {
    extension = language.syntaxHighlighting(codeHighlightStyle(language));
    made.set(language, extension);
  }
  return extension;
}
