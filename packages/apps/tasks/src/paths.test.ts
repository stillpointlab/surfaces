import { describe, expect, it } from 'vitest';

import { resolveTasksPath, tasksRelativePathProblem, toTasksRelativePath } from './paths.js';

describe('tasksRelativePathProblem', () => {
  it('accepts clean relative POSIX paths inside the manifest folder', () => {
    expect(tasksRelativePathProblem('spike.template.md')).toBeNull();
    expect(tasksRelativePathProblem('templates/brief.md')).toBeNull();
    expect(tasksRelativePathProblem('unassigned/seeds/a.md')).toBeNull();
    expect(tasksRelativePathProblem('stage7/phase5/specs/foo.md')).toBeNull();
  });

  it('rejects empty, absolute, escaping, dot-segment, backslash, and empty-segment paths', () => {
    expect(tasksRelativePathProblem('')).not.toBeNull();
    expect(tasksRelativePathProblem('/etc/passwd')).not.toBeNull();
    expect(tasksRelativePathProblem('/spike.template.md')).not.toBeNull();
    expect(tasksRelativePathProblem('../shared.md')).not.toBeNull();
    expect(tasksRelativePathProblem('sub/../../shared.md')).not.toBeNull();
    expect(tasksRelativePathProblem('./spike.template.md')).not.toBeNull();
    expect(tasksRelativePathProblem('sub/./spike.template.md')).not.toBeNull();
    expect(tasksRelativePathProblem('templates\\brief.md')).not.toBeNull();
    expect(tasksRelativePathProblem('templates//brief.md')).not.toBeNull();
    expect(tasksRelativePathProblem('templates/')).not.toBeNull();
    expect(tasksRelativePathProblem('bad\0path.md')).not.toBeNull();
  });
});

describe('resolveTasksPath and toTasksRelativePath', () => {
  it('resolves and inverts paths relative to the manifest folder across layouts', () => {
    expect(resolveTasksPath('docs/tasks/tasks.yaml', 'spike.template.md')).toBe(
      'docs/tasks/spike.template.md'
    );
    expect(resolveTasksPath('surfaces/docs/tasks/tasks.yaml', 'unassigned/seeds/a.md')).toBe(
      'surfaces/docs/tasks/unassigned/seeds/a.md'
    );
    expect(resolveTasksPath('tasks/tasks.yaml', 'spike.template.md')).toBe(
      'tasks/spike.template.md'
    );
    expect(resolveTasksPath('tasks.yaml', 'spike.template.md')).toBe('spike.template.md');

    expect(toTasksRelativePath('docs/tasks/tasks.yaml', 'docs/tasks/unassigned/seeds/a.md')).toBe(
      'unassigned/seeds/a.md'
    );
    expect(
      toTasksRelativePath(
        'surfaces/docs/tasks/tasks.yaml',
        'surfaces/docs/tasks/unassigned/seeds/a.md'
      )
    ).toBe('unassigned/seeds/a.md');
    expect(toTasksRelativePath('tasks.yaml', 'unassigned/seeds/a.md')).toBe(
      'unassigned/seeds/a.md'
    );
  });

  it('returns null when a path leaves the manifest folder or is malformed', () => {
    expect(resolveTasksPath('docs/tasks/tasks.yaml', '../outside.md')).toBeNull();
    expect(resolveTasksPath('docs/tasks/tasks.yaml', '/abs.md')).toBeNull();
    expect(toTasksRelativePath('docs/tasks/tasks.yaml', 'other/file.md')).toBeNull();
    expect(toTasksRelativePath('docs/tasks/tasks.yaml', 'docs/tasks')).toBeNull();
  });
});
