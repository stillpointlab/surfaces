import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { checkTasksDir, discoverTaskDirs } from './check-tasks.ts';

const dirs: string[] = [];

function makeFixture(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'check-tasks-'));
  dirs.push(root);
  for (const [rel, content] of Object.entries(files)) {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, 'utf8');
  }
  return root;
}

const VALID_MANIFEST = `version: 1
columns:
  - id: todo
    label: Todo
  - id: done
    label: Done
kinds:
  - id: seed
  - id: brief
    template: brief.template.md
`;

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('checkTasksDir', () => {
  it('passes on a clean tasks tree', () => {
    const dir = makeFixture({
      'tasks.yaml': VALID_MANIFEST,
      'brief.template.md': '# Template\n',
      'unassigned/order.yaml': '- unassigned/seeds/one.md\n',
      'unassigned/seeds/one.md':
        '---\ntags: [apps]\n---\n\nSee [template](../../brief.template.md).\n',
      'stage1/phase1/briefs/work.md':
        '---\ncolumn: todo\n---\n\nExample in code span: `[text](not-a-file)`.\n',
    });
    expect(checkTasksDir(dir)).toEqual([]);
  });

  it('reports missing templates, bad columns, and unclosed frontmatter', () => {
    const dir = makeFixture({
      'tasks.yaml': VALID_MANIFEST,
      'stage1/phase1/briefs/bad-col.md': '---\ncolumn: bogus\n---\n\n# Bad\n',
      'stage1/phase1/briefs/unclosed.md': '---\ncolumn: todo\n# Missing end\n',
    });
    const problems = checkTasksDir(dir);
    expect(problems).toContain('tasks.yaml: declared template "brief.template.md" not found');
    expect(problems).toContain('stage1/phase1/briefs/bad-col.md: unknown column "bogus"');
    expect(problems).toContain('stage1/phase1/briefs/unclosed.md: unclosed YAML frontmatter');
  });

  it('reports unranked, dangling, and duplicate entries in unassigned/order.yaml', () => {
    const dir = makeFixture({
      'tasks.yaml': VALID_MANIFEST,
      'brief.template.md': '# Template\n',
      'unassigned/order.yaml':
        '- unassigned/seeds/one.md\n- unassigned/seeds/one.md\n- unassigned/seeds/ghost.md\n',
      'unassigned/seeds/one.md': '# One\n',
      'unassigned/seeds/two.md': '# Two\n',
    });
    const problems = checkTasksDir(dir);
    expect(problems).toContain('unassigned/order.yaml: duplicate entry "unassigned/seeds/one.md"');
    expect(problems).toContain('unassigned/order.yaml: missing file "unassigned/seeds/ghost.md"');
    expect(problems).toContain('unassigned/order.yaml: unranked card "unassigned/seeds/two.md"');
  });

  it('catches broken relative links on open cards and ignores closed done cards', () => {
    const dir = makeFixture({
      'tasks.yaml': VALID_MANIFEST,
      'brief.template.md': '# Template\n',
      'stage1/phase1/briefs/open.md':
        '---\ncolumn: todo\n---\n\nSee [missing](../specs/nope.md).\n',
      'stage1/phase1/briefs/closed.md': '---\ncolumn: done\n---\n\nSee [old](../specs/gone.md).\n',
    });
    const problems = checkTasksDir(dir);
    expect(problems).toEqual([
      'stage1/phase1/briefs/open.md: broken relative link "../specs/nope.md"',
    ]);
  });

  it('discovers root docs/tasks and per-package docs/tasks boards', () => {
    const dir = makeFixture({
      'docs/tasks/tasks.yaml': VALID_MANIFEST,
      'packages/apps/songs/docs/tasks/tasks.yaml': VALID_MANIFEST,
      'packages/formats/md/docs/tasks/tasks.yaml': VALID_MANIFEST,
      'packages/apps/no-board/README.md': '# No board\n',
    });
    expect(discoverTaskDirs(dir)).toEqual([
      join(dir, 'docs/tasks'),
      join(dir, 'packages/apps/songs/docs/tasks'),
      join(dir, 'packages/formats/md/docs/tasks'),
    ]);
  });
});
