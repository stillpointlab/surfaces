/**
 * What a host shows for the songs app before one is open (the app contract's
 * `AppMeta`). Imports only `defaultFolder.ts` so `./meta` carries no zod or
 * naming rules.
 */
import { SONGS_DEFAULT_FOLDER } from './defaultFolder.js';

import type { AppMeta } from '@stillpointlab/common-format/app';

export const songsMeta: AppMeta = {
  label: 'Songs',
  icon: 'songs',
  create: {
    noun: 'a song repertoire',
    subject: 'Song repertoire',
    defaultFolder: SONGS_DEFAULT_FOLDER,
    folderExample: '“repertoire” or “music/repertoire”',
    folderHelp:
      'Where songs.yaml, library files, song charts, and practice logs live in the repository.',
  },
};
