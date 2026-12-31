/**
 * Songs space resolution and view projections (`space` overview and `song`
 * detail) from a host's `AppSnapshot` plus plain host facts.
 */
import { detectSongsAt } from './detection.js';
import { parseChordsFile, parseLicksFile, parseNoteSetsFile } from './library.js';
import {
  DEFAULT_SONGS_CAPABILITIES,
  computeCapabilityProgress,
  parseSongsManifest,
} from './manifest.js';
import { parseSessionLog } from './sessionLog.js';
import { parseSongFile } from './songFile.js';
import { resolveSongSections } from './theory/chartParser.js';

import type { SongsDetection } from './detection.js';
import type {
  LibraryLick,
  LibraryNoteSet,
  LibraryVoicing,
  PracticeSessionEntry,
  SharedSongsDirtyFile,
  SharedSongsSongState,
  SharedSongsSongSummary,
  SharedSongsSpace,
  SongFile,
  SongsManifest,
} from './types.js';
import type { AppSnapshot } from '@stillpointlab/common-format/app';

export type SongsSnapshot = AppSnapshot;

export interface SongsHostFacts {
  enabled: boolean;
  dirty: readonly SharedSongsDirtyFile[];
}

export interface ResolvedSongEntry {
  slug: string;
  path: string;
  song: SongFile | null;
  parseError?: string;
  warnings: string[];
}

export interface ResolvedSongsSpace {
  detection: SongsDetection;
  manifest: SongsManifest | null;
  manifestErrors: string[];
  songs: ResolvedSongEntry[];
  voicings: LibraryVoicing[];
  noteSets: LibraryNoteSet[];
  licks: LibraryLick[];
  sessions: PracticeSessionEntry[];
  warnings: string[];
}

export function snapshotContent(snapshot: SongsSnapshot, path: string): string | null {
  return snapshot.files[path] ?? null;
}

/** Resolve the full songs space from a snapshot, or `null` if the manifest is gone. */
export function resolveSongsSpace(snapshot: SongsSnapshot): ResolvedSongsSpace | null {
  if (!snapshot.paths.includes(snapshot.manifestPath)) return null;

  const warnings: string[] = [];
  let manifest: SongsManifest | null = null;
  let manifestErrors: string[] = [];

  const manifestRaw = snapshotContent(snapshot, snapshot.manifestPath);
  if (manifestRaw === null) {
    manifestErrors = ['songs.yaml content is unavailable'];
  } else {
    const parsedManifest = parseSongsManifest(manifestRaw);
    if (parsedManifest.ok) {
      manifest = parsedManifest.manifest;
      warnings.push(...parsedManifest.warnings.map((w) => `songs.yaml: ${w}`));
    } else {
      manifestErrors = parsedManifest.details;
    }
  }

  const detection = detectSongsAt(snapshot.manifestPath, [], snapshot.paths, manifest?.pdf_dir);

  // Library: chords
  let voicings: LibraryVoicing[] = [];
  if (detection.hasChords) {
    const raw = snapshotContent(snapshot, detection.chordsPath);
    if (raw === null) {
      warnings.push(`${detection.chordsPath}: content is unavailable`);
    } else {
      const parsed = parseChordsFile(raw);
      if (parsed.ok) {
        voicings = parsed.data.voicings;
        warnings.push(...parsed.warnings.map((w) => `${detection.chordsPath}: ${w}`));
      } else {
        warnings.push(...parsed.errors.map((e) => `${detection.chordsPath}: ${e}`));
      }
    }
  }

  // Library: note-sets
  let noteSets: LibraryNoteSet[] = [];
  if (detection.hasNoteSets) {
    const raw = snapshotContent(snapshot, detection.noteSetsPath);
    if (raw === null) {
      warnings.push(`${detection.noteSetsPath}: content is unavailable`);
    } else {
      const parsed = parseNoteSetsFile(raw);
      if (parsed.ok) {
        noteSets = parsed.data.note_sets;
        warnings.push(...parsed.warnings.map((w) => `${detection.noteSetsPath}: ${w}`));
      } else {
        warnings.push(...parsed.errors.map((e) => `${detection.noteSetsPath}: ${e}`));
      }
    }
  }

  // Library: licks
  let licks: LibraryLick[] = [];
  if (detection.hasLicks) {
    const raw = snapshotContent(snapshot, detection.licksPath);
    if (raw === null) {
      warnings.push(`${detection.licksPath}: content is unavailable`);
    } else {
      const parsed = parseLicksFile(raw);
      if (parsed.ok) {
        licks = parsed.data.licks;
        warnings.push(...parsed.warnings.map((w) => `${detection.licksPath}: ${w}`));
      } else {
        warnings.push(...parsed.errors.map((e) => `${detection.licksPath}: ${e}`));
      }
    }
  }

  // Log: sessions.jsonl
  let sessions: PracticeSessionEntry[] = [];
  if (detection.hasSessions) {
    const raw = snapshotContent(snapshot, detection.sessionsPath);
    if (raw === null) {
      warnings.push(`${detection.sessionsPath}: content is unavailable`);
    } else {
      const parsed = parseSessionLog(raw);
      sessions = parsed.entries;
      warnings.push(...parsed.warnings);
    }
  }

  // Songs
  const songs: ResolvedSongEntry[] = detection.songs.map((ref) => {
    const raw = snapshotContent(snapshot, ref.path);
    if (raw === null) {
      return {
        slug: ref.slug,
        path: ref.path,
        song: null,
        parseError: 'song file content is unavailable',
        warnings: [],
      };
    }
    const parsed = parseSongFile(raw);
    if (!parsed.ok) {
      return {
        slug: ref.slug,
        path: ref.path,
        song: null,
        parseError: parsed.errors.join('; '),
        warnings: [],
      };
    }
    return {
      slug: ref.slug,
      path: ref.path,
      song: parsed.song,
      warnings: parsed.warnings,
    };
  });

  return {
    detection,
    manifest,
    manifestErrors,
    songs,
    voicings,
    noteSets,
    licks,
    sessions,
    warnings,
  };
}

function buildSongSummaries(resolved: ResolvedSongsSpace): SharedSongsSongSummary[] {
  const capabilityGroups = resolved.manifest?.capabilities ?? DEFAULT_SONGS_CAPABILITIES;
  return resolved.songs.map((entry) => {
    if (!entry.song) {
      return {
        slug: entry.slug,
        path: entry.path,
        title: entry.slug,
        artist: '',
        sheetKey: 'C',
        myKey: 'C',
        bpm: 0,
        rhythm: '',
        stage: 'picked',
        timeSignature: '4/4',
        capabilityProgress: computeCapabilityProgress(capabilityGroups),
        ...(entry.parseError !== undefined ? { parseError: entry.parseError } : {}),
      };
    }
    return {
      slug: entry.slug,
      path: entry.path,
      title: entry.song.title,
      artist: entry.song.artist,
      sheetKey: entry.song.sheet_key,
      myKey: entry.song.my_key,
      bpm: entry.song.bpm,
      rhythm: entry.song.rhythm,
      stage: entry.song.stage,
      timeSignature: entry.song.time_signature ?? '4/4',
      capabilityProgress: computeCapabilityProgress(capabilityGroups, entry.song.capabilities),
      song: entry.song,
      ...(entry.warnings.length > 0 ? { warnings: entry.warnings } : {}),
    };
  });
}

/** Project the overview `space` view. */
export function projectSongsSpace(
  snapshot: SongsSnapshot,
  facts: SongsHostFacts
): SharedSongsSpace | null {
  const resolved = resolveSongsSpace(snapshot);
  if (!resolved) return null;

  const songs = buildSongSummaries(resolved);

  return {
    manifestPath: resolved.detection.manifestPath,
    spacePath: resolved.detection.spacePath,
    ...(resolved.manifest?.title !== undefined ? { title: resolved.manifest.title } : {}),
    manifest: resolved.manifest,
    ...(resolved.manifestErrors.length > 0 ? { manifestErrors: resolved.manifestErrors } : {}),
    songs,
    voicings: resolved.voicings,
    noteSets: resolved.noteSets,
    licks: resolved.licks,
    sessions: resolved.sessions,
    pdfFiles: resolved.detection.pdfFiles,
    enabled: facts.enabled,
    dirty: [...facts.dirty],
    warnings: resolved.warnings,
  };
}

/** Project one song's detail view by slug, or `null` when missing. */
export function projectSongsSong(
  snapshot: SongsSnapshot,
  slug: string,
  facts: SongsHostFacts
): SharedSongsSongState | null {
  const resolved = resolveSongsSpace(snapshot);
  if (!resolved) return null;

  const entry = resolved.songs.find((candidate) => candidate.slug === slug);
  if (!entry) return null;

  const capabilityGroups = resolved.manifest?.capabilities ?? DEFAULT_SONGS_CAPABILITIES;
  const resolvedSections = entry.song ? resolveSongSections(entry.song) : {};
  const capabilityProgress = computeCapabilityProgress(capabilityGroups, entry.song?.capabilities);

  return {
    manifestPath: resolved.detection.manifestPath,
    spacePath: resolved.detection.spacePath,
    ...(resolved.manifest?.title !== undefined ? { spaceTitle: resolved.manifest.title } : {}),
    manifest: resolved.manifest,
    slug: entry.slug,
    path: entry.path,
    song: entry.song,
    ...(entry.parseError !== undefined ? { parseError: entry.parseError } : {}),
    resolvedSections,
    capabilityProgress,
    voicings: resolved.voicings,
    noteSets: resolved.noteSets,
    licks: resolved.licks,
    songs: buildSongSummaries(resolved),
    sessions: resolved.sessions,
    pdfFiles: resolved.detection.pdfFiles,
    enabled: facts.enabled,
    dirty: [...facts.dirty],
    warnings: [...resolved.warnings, ...entry.warnings],
  };
}
