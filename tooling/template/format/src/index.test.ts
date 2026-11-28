// Importing the root entry defines no element and evaluates no element module.
// It holds the core and the logging hooks; `./preview` and `./editor` define the
// elements.
import { describe, expect, it, vi } from 'vitest';

const evaluated = vi.hoisted(() => new Set<string>());

vi.mock('./preview/sample-preview', async (load) => {
  evaluated.add('sample-preview');
  return load();
});
vi.mock('./editor/sample-editor', async (load) => {
  evaluated.add('sample-editor');
  return load();
});

describe('sample-format root entry', () => {
  it('defines no element and evaluates no element module', async () => {
    const root = await import('./index');

    expect(customElements.get('sample-preview')).toBeUndefined();
    expect(customElements.get('sample-editor')).toBeUndefined();
    expect([...evaluated]).toEqual([]);
    expect(Object.keys(root).sort()).toEqual(
      [
        'formatSampleIssue',
        'parseSample',
        'serializeSample',
        'setErrorHandler',
        'setReporter',
        'validateSample',
      ].sort()
    );
  });
});
