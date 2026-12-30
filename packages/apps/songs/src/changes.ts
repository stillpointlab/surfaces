/**
 * Derive songs host facts from file changes alone (`AppModule.fromChanges`),
 * mapping changed, new, and moved files in the space onto typed dirty rows.
 */
import { detectSongsAt } from './detection.js';

import type { SongsHostFacts, SongsSnapshot } from './space.js';
import type { SharedSongsDirtyFile, SongsDirtyFileKind } from './types.js';
import type { AppFileChange, AppKnown } from '@stillpointlab/common-format/app';

export function songsFromChanges(
  changes: readonly AppFileChange[],
  snapshot: SongsSnapshot
): AppKnown<SongsHostFacts, SongsSnapshot> {
  const status = new Map<string, AppFileChange>();
  for (const change of changes) {
    if (change.status !== 'deleted') status.set(change.path, change);
  }

  const detection = detectSongsAt(snapshot.manifestPath, [], snapshot.paths);
  const candidates: Array<{ path: string; kind: SongsDirtyFileKind }> = [
    { path: detection.manifestPath, kind: 'manifest' },
    ...(detection.hasChords ? [{ path: detection.chordsPath, kind: 'library' as const }] : []),
    ...(detection.hasNoteSets ? [{ path: detection.noteSetsPath, kind: 'library' as const }] : []),
    ...(detection.hasLicks ? [{ path: detection.licksPath, kind: 'library' as const }] : []),
    ...(detection.hasSessions ? [{ path: detection.sessionsPath, kind: 'log' as const }] : []),
    ...detection.songs.map((song) => ({ path: song.path, kind: 'song' as const })),
  ];

  const dirty: SharedSongsDirtyFile[] = [];
  for (const { path, kind } of candidates) {
    const change = status.get(path);
    if (change === undefined) continue;
    dirty.push({
      path,
      kind,
      ...(change.status === 'new' ? { newFile: true as const } : {}),
      ...(change.status === 'moved' && change.from !== undefined && change.from !== path
        ? { movedFrom: change.from }
        : {}),
    });
  }

  return { facts: { enabled: true, dirty } };
}
