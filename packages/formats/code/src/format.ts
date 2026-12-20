// The `./format` entry: which paths this format opens, the language a path
// implies, and how a host mounts the format (see `FormatDescriptor` in common).
// Importing it defines no element and loads no CodeMirror: each `load()` is the
// package's `./preview` or `./editor` entry, which the build keeps as its own file
// (splitting is on).
import { extensionOf, fileNameOf } from '@stillpointlab/common-format/format';

import type { PreviewElement } from '@stillpointlab/common-format';
import type { FormatDescriptor } from '@stillpointlab/common-format/format';

// Extension → a language name `@codemirror/language-data` resolves (the elements'
// `language` attribute). Copied from Context Manager's `EXTENSION_TO_LANGUAGE` at
// e82fd321, so both hosts class a path the same way.
const LANGUAGES: ReadonlyMap<string, string> = new Map([
  ['.js', 'JavaScript'],
  ['.mjs', 'JavaScript'],
  ['.cjs', 'JavaScript'],
  ['.jsx', 'JavaScript'],
  ['.ts', 'TypeScript'],
  ['.tsx', 'TypeScript'],
  ['.mts', 'TypeScript'],
  ['.cts', 'TypeScript'],
  ['.py', 'Python'],
  ['.luau', 'Luau'],
  ['.json', 'JSON'],
  ['.html', 'HTML'],
  ['.htm', 'HTML'],
  ['.css', 'CSS'],
  ['.scss', 'SCSS'],
  ['.sass', 'Sass'],
  ['.less', 'LESS'],
  ['.java', 'Java'],
  ['.go', 'Go'],
  ['.rs', 'Rust'],
  ['.rb', 'Ruby'],
  ['.php', 'PHP'],
  ['.sh', 'Shell'],
  ['.bash', 'Shell'],
  ['.zsh', 'Shell'],
  ['.sql', 'SQL'],
  ['.yaml', 'YAML'],
  ['.yml', 'YAML'],
  ['.xml', 'XML'],
  ['.c', 'C'],
  ['.h', 'C'],
  ['.cpp', 'C++'],
  ['.cc', 'C++'],
  ['.cxx', 'C++'],
  ['.hpp', 'C++'],
  ['.cs', 'C#'],
  ['.kt', 'Kotlin'],
  ['.kts', 'Kotlin'],
  ['.swift', 'Swift'],
  ['.md', 'Markdown'],
  ['.markdown', 'Markdown'],
]);

/**
 * The language a path implies, by its extension without regard to case
 * (`app.py` → `Python`), or `null` when it has none this format knows: the
 * elements then show plain text with line numbers.
 */
export function languageFromPath(path: string): string | null {
  return LANGUAGES.get(extensionOf(path)) ?? null;
}

// What a new or unindented file of a kind is indented with, where that is not two
// spaces: the editor's `indent-default`. A file that is indented already says so
// itself, whatever is here. Tabs where the format's own rule is a tab (gofmt, a
// Makefile's recipe line, a tab-separated file); four spaces where the language's
// formatter writes four (PEP 8 and Black, rustfmt).
const INDENT_DEFAULTS: ReadonlyMap<string, 'tab' | '4'> = new Map([
  ['.go', 'tab'],
  ['.mk', 'tab'],
  ['.tsv', 'tab'],
  ['.py', '4'],
  ['.rs', '4'],
]);
/** Files known by their whole name, lower-cased. */
const INDENT_DEFAULT_NAMES: ReadonlyMap<string, 'tab'> = new Map([
  ['makefile', 'tab'],
  ['gnumakefile', 'tab'],
]);

/**
 * What a path's new or unindented file is indented with, as the editor's
 * `indent-default` attribute spells it: `'tab'` or `'4'`, or `null` for the
 * editor's own two spaces.
 */
export function indentDefaultFromPath(path: string): 'tab' | '4' | null {
  return (
    INDENT_DEFAULT_NAMES.get(fileNameOf(path).toLowerCase()) ??
    INDENT_DEFAULTS.get(extensionOf(path)) ??
    null
  );
}

/**
 * The attributes a path implies: `language`, none for a path with no known
 * language, and on the editor `indent-default`.
 */
function applyLanguage(element: HTMLElement, path: string): void {
  const language = languageFromPath(path);
  if (language) element.setAttribute('language', language);
  else element.removeAttribute('language');
  if (element.localName !== 'code-editor') return;
  const indent = indentDefaultFromPath(path);
  if (indent) element.setAttribute('indent-default', indent);
  else element.removeAttribute('indent-default');
}

export const codeFormat: FormatDescriptor = {
  id: 'code',
  opens: [...LANGUAGES.keys()],
  needs: 'text',
  preview: { tag: 'code-preview', load: () => import('./preview/index') },
  editor: { tag: 'code-editor', load: () => import('./editor/index') },
  apply(element, file) {
    applyLanguage(element, file.path);
    (element as PreviewElement).setContent(file.text ?? '');
  },
  applyPath: applyLanguage,
};
