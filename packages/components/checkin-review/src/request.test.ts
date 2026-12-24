// The review's pure parts: rows and their checks, groups, what is missing, the
// op, and the message a host over git makes of a title and a body.
import { describe, expect, it } from 'vitest';

import { buildInlineDiffLines } from './diff';
import {
  bodyOf,
  checkinOpOf,
  checkinProblem,
  checkinPrState,
  groupsOf,
  messageOf,
  resolveTargetPr,
  rowsFor,
} from './request';

import type { CheckinFile, CheckinInput, CheckinOpenPr } from './request';

const FILES: CheckinFile[] = [
  { path: 'a.md', label: 'changed' },
  { path: 'new/b.md', from: 'b.md', label: 'moved' },
  { path: 'gone.md', label: 'deleted' },
];

const input = (overrides: Partial<CheckinInput> = {}): CheckinInput => ({
  rows: rowsFor(FILES),
  title: 'A title',
  body: '',
  titleRequired: false,
  branch: null,
  ...overrides,
});

describe('rows', () => {
  it('start checked when the review opens', () => {
    expect(rowsFor(FILES).map((row) => row.checked)).toEqual([true, true, true]);
  });

  it('read again: a row keeps its check, a new one starts unchecked, a gone one goes', () => {
    const rows = rowsFor(FILES);
    rows[0]!.checked = false;
    const again = rowsFor([FILES[0]!, FILES[1]!, { path: 'late.md', label: 'new' }], rows);
    expect(again.map((row) => [row.file.path, row.checked])).toEqual([
      ['a.md', false],
      ['new/b.md', true],
      ['late.md', false],
    ]);
  });
});

describe('groups', () => {
  it('gather rows by group in the order each first appears, rows in their own order', () => {
    const rows = rowsFor([
      { path: 'p2/a.md', label: 'x', group: 'Phase 2' },
      { path: 'order.yaml', label: 'x', group: 'Pool & config' },
      { path: 'p2/b.md', label: 'x', group: 'Phase 2' },
      { path: 'loose.md', label: 'x' },
      { path: 'p1/c.md', label: 'x', group: 'Phase 1' },
      { path: 'loose-2.md', label: 'x', group: '' },
    ]);
    expect(
      groupsOf(rows).map((group) => [group.name, group.rows.map(({ index }) => index)])
    ).toEqual([
      ['Phase 2', [0, 2]],
      ['Pool & config', [1]],
      [null, [3, 5]],
      ['Phase 1', [4]],
    ]);
  });
});

describe('what is missing', () => {
  it('a file, then a required title, then a new branch’s name', () => {
    const none = rowsFor(FILES).map((row) => ({ ...row, checked: false }));
    expect(checkinProblem(input({ rows: none, title: '' }))).toBe('files');
    expect(checkinProblem(input({ title: '  ', titleRequired: true }))).toBe('title');
    expect(checkinProblem(input({ title: '', titleRequired: false }))).toBeNull();
    expect(checkinProblem(input({ branch: '  ' }))).toBe('branch');
    expect(checkinProblem(input({ branch: 'topic' }))).toBeNull();
  });
});

describe('the op', () => {
  it('each checked path, a moved file’s old path too, and only what was given', () => {
    const rows = rowsFor(FILES);
    rows[0]!.checked = false;
    expect(checkinOpOf(input({ rows, title: '  ', body: '\n  \n' }))).toEqual({
      paths: ['new/b.md', 'b.md', 'gone.md'],
    });
    expect(
      checkinOpOf(
        input({
          title: ' Fix it ',
          body: '\n\n  Why:\n# kept\n\n',
          branch: ' topic ',
          onBranch: 'main',
          context: { a: 1 },
        })
      )
    ).toEqual({
      paths: ['a.md', 'new/b.md', 'b.md', 'gone.md'],
      title: 'Fix it',
      body: '  Why:\n# kept',
      branch: 'topic',
      onBranch: 'main',
      context: { a: 1 },
    });
    // Not on a branch is said too; a review that showed none says nothing.
    expect(checkinOpOf(input({ rows: [], title: '', onBranch: null }))).toEqual({
      paths: [],
      onBranch: null,
    });
  });

  it('a message: the title, then the body after a blank line', () => {
    expect(messageOf('  Fix it  ', '')).toBe('Fix it');
    expect(messageOf('Fix it', '\n\n  Why:\n# kept\n\n')).toBe('Fix it\n\n  Why:\n# kept');
    expect(bodyOf('   \n\t')).toBe('');
  });

  it('includes targetPr when supplied and omits it otherwise', () => {
    expect(checkinOpOf(input({ targetPr: { mode: 'existing', prNumber: 356 } }))).toMatchObject({
      targetPr: { mode: 'existing', prNumber: 356 },
    });
    expect(checkinOpOf(input({ targetPr: { mode: 'new' } }))).toMatchObject({
      targetPr: { mode: 'new' },
    });
    expect('targetPr' in checkinOpOf(input())).toBe(false);
  });
});

describe('PR-aware grouping and destination resolution', () => {
  const openPrs: CheckinOpenPr[] = [
    {
      number: 356,
      branch: 'docs/stage9-phase1-ui-spike',
      headSha: 'e49ca2b',
      origin: 'agent',
      commits: 2,
    },
    {
      number: 359,
      branch: 'context-manager/tasks-stage9-excerpt-a12f',
      headSha: '91b4c02',
      origin: 'cm',
      commits: 1,
    },
  ];

  const prFiles: CheckinFile[] = [
    {
      path: 'a.md',
      label: 'edited',
      prNumber: 356,
      prDiverged: { prNumber: 356, branch: 'docs/stage9-phase1-ui-spike', headSha: 'e49ca2b' },
    },
    { path: 'b.md', label: 'edited', prNumber: 359 },
    { path: 'c.md', label: 'moved' },
  ];

  it('groups by PR with unattached last and flags split + diverged blocks', () => {
    const rows = rowsFor(prFiles);
    const state = checkinPrState(rows, openPrs);
    expect(state.hasSplitConflict).toBe(true);
    expect(state.hasDiverged).toBe(true);
    expect(state.selectedPrNumbers).toEqual([356, 359]);
    expect(state.unattachedSelectedCount).toBe(1);
    expect(state.groups.map((g) => [g.key, g.isSplitParticipant, g.rows.length])).toEqual([
      ['pr-356', true, 1],
      ['pr-359', true, 1],
      ['unattached', false, 1],
    ]);
    expect(resolveTargetPr(state, 'auto', openPrs)).toBeNull();
  });

  it('defaults single PR + unattached to existing PR, allows switching to new, and resolves unattached-only', () => {
    const rows = rowsFor(prFiles);
    rows[0]!.checked = false; // uncheck diverged PR #356 -> only #359 + unattached c.md
    const singlePrState = checkinPrState(rows, openPrs);
    expect(singlePrState.hasSplitConflict).toBe(false);
    expect(singlePrState.hasDiverged).toBe(false);
    expect(resolveTargetPr(singlePrState, 'auto', openPrs)).toEqual({
      mode: 'existing',
      prNumber: 359,
    });
    expect(resolveTargetPr(singlePrState, 'new', openPrs)).toEqual({ mode: 'new' });

    rows[1]!.checked = false; // only unattached c.md
    const unattachedState = checkinPrState(rows, openPrs);
    expect(resolveTargetPr(unattachedState, 'auto', openPrs)).toEqual({ mode: 'new' });
    expect(resolveTargetPr(unattachedState, 'pr:356', openPrs)).toEqual({
      mode: 'existing',
      prNumber: 356,
    });
    // Unknown PR falls back to new.
    expect(resolveTargetPr(unattachedState, 'pr:999', openPrs)).toEqual({ mode: 'new' });
  });
});

describe('buildInlineDiffLines', () => {
  it('computes minimal additions and deletions and collapses long unchanged runs', () => {
    expect(buildInlineDiffLines('same\nline', 'same\nline')).toEqual([]);
    expect(buildInlineDiffLines('', 'line 1\nline 2\n')).toEqual([
      { kind: 'add', text: '+ line 1' },
      { kind: 'add', text: '+ line 2' },
    ]);
    const base = Array.from({ length: 12 }, (_, i) => `L${i + 1}`).join('\n');
    const current = base.replace('L11', 'L11 changed');
    const lines = buildInlineDiffLines(base, current);
    expect(lines[0]).toEqual({ kind: 'ctx', text: '…' });
    expect(lines).toContainEqual({ kind: 'del', text: '- L11' });
    expect(lines).toContainEqual({ kind: 'add', text: '+ L11 changed' });
  });
});
