// @vitest-environment node
/// <reference types="node" />
// The README's table of what can be saved is the package's table (`kinds.ts`),
// row by row, and its lists of a copy alone and of nothing give each row's reason.
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { KINDS, type KindRow } from './editor/kinds';

const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');

/** The lines under a heading, to the next heading of its level or above. */
function section(heading: string): string[] {
  const lines = readme.split('\n');
  const start = lines.indexOf(heading);
  expect(start, `the README has "${heading}"`).toBeGreaterThan(-1);
  const level = heading.indexOf(' ');
  const end = lines.findIndex(
    (line, at) => at > start && /^#+ /.test(line) && line.indexOf(' ') <= level
  );
  return lines.slice(start + 1, end === -1 ? undefined : end);
}

/** What the table says a row offers, from what the row offers. */
function offers(row: KindRow): string {
  if (row.saves === 'over') return 'over, and a copy with its own ending';
  if (row.saves === 'copy') return `a copy alone, \`${row.writes!.ending}\``;
  return 'nothing';
}

describe('the README', () => {
  it('has the package’s table of what can be saved, row by row', () => {
    const rows = section('## What can be saved')
      .filter((line) => line.startsWith('|'))
      .map((line) =>
        line
          .split('|')
          .slice(1, -1)
          .map((cell) => cell.trim())
      );
    const [head, rule, ...body] = rows;
    expect(head).toEqual(['The file is', '`getSaves()`', 'Written as']);
    expect(rule.every((cell) => /^-+$/.test(cell))).toBe(true);
    expect(body).toEqual(KINDS.map((row) => [row.file, offers(row), row.written]));
  });

  it.each([
    ['### A copy alone', 'copy'],
    ['### Nothing', 'none'],
  ] as const)('lists under "%s" each such row with its reason', (heading, saves) => {
    const items = section(heading)
      .join('\n')
      .split(/\n(?=- )/)
      .map((item) => item.replace(/\s+/g, ' ').trim())
      .filter((item) => item.startsWith('- '));
    expect(items).toEqual(
      KINDS.filter((row) => row.saves === saves).map((row) => `- **${row.file}**: ${row.why}.`)
    );
  });

  it('says under Resize the longest side of each type a save writes, as the table has it', () => {
    const editor = section('## The editor').join(' ').replace(/\s+/g, ' ');
    for (const { writes } of KINDS) {
      if (!writes) continue;
      const side = writes.longest.toLocaleString('en-US');
      expect(editor, writes.name).toMatch(new RegExp(`${side} (pixels )?for a ${writes.name}`));
    }
  });
});
