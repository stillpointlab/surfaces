// Importing the root entry defines no element and evaluates no element module.
// The element's class is exported as a type only; `./preview` defines it.
import { describe, expect, it, vi } from 'vitest';

const evaluated = vi.hoisted(() => new Set<string>());

vi.mock('./preview/sample-url-preview', async (load) => {
  evaluated.add('sample-url-preview');
  return load();
});

describe('sample-url-format root entry', () => {
  it('defines no element and evaluates no element module', async () => {
    const root = await import('./index');

    expect(customElements.get('sample-url-preview')).toBeUndefined();
    expect([...evaluated]).toEqual([]);
    expect(Object.keys(root).sort()).toEqual(['setErrorHandler', 'setReporter']);
  });
});
