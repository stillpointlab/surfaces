import { describe, expect, it } from 'vitest';

import {
  collectTagFilterTags,
  emptyTagFilter,
  findUnknownTags,
  isTagFilterEmpty,
  matchesTagFilter,
  parseTagFilter,
  serializeTagFilter,
  suggestClosestTag,
  TASKS_FILTER_MIXED_OPERATORS,
  TASKS_FILTER_SYNTAX_ERROR,
  UNTAGGED_TAG,
} from './tagFilter.js';

import type { TagFilterGroup, TagFilterNode } from './tagFilter.js';

function mustParse(input: string): TagFilterGroup {
  const res = parseTagFilter(input);
  expect(res.ok).toBe(true);
  if (!res.ok) throw new Error(res.message);
  return { type: res.type, op: res.op, not: res.not, children: res.children };
}

describe('emptyTagFilter and isTagFilterEmpty', () => {
  it('creates an empty root AND group and recognizes empty ASTs recursively', () => {
    const empty = emptyTagFilter();
    expect(empty).toEqual({ type: 'group', op: 'AND', not: false, children: [] });
    expect(isTagFilterEmpty(empty)).toBe(true);
    expect(
      isTagFilterEmpty({
        type: 'group',
        op: 'OR',
        not: true,
        children: [{ type: 'group', op: 'AND', not: false, children: [] }],
      })
    ).toBe(true);
    expect(isTagFilterEmpty({ type: 'tag', tag: '   ', not: false })).toBe(true);
    expect(isTagFilterEmpty({ type: 'tag', tag: 'apps', not: false })).toBe(false);
    expect(
      isTagFilterEmpty({
        type: 'group',
        op: 'AND',
        not: false,
        children: [
          { type: 'group', op: 'OR', not: false, children: [] },
          { type: 'tag', tag: 'apps', not: false },
        ],
      })
    ).toBe(false);
  });
});

describe('parseTagFilter', () => {
  it('returns an empty filter for blank or whitespace input', () => {
    expect(mustParse('')).toEqual(emptyTagFilter());
    expect(mustParse('   \t\n  ')).toEqual(emptyTagFilter());
  });

  it('wraps a single tag or negated tag in a root TagFilterGroup', () => {
    expect(mustParse('apps')).toEqual({
      type: 'group',
      op: 'AND',
      not: false,
      children: [{ type: 'tag', tag: 'apps', not: false }],
    });
    expect(mustParse('NOT apps')).toEqual({
      type: 'group',
      op: 'AND',
      not: false,
      children: [{ type: 'tag', tag: 'apps', not: true }],
    });
  });

  it('normalizes tags to lowercase and maps bare untagged to UNTAGGED_TAG', () => {
    expect(mustParse('Apps AND Quick-Win')).toEqual({
      type: 'group',
      op: 'AND',
      not: false,
      children: [
        { type: 'tag', tag: 'apps', not: false },
        { type: 'tag', tag: 'quick-win', not: false },
      ],
    });
    expect(mustParse('untagged')).toEqual({
      type: 'group',
      op: 'AND',
      not: false,
      children: [{ type: 'tag', tag: UNTAGGED_TAG, not: false }],
    });
    expect(mustParse('UNTAGGED or (NOT UntAggEd)')).toEqual({
      type: 'group',
      op: 'OR',
      not: false,
      children: [
        { type: 'tag', tag: UNTAGGED_TAG, not: false },
        { type: 'tag', tag: UNTAGGED_TAG, not: true },
      ],
    });
  });

  it('matches operators case-insensitively and handles nested groups', () => {
    expect(mustParse('(apps and (polish or quick-win) and not formats)')).toEqual({
      type: 'group',
      op: 'AND',
      not: false,
      children: [
        { type: 'tag', tag: 'apps', not: false },
        {
          type: 'group',
          op: 'OR',
          not: false,
          children: [
            { type: 'tag', tag: 'polish', not: false },
            { type: 'tag', tag: 'quick-win', not: false },
          ],
        },
        { type: 'tag', tag: 'formats', not: true },
      ],
    });
  });

  it('supports negated groups and double negation', () => {
    expect(mustParse('NOT (apps OR formats)')).toEqual({
      type: 'group',
      op: 'OR',
      not: true,
      children: [
        { type: 'tag', tag: 'apps', not: false },
        { type: 'tag', tag: 'formats', not: false },
      ],
    });
    expect(mustParse('NOT NOT apps')).toEqual({
      type: 'group',
      op: 'AND',
      not: false,
      children: [{ type: 'tag', tag: 'apps', not: false }],
    });
  });

  it('rejects mixed AND and OR at the same parenthesis depth', () => {
    for (const expr of [
      'apps AND polish OR quick-win',
      'apps OR polish AND quick-win',
      '(apps AND polish OR quick-win)',
      'apps AND (polish OR quick-win AND docs)',
    ]) {
      const res = parseTagFilter(expr);
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe(TASKS_FILTER_MIXED_OPERATORS);
        expect(res.message).toMatch(/\(\.\.\.\)/);
      }
    }
  });

  it('rejects malformed syntax, commas, and functional prefix AND(...)/OR(...)', () => {
    const invalid = [
      '()',
      '(   )',
      '(',
      ')',
      '(apps',
      'apps)',
      '(apps AND polish))',
      '((apps AND polish)',
      'AND',
      'OR',
      'NOT',
      'apps AND',
      'apps OR',
      'apps AND NOT',
      'AND apps',
      'OR apps',
      'apps AND OR polish',
      'apps polish',
      '(apps AND)',
      'AND(apps, polish)',
      'OR(apps, polish)',
      'AND(apps)',
      'apps, polish',
      '(apps, polish)',
      'apps(polish)',
    ];
    for (const expr of invalid) {
      const res = parseTagFilter(expr);
      expect(res.ok, `expected "${expr}" to fail`).toBe(false);
      if (!res.ok) {
        expect(res.code, `expected syntax error for "${expr}"`).toBe(TASKS_FILTER_SYNTAX_ERROR);
        expect(res.message.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('serializeTagFilter and round-trip equivalence', () => {
  it('serializes empty ASTs to empty string', () => {
    expect(serializeTagFilter(emptyTagFilter())).toBe('');
    expect(
      serializeTagFilter({
        type: 'group',
        op: 'OR',
        not: true,
        children: [{ type: 'group', op: 'AND', not: false, children: [] }],
      })
    ).toBe('');
  });

  it('emits canonical parenthesized infix and omits redundant outer parens on single-child groups', () => {
    expect(
      serializeTagFilter({
        type: 'group',
        op: 'AND',
        not: false,
        children: [{ type: 'tag', tag: 'apps', not: false }],
      })
    ).toBe('apps');
    expect(
      serializeTagFilter({
        type: 'group',
        op: 'AND',
        not: false,
        children: [{ type: 'tag', tag: UNTAGGED_TAG, not: false }],
      })
    ).toBe('untagged');
    expect(
      serializeTagFilter({
        type: 'group',
        op: 'AND',
        not: true,
        children: [{ type: 'tag', tag: 'apps', not: false }],
      })
    ).toBe('NOT (apps)');
    expect(
      serializeTagFilter({
        type: 'group',
        op: 'AND',
        not: false,
        children: [
          { type: 'tag', tag: 'apps', not: false },
          {
            type: 'group',
            op: 'OR',
            not: false,
            children: [
              { type: 'tag', tag: 'polish', not: false },
              { type: 'tag', tag: 'quick-win', not: false },
            ],
          },
          { type: 'tag', tag: 'formats', not: true },
        ],
      })
    ).toBe('(apps AND (polish OR quick-win) AND NOT formats)');
  });

  it('round-trips every valid AST via serialize -> parse with identical matching behavior', () => {
    const asts: TagFilterNode[] = [
      emptyTagFilter(),
      mustParse('apps'),
      mustParse('NOT apps'),
      mustParse('untagged'),
      mustParse('NOT untagged'),
      mustParse('apps AND polish'),
      mustParse('apps OR polish'),
      mustParse('NOT (apps AND polish)'),
      mustParse('(apps AND (polish OR quick-win) AND NOT formats)'),
      mustParse('((apps AND NOT major-feature) OR (docs AND untagged))'),
      mustParse('NOT (apps AND NOT (polish OR quick-win))'),
      // Single-child negated root group (from visual builder)
      {
        type: 'group',
        op: 'AND',
        not: true,
        children: [{ type: 'tag', tag: 'apps', not: false }],
      },
      // Negated single-child group wrapping a multi-child group
      {
        type: 'group',
        op: 'AND',
        not: true,
        children: [
          {
            type: 'group',
            op: 'OR',
            not: false,
            children: [
              { type: 'tag', tag: 'apps', not: false },
              { type: 'tag', tag: 'docs', not: false },
            ],
          },
        ],
      },
    ];

    const sampleTagSets: (readonly string[] | undefined)[] = [
      undefined,
      [],
      ['apps'],
      ['Apps', 'Polish'],
      ['apps', 'quick-win', 'formats'],
      ['apps', 'major-feature'],
      ['docs'],
      ['formats'],
    ];

    for (const ast of asts) {
      const serialized = serializeTagFilter(ast);
      const reparsed = mustParse(serialized);
      for (const tags of sampleTagSets) {
        expect(matchesTagFilter(reparsed, tags)).toBe(matchesTagFilter(ast, tags));
      }
      // Canonical serialization is idempotent after one round-trip
      const reserialized = serializeTagFilter(reparsed);
      expect(mustParse(reserialized)).toEqual(reparsed);
    }
  });
});

describe('matchesTagFilter', () => {
  it('matches every card when filter is empty', () => {
    const empty = emptyTagFilter();
    expect(matchesTagFilter(empty, undefined)).toBe(true);
    expect(matchesTagFilter(empty, [])).toBe(true);
    expect(matchesTagFilter(empty, ['apps'])).toBe(true);
  });

  it('uses inclusion semantics with case-insensitive tag matching', () => {
    const apps = mustParse('apps');
    expect(matchesTagFilter(apps, ['apps'])).toBe(true);
    expect(matchesTagFilter(apps, ['Apps', 'polish'])).toBe(true);
    expect(matchesTagFilter(apps, ['formats'])).toBe(false);
    expect(matchesTagFilter(apps, [])).toBe(false);
    expect(matchesTagFilter(apps, undefined)).toBe(false);

    const notApps = mustParse('NOT apps');
    expect(matchesTagFilter(notApps, ['apps'])).toBe(false);
    expect(matchesTagFilter(notApps, ['APPS'])).toBe(false);
    expect(matchesTagFilter(notApps, ['formats'])).toBe(true);
    expect(matchesTagFilter(notApps, [])).toBe(true);
    expect(matchesTagFilter(notApps, undefined)).toBe(true);
  });

  it('matches untagged cards via UNTAGGED_TAG and NOT untagged', () => {
    const untagged = mustParse('untagged');
    expect(matchesTagFilter(untagged, undefined)).toBe(true);
    expect(matchesTagFilter(untagged, [])).toBe(true);
    expect(matchesTagFilter(untagged, ['apps'])).toBe(false);

    const tagged = mustParse('NOT untagged');
    expect(matchesTagFilter(tagged, undefined)).toBe(false);
    expect(matchesTagFilter(tagged, [])).toBe(false);
    expect(matchesTagFilter(tagged, ['apps'])).toBe(true);
  });

  it('evaluates nested AND / OR / NOT groups and ignores empty child groups', () => {
    const expr = mustParse('(apps AND (polish OR quick-win) AND NOT formats)');
    expect(matchesTagFilter(expr, ['apps', 'polish'])).toBe(true);
    expect(matchesTagFilter(expr, ['apps', 'quick-win'])).toBe(true);
    expect(matchesTagFilter(expr, ['apps', 'polish', 'formats'])).toBe(false);
    expect(matchesTagFilter(expr, ['apps', 'docs'])).toBe(false);
    expect(matchesTagFilter(expr, ['polish'])).toBe(false);

    const negatedGroup = mustParse('NOT (apps AND major-feature)');
    expect(matchesTagFilter(negatedGroup, ['apps', 'major-feature'])).toBe(false);
    expect(matchesTagFilter(negatedGroup, ['apps', 'polish'])).toBe(true);
    expect(matchesTagFilter(negatedGroup, [])).toBe(true);

    // An empty child inside an OR group must not vacuously match every card.
    const orWithEmptyChild: TagFilterGroup = {
      type: 'group',
      op: 'OR',
      not: false,
      children: [
        { type: 'group', op: 'AND', not: false, children: [] },
        { type: 'tag', tag: 'apps', not: false },
      ],
    };
    expect(matchesTagFilter(orWithEmptyChild, ['apps'])).toBe(true);
    expect(matchesTagFilter(orWithEmptyChild, ['formats'])).toBe(false);
  });
});

describe('collectTagFilterTags, findUnknownTags, and suggestClosestTag', () => {
  it('collects unique non-untagged tags in encounter order and identifies unknown tags', () => {
    const ast = mustParse('(apps AND (polsh OR untagged OR apps) AND NOT formats)');
    expect(collectTagFilterTags(ast)).toEqual(['apps', 'polsh', 'formats']);
    expect(findUnknownTags(ast, ['Apps', 'polish', 'formats'])).toEqual(['polsh']);
    expect(findUnknownTags(emptyTagFilter(), ['apps'])).toEqual([]);
  });

  it('suggests the closest known tag within edit distance or null when none is close', () => {
    const known = ['apps', 'polish', 'quick-win', 'formats'];
    expect(suggestClosestTag('polsh', known)).toBe('polish');
    expect(suggestClosestTag('formts', known)).toBe('formats');
    expect(suggestClosestTag('completely-unrelated', known)).toBeNull();
    expect(suggestClosestTag(UNTAGGED_TAG, known)).toBeNull();
  });
});
