// Check-in review helper for `<spl-songs-app>`: maps dirty songs-space files
// (`manifest`, `library`, `song`, `log`) into `<checkin-review>` rows.

import type { SharedSongsDirtyFile } from '../types.js';
import type { CheckinFile } from '@stillpointlab/checkin-review-component';
import type { CheckinWords } from '@stillpointlab/common-format/app';

export const SONGS_CHECKIN_WORDS: CheckinWords = {
  heading: 'Check in songs changes',
  help: 'Choose the files to include in this check-in.',
  title: 'Title',
  body: 'Description (optional)',
  confirm: 'Check in',
  cancel: 'Cancel',
  busy: 'Checking in…',
  noFiles: 'Choose at least one file to check in.',
  nothing: 'Nothing has changed since the last check-in.',
};

export const SONGS_CHECKIN_PLACEHOLDER = 'Songs repertoire check-in';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export function dirtyOf(state: unknown): SharedSongsDirtyFile[] | null {
  if (!isObject(state) || !Array.isArray(state.dirty)) return null;
  return state.dirty.filter(
    (file): file is SharedSongsDirtyFile => isObject(file) && typeof file.path === 'string'
  );
}

export function songsCheckinFiles(dirty: readonly SharedSongsDirtyFile[]): CheckinFile[] {
  return dirty.map((file) => ({
    path: file.path,
    ...(file.movedFrom !== undefined ? { from: file.movedFrom } : {}),
    label:
      file.kind === 'manifest'
        ? 'manifest'
        : file.newFile
          ? 'new'
          : file.movedFrom !== undefined
            ? 'moved'
            : 'changed',
  }));
}
