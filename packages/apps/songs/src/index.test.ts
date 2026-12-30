import { describe, expect, it } from 'vitest';

import { SONGS_DEFAULT_FOLDER, SONGS_MANIFEST_FILENAME } from './index';

describe('@stillpointlab/songs-app scaffold', () => {
  it('exports manifest and default folder constants', () => {
    expect(SONGS_MANIFEST_FILENAME).toBe('songs.yaml');
    expect(SONGS_DEFAULT_FOLDER).toBe('repertoire');
  });
});
