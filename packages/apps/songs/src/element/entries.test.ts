// @vitest-environment jsdom
/// <reference lib="dom" />
import { describe, expect, it } from 'vitest';

import * as element from './index.js';

describe('songs element entries', () => {
  it('`./element` neither exports nor registers `<spl-songs-create>` and pulls no core', () => {
    expect('SongsCreate' in element).toBe(false);
    expect(customElements.get('spl-songs-create')).toBeUndefined();
    expect('songsCore' in element).toBe(false);
    expect('songsModule' in element).toBe(false);
    expect(customElements.get('spl-songs-view')).toBe(element.SongsView);
  });

  it('`./create-element` registers `<spl-songs-create>`', async () => {
    const create = await import('./create.js');
    expect(customElements.get('spl-songs-create')).toBe(create.SongsCreate);
  });
});
