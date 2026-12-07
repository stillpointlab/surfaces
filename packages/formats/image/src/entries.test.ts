// Importing the `./format` entry defines no element and evaluates no element
// module; its `load()`s are the `./preview` and `./editor` entries themselves, so
// an element is never defined twice. The `./preview` entry loads nothing of the
// editor, and the descriptor loads the editor only when its `editor.load()` is
// called.
import { describe, expect, it, vi } from 'vitest';

const { evaluated, track } = vi.hoisted(() => {
  const evaluated = new Set<string>();
  const track = (name: string) => async (load: () => Promise<unknown>) => {
    evaluated.add(name);
    return load();
  };
  return { evaluated, track };
});

vi.mock('./preview/image-preview', track('image-preview'));

// Every module of the editor, each saying when it is evaluated.
vi.mock('./editor/index', track('editor/index'));
vi.mock('./editor/image-editor', track('editor/image-editor'));
vi.mock('./editor/picture', track('editor/picture'));
vi.mock('./editor/kinds', track('editor/kinds'));
vi.mock('./editor/headers', track('editor/headers'));
vi.mock('./editor/transform', track('editor/transform'));
vi.mock('./editor/edits', track('editor/edits'));
vi.mock('./editor/source', track('editor/source'));
vi.mock('./editor/words', track('editor/words'));

const editorModules = () => [...evaluated].filter((name) => name.startsWith('editor/'));

// One sequence, in order: the module registry is shared by the file.
describe('image-format ./format entry', () => {
  it('defines no element and evaluates no element module', async () => {
    await import('./format');

    expect(customElements.get('image-preview')).toBeUndefined();
    expect(customElements.get('image-editor')).toBeUndefined();
    expect([...evaluated]).toEqual([]);
  });

  it('loads the ./preview entry itself, and nothing of the editor', async () => {
    const { imageFormat } = await import('./format');

    expect(await imageFormat.preview.load()).toBe(await import('./preview/index'));
    expect(evaluated).toContain('image-preview');
    expect(customElements.get('image-editor')).toBeUndefined();
    expect(editorModules()).toEqual([]);
  });

  it('loads the ./editor entry itself, on its editor.load()', async () => {
    const { imageFormat } = await import('./format');

    expect(imageFormat.editor?.tag).toBe('image-editor');
    expect(imageFormat.editor?.needs).toBeUndefined();
    expect(await imageFormat.editor!.load()).toBe(await import('./editor/index'));
    expect(customElements.get('image-editor')).toBeDefined();
    expect(editorModules()).toContain('editor/image-editor');
  });
});
