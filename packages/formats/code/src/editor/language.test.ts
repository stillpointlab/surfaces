import { describe, expect, it } from 'vitest';

import { findLanguage } from './language';

describe('findLanguage', () => {
  it('resolves popular languages by name', async () => {
    for (const name of ['python', 'javascript', 'json', 'html', 'css']) {
      expect(await findLanguage(name), name).not.toBeNull();
    }
  });

  it('matches case-insensitively and via aliases', async () => {
    expect(await findLanguage('Python')).not.toBeNull();
    expect(await findLanguage('TypeScript')).not.toBeNull();
    // "ts" is a registered alias/extension for TypeScript.
    expect(await findLanguage('ts')).not.toBeNull();
  });

  it('returns null for unknown names', async () => {
    expect(await findLanguage('not-a-real-language')).toBeNull();
  });

  it('returns null for empty or missing input', async () => {
    expect(await findLanguage('')).toBeNull();
    expect(await findLanguage(null)).toBeNull();
    expect(await findLanguage(undefined)).toBeNull();
  });
});

describe('Luau', () => {
  it('highlights typed syntax, operators and long comments without changing Lua', async () => {
    const mode = await findLanguage('LuAu');
    expect(mode?.name).toBe('Luau');
    expect((await findLanguage('Lua'))?.name).toBe('Lua');
    const support = await mode!.load();
    const source = [
      'export type Count = number',
      '--[=[ continue',
      ']=] local n: Count = 0b10_11',
      'n += 1',
      'if n > 0 then continue end',
      'print(`value: {n}`)',
    ].join('\n');
    const tokens = new Map<string, string>();
    support.language.parser.parse(source).iterate({
      enter(node) {
        tokens.set(source.slice(node.from, node.to), node.name);
      },
    });
    expect(tokens.get('export')).toBe('keyword');
    expect(tokens.get('type')).toBe('keyword');
    expect(tokens.get('number')).toBe('typeName');
    expect(tokens.get('--[=[ continue')).toBe('comment');
    expect(tokens.get(']=]')).toBe('comment');
    expect(tokens.get('0b10_11')).toBe('number');
    expect(tokens.get('+=')).toBe('operator');
    expect(tokens.get('continue')).toBe('keyword');
    expect(tokens.get('`value: {n}`')).toBe('string');
  });
});
