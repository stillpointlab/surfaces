/**
 * Convention-based file discovery anchored at a `songs.yaml` manifest path.
 * Discovers library YAML files, song files under `songs/*.yaml`, the append-only
 * practice log under `log/sessions.jsonl`, and PDF files under `<pdf_dir>/*.pdf`.
 */
import {
  SONGS_CHORDS_RELPATH,
  SONGS_DEFAULT_PDF_DIR,
  SONGS_LICKS_RELPATH,
  SONGS_LOG_RELPATH,
  SONGS_NOTE_SETS_RELPATH,
  SONGS_SONGS_DIR,
  joinSongsPath,
  songsSpacePathOf,
} from './paths.js';

import type { FolderNode } from '@stillpointlab/common-format/app';

export interface SongsSongFileRef {
  slug: string;
  path: string;
}

export interface SongsDetection {
  manifestPath: string;
  spacePath: string;
  chordsPath: string;
  hasChords: boolean;
  noteSetsPath: string;
  hasNoteSets: boolean;
  licksPath: string;
  hasLicks: boolean;
  sessionsPath: string;
  hasSessions: boolean;
  songs: SongsSongFileRef[];
  /** Relative paths under `pdf_dir` (e.g. `realbook-vol1.pdf`, `sub/book.pdf`). */
  pdfFiles: string[];
}

/**
 * Discover all files belonging to a `songs` space anchored at `manifestPath`.
 * `extraPaths` lets a host include newly created draft paths not yet in `nodes`.
 */
export function detectSongsAt(
  manifestPath: string,
  nodes: readonly FolderNode[],
  extraPaths: readonly string[] = [],
  pdfDir: string = SONGS_DEFAULT_PDF_DIR
): SongsDetection {
  const spacePath = songsSpacePathOf(manifestPath);
  const prefix = spacePath === '' ? '' : `${spacePath}/`;

  const blobSet = new Set<string>();
  for (const node of nodes) {
    if (node.type === 'blob') blobSet.add(node.path);
  }
  for (const path of extraPaths) blobSet.add(path);

  const chordsPath = joinSongsPath(spacePath, SONGS_CHORDS_RELPATH);
  const noteSetsPath = joinSongsPath(spacePath, SONGS_NOTE_SETS_RELPATH);
  const licksPath = joinSongsPath(spacePath, SONGS_LICKS_RELPATH);
  const sessionsPath = joinSongsPath(spacePath, SONGS_LOG_RELPATH);

  const songsPrefix = `${prefix}${SONGS_SONGS_DIR}/`;
  const pdfPrefix = `${prefix}${pdfDir}/`;

  const songs: SongsSongFileRef[] = [];
  const pdfFiles: string[] = [];

  for (const path of blobSet) {
    if (path.startsWith(songsPrefix) && path.endsWith('.yaml')) {
      const rest = path.slice(songsPrefix.length);
      if (!rest.includes('/') && rest.length > '.yaml'.length) {
        const slug = rest.slice(0, -'.yaml'.length);
        songs.push({ slug, path });
      }
    } else if (path.startsWith(pdfPrefix) && path.toLowerCase().endsWith('.pdf')) {
      const rel = path.slice(pdfPrefix.length);
      if (rel.length > 0) pdfFiles.push(rel);
    }
  }

  songs.sort((a, b) => a.slug.localeCompare(b.slug));
  pdfFiles.sort((a, b) => a.localeCompare(b));

  return {
    manifestPath,
    spacePath,
    chordsPath,
    hasChords: blobSet.has(chordsPath),
    noteSetsPath,
    hasNoteSets: blobSet.has(noteSetsPath),
    licksPath,
    hasLicks: blobSet.has(licksPath),
    sessionsPath,
    hasSessions: blobSet.has(sessionsPath),
    songs,
    pdfFiles,
  };
}

/**
 * Every text file in the space that the lifecycle claims in its scope (and that
 * `loadInstance` reads via `port.get`). Binary PDFs stay outside text scope and
 * are discovered from `snapshot.paths` during projection.
 */
export function songsScopePaths(detection: SongsDetection): Set<string> {
  const scope = new Set<string>([detection.manifestPath]);
  if (detection.hasChords) scope.add(detection.chordsPath);
  if (detection.hasNoteSets) scope.add(detection.noteSetsPath);
  if (detection.hasLicks) scope.add(detection.licksPath);
  if (detection.hasSessions) scope.add(detection.sessionsPath);
  for (const song of detection.songs) scope.add(song.path);
  return scope;
}
