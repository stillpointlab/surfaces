/**
 * The songs app as a host runs it (the app contract's `AppModule`): lifecycle,
 * core, ops, replies, refusal classes, copy, bounds, pages, create placement,
 * and file-change projection.
 */
import { fail, ok } from '@stillpointlab/common-format/app';

import { songsBounds } from './bounds.js';
import { songsFromChanges } from './changes.js';
import { songsCore } from './core.js';
import { songsLifecycle } from './lifecycle.js';
import { songsMeta } from './meta.js';
import { songsPages } from './pages.js';
import { placeSongsCreate } from './seeds.js';

import type { SongsCoreOps, SongsElementOps, SongsViews } from './core.js';
import type { SongsCreateFields } from './createRules.js';
import type { CreateSongsInput, SongsCreatePlan } from './seeds.js';
import type { SongsHostFacts, SongsSnapshot } from './space.js';
import type { AppCoreOp, AppModule, RefusalClass } from '@stillpointlab/common-format/app';

const REFUSAL_CLASS: Readonly<Record<string, RefusalClass>> = {
  SONGS_MANIFEST_NOT_FOUND: 'not-found',
  SONGS_SONG_NOT_FOUND: 'not-found',
  SONGS_ARRANGEMENT_NOT_FOUND: 'not-found',
  SONGS_SONG_EXISTS: 'conflict',
  SONGS_VOICING_EXISTS: 'conflict',
  SONGS_NOTE_SET_EXISTS: 'conflict',
  SONGS_LICK_EXISTS: 'conflict',
  SONGS_PATH_EXISTS: 'conflict',
  SONGS_CONTENT_UNAVAILABLE: 'conflict',
  SONGS_YAML_UNPATCHABLE: 'conflict',
  SONGS_LIBRARY_INVALID: 'conflict',
};

export const songsModule: AppModule<
  SongsViews,
  SongsCoreOps,
  SongsHostFacts,
  CreateSongsInput,
  SongsSnapshot,
  SongsElementOps,
  SongsCreateFields
> = {
  id: 'songs',
  lifecycle: songsLifecycle,
  core: songsCore,
  coreOps: [
    'create-song',
    'update-song',
    'delete-song',
    'update-song-capabilities',
    'update-song-slot',
    'add-voicing',
    'add-note-set',
    'add-lick',
    'append-practice-log',
    'update-manifest',
  ],
  hostOps: [],
  toCoreOp: (op) => op as AppCoreOp<SongsCoreOps>,
  reply: (op, _applied, { snapshot, facts }) => {
    if (
      op.type === 'update-song' ||
      op.type === 'update-song-capabilities' ||
      op.type === 'update-song-slot'
    ) {
      const slug = (op as unknown as { slug: string }).slug;
      const state = songsCore.project(snapshot, { type: 'song', slug }, facts);
      return state
        ? ok({ state })
        : fail('SONGS_SONG_NOT_FOUND', `No song with slug "${slug}" exists`);
    }
    const space = songsCore.project(snapshot, { type: 'space' }, facts);
    return space ? ok({ space }) : fail('SONGS_MANIFEST_NOT_FOUND', 'The songs manifest is gone');
  },
  refusalClass: (code) => REFUSAL_CLASS[code] ?? 'invalid',
  meta: songsMeta,
  bounds: songsBounds,
  pages: songsPages,
  placeCreate: (plan, paths) => placeSongsCreate(plan as SongsCreatePlan, paths),
  fromChanges: songsFromChanges,
};
