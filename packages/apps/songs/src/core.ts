/**
 * The songs core as the app contract's `AppCore`: view projections, core ops,
 * and `planSongsCreate` seeding behind `project`, `apply`, and `seed`.
 */
import { fail } from '@stillpointlab/common-format/app';

import {
  addLick,
  addNoteSet,
  addVoicing,
  appendPracticeLog,
  createSong,
  deleteSong,
  updateManifest,
  updateSong,
  updateSongCapabilities,
  updateSongSlot,
} from './ops.js';
import { planSongsCreate } from './seeds.js';
import { projectSongsSong, projectSongsSpace } from './space.js';

import type {
  AddLickInput,
  AddNoteSetInput,
  AddVoicingInput,
  AppendPracticeLogInput,
  CreateSongInput,
  DeleteSongInput,
  UpdateManifestInput,
  UpdateSongCapabilitiesInput,
  UpdateSongInput,
  UpdateSongSlotInput,
} from './ops.js';
import type { CreateSongsInput } from './seeds.js';
import type { SongsHostFacts, SongsSnapshot } from './space.js';
import type { SharedSongsSongState, SharedSongsSpace } from './types.js';
import type {
  AppApplyResult,
  AppCore,
  AppCoreOp,
  AppOpMap,
  Result,
} from '@stillpointlab/common-format/app';

export type SongsViews = {
  /** Overview: repertoire list, library, practice log, PDF listing. */
  space: { params: object; state: SharedSongsSpace };
  /** One song detail view by slug. */
  song: { params: { slug: string }; state: SharedSongsSongState };
};

export type SongsCoreOps = {
  'create-song': { op: CreateSongInput; result: { slug: string; path: string } };
  'update-song': { op: UpdateSongInput; result: { slug: string; path: string } };
  'delete-song': { op: DeleteSongInput; result: { slug: string; path: string } };
  'update-song-capabilities': {
    op: UpdateSongCapabilitiesInput;
    result: { slug: string; path: string };
  };
  'update-song-slot': { op: UpdateSongSlotInput; result: { slug: string; path: string } };
  'add-voicing': { op: AddVoicingInput; result: { id: string; path: string } };
  'add-note-set': { op: AddNoteSetInput; result: { id: string; path: string } };
  'add-lick': { op: AddLickInput; result: { id: string; path: string } };
  'append-practice-log': { op: AppendPracticeLogInput; result: { path: string } };
  'update-manifest': { op: UpdateManifestInput; result: { path: string } };
};

/** Element-facing op map (matching `SongsCoreOps`, answering projected state). */
export interface SongsElementOps extends AppOpMap {
  'create-song': { op: CreateSongInput; reply: { space: SharedSongsSpace } };
  'update-song': { op: UpdateSongInput; reply: { state: SharedSongsSongState } };
  'delete-song': { op: DeleteSongInput; reply: { space: SharedSongsSpace } };
  'update-song-capabilities': {
    op: UpdateSongCapabilitiesInput;
    reply: { state: SharedSongsSongState };
  };
  'update-song-slot': { op: UpdateSongSlotInput; reply: { state: SharedSongsSongState } };
  'add-voicing': { op: AddVoicingInput; reply: { space: SharedSongsSpace } };
  'add-note-set': { op: AddNoteSetInput; reply: { space: SharedSongsSpace } };
  'add-lick': { op: AddLickInput; reply: { space: SharedSongsSpace } };
  'append-practice-log': { op: AppendPracticeLogInput; reply: { space: SharedSongsSpace } };
  'update-manifest': { op: UpdateManifestInput; reply: { space: SharedSongsSpace } };
}

function applyOp(snapshot: SongsSnapshot, op: AppCoreOp<SongsCoreOps>): Result<object> {
  switch (op.type) {
    case 'create-song':
      return createSong(snapshot, op);
    case 'update-song':
      return updateSong(snapshot, op);
    case 'delete-song':
      return deleteSong(snapshot, op);
    case 'update-song-capabilities':
      return updateSongCapabilities(snapshot, op);
    case 'update-song-slot':
      return updateSongSlot(snapshot, op);
    case 'add-voicing':
      return addVoicing(snapshot, op);
    case 'add-note-set':
      return addNoteSet(snapshot, op);
    case 'add-lick':
      return addLick(snapshot, op);
    case 'append-practice-log':
      return appendPracticeLog(snapshot, op);
    case 'update-manifest':
      return updateManifest(snapshot, op);
    default:
      return fail('SONGS_UNKNOWN_OP', `The songs app has no "${(op as { type: string }).type}" op`);
  }
}

export const songsCore: AppCore<SongsViews, SongsCoreOps, SongsHostFacts, CreateSongsInput> = {
  project: (snapshot, view, facts) =>
    view.type === 'space'
      ? projectSongsSpace(snapshot, facts)
      : projectSongsSong(snapshot, (view as { slug: string }).slug, facts),
  apply: <K extends keyof SongsCoreOps & string>(
    snapshot: SongsSnapshot,
    op: { type: K } & SongsCoreOps[K]['op']
  ) => applyOp(snapshot, op as AppCoreOp<SongsCoreOps>) as AppApplyResult<SongsCoreOps, K>,
  seed: planSongsCreate,
};
