// Importing the root entry defines no element and evaluates no element module.
// The elements' classes are exported as types only; `./preview` and `./editor`
// define them.
import { describe, expect, it, vi } from 'vitest';

const evaluated = vi.hoisted(() => new Set<string>());

vi.mock('./preview/image-preview', async (load) => {
  evaluated.add('image-preview');
  return load();
});

vi.mock('./editor/image-editor', async (load) => {
  evaluated.add('image-editor');
  return load();
});

describe('image-format root entry', () => {
  it('defines no element and evaluates no element module', async () => {
    const root = await import('./index');

    expect(customElements.get('image-preview')).toBeUndefined();
    expect(customElements.get('image-editor')).toBeUndefined();
    expect([...evaluated]).toEqual([]);
    expect(Object.keys(root)).toEqual(['setErrorHandler']);
  });
});
