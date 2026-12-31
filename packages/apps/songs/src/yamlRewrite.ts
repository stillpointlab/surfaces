/**
 * Comment-, line-ending-, and final-newline-preserving YAML editing helpers
 * built over `yaml`'s AST (`parseDocument`). Never throws on broken input:
 * syntax errors return a structured refusal.
 */
import { fail, ok } from '@stillpointlab/common-format/app';
import { parseDocument, stringify as stringifyYaml } from 'yaml';

import type { Result } from '@stillpointlab/common-format/app';
import type { Document } from 'yaml';

/** The text's first line break (`\r\n`, `\r`, or `\n`), or `\n` when it has none. */
export function lineBreakOf(text: string): string {
  return /\r\n|\r|\n/.exec(text)?.[0] ?? '\n';
}

/** Replace every line break in `text` with `lineBreak`. */
export function withLineBreak(text: string, lineBreak: string): string {
  return text.replace(/\r\n|\r|\n/g, lineBreak);
}

const YAML_STRINGIFY_OPTIONS = {
  indent: 2,
  lineWidth: 0,
} as const;

/** Render a brand-new YAML file with clean 2-space indentation and trailing LF. */
export function stringifyFreshYaml(value: unknown, headerComment?: string): string {
  const body = stringifyYaml(value, YAML_STRINGIFY_OPTIONS);
  const withTrailing = body.endsWith('\n') ? body : `${body}\n`;
  return headerComment ? `${headerComment}\n${withTrailing}` : withTrailing;
}

/**
 * Mutate an existing YAML document in place while preserving `#` comments,
 * CRLF vs LF line endings, UTF-8 BOM, and whether the file ended with a newline.
 */
export function rewriteYamlDocument(
  content: string,
  mutate: (doc: Document) => Result | void
): Result<{ content: string }> {
  const bom = content.startsWith('\uFEFF') ? '\uFEFF' : '';
  const src = bom === '' ? content : content.slice(1);
  const eol = lineBreakOf(src);
  const hadFinalNewline = /(\r\n|\r|\n)$/.test(src);

  const doc = parseDocument(src);
  if (doc.errors.length > 0) {
    return fail(
      'SONGS_YAML_UNPATCHABLE',
      `YAML parse error: ${doc.errors.map((err) => err.message).join('; ')}`
    );
  }

  const outcome = mutate(doc);
  if (outcome && !outcome.ok) return outcome;

  let rendered = doc.toString(YAML_STRINGIFY_OPTIONS);
  rendered = rendered.replace(/(?:\r\n|\r|\n)+$/, '');
  if (hadFinalNewline) rendered += '\n';
  const normalized = withLineBreak(rendered, eol);
  return ok({ content: `${bom}${normalized}` });
}
