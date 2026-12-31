import { describe, expect, it } from 'vitest';

import { tasksLifecycle } from './lifecycle.js';

const MANIFEST = 'docs/tasks/tasks.yaml';
const TEXT = `version: 1
columns:
  - id: todo
    label: Todo
kinds:
  - id: seed
`;

const labelOf = (content: string | null): string =>
  tasksLifecycle.describeInstance(
    content,
    [{ path: MANIFEST, type: 'blob', sha: '' }],
    MANIFEST,
    []
  ).label;

describe('tasksLifecycle.describeInstance', () => {
  it('names an instance by its manifest’s label', () => {
    expect(labelOf(`${TEXT}label: Songs\n`)).toBe('Songs');
  });

  it('is "Tasks" with no label, and with a manifest that is gone or broken', () => {
    expect(labelOf(TEXT)).toBe('Tasks');
    expect(labelOf(null)).toBe('Tasks');
    expect(labelOf('label: Songs\ncolumns: 7\n')).toBe('Tasks');
  });
});
