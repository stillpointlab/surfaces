/**
 * Pure file-mutation ops for `@stillpointlab/songs-app`. Every op validates its
 * input and resulting file, preserves comments / CRLF / final-newline on
 * rewrites, keeps `log/sessions.jsonl` strictly append-only, and returns
 * `Result<{ changes: FileChange[] }>` without throwing.
 */
import { fail, ok } from '@stillpointlab/common-format/app';
import { isSeq, YAMLMap, YAMLSeq } from 'yaml';

import {
  libraryLickSchema,
  libraryNoteSetSchema,
  libraryVoicingSchema,
  parseChordsFile,
  parseLicksFile,
  parseNoteSetsFile,
} from './library.js';
import { parseSongsManifest } from './manifest.js';
import {
  SONGS_CHORDS_RELPATH,
  SONGS_LICKS_RELPATH,
  SONGS_LOG_RELPATH,
  SONGS_NOTE_SETS_RELPATH,
  SONGS_SLUG_MAX_LENGTH,
  joinSongsPath,
  slugifySongsName,
  songRelPath,
  songsSpacePathOf,
} from './paths.js';
import { chordsSeedContent, licksSeedContent, noteSetsSeedContent } from './seeds.js';
import { appendSessionLogLine, practiceSessionEntrySchema } from './sessionLog.js';
import { parseSongFile, songFileSchema, songSlotOverrideSchema } from './songFile.js';
import { snapshotContent } from './space.js';
import { rewriteYamlDocument, stringifyFreshYaml } from './yamlRewrite.js';

import type { SongsSnapshot } from './space.js';
import type {
  LibraryLick,
  LibraryNoteSet,
  LibraryVoicing,
  PracticeSessionEntry,
  SongArrangement,
  SongCapabilitiesState,
  SongFile,
  SongPdfRef,
  SongReference,
  SongRepeatSpec,
  SongSlotOverride,
  SongStage,
  SongTab,
  SongTimeSignature,
  SongVariation,
  SongsCapabilityGroup,
  SongsVoicingCategory,
} from './types.js';
import type { FileChange, Result } from '@stillpointlab/common-format/app';

// ---- Op Input Types --------------------------------------------------------

export interface CreateSongInput {
  slug?: string;
  song: SongFile;
}

export interface SongPatch {
  title?: string;
  artist?: string;
  sheet_key?: string;
  my_key?: string;
  bpm?: number;
  rhythm?: string;
  stage?: SongStage;
  time_signature?: SongTimeSignature | null;
  form?: string[] | null;
  repeats?: Record<string, SongRepeatSpec> | null;
  sections?: Record<string, string>;
  variations?: Record<string, SongVariation> | null;
  arrangements?: Record<string, SongArrangement> | null;
  lyrics?: Record<string, string> | null;
  tabs?: SongTab[] | null;
  pdf?: SongPdfRef | null;
  references?: SongReference[] | null;
  capabilities?: SongCapabilitiesState | null;
}

export interface UpdateSongInput {
  slug: string;
  patch: SongPatch;
}

export interface DeleteSongInput {
  slug: string;
}

export interface UpdateSongCapabilitiesInput {
  slug: string;
  counters?: Record<string, number | null>;
  completed?: string[];
  toggle?: { id: string; done: boolean };
  setCounter?: { id: string; value: number };
}

export interface UpdateSongSlotInput {
  slug: string;
  arrangementId: string;
  slotId: string;
  override: SongSlotOverride | null;
}

export interface AddVoicingInput {
  voicing: LibraryVoicing;
}

export interface AddNoteSetInput {
  noteSet: LibraryNoteSet;
}

export interface AddLickInput {
  lick: LibraryLick;
}

export interface AppendPracticeLogInput {
  entry: PracticeSessionEntry;
}

export interface UpdateManifestInput {
  title?: string | null;
  pdf_dir?: string;
  capabilities?: SongsCapabilityGroup[];
  voicing_categories?: SongsVoicingCategory[];
}

// ---- Helpers ---------------------------------------------------------------

function isValidSongSlug(slug: string): boolean {
  return (
    slug.length >= 1 && slug.length <= SONGS_SLUG_MAX_LENGTH && /^[a-z0-9][a-z0-9_-]*$/i.test(slug)
  );
}

function takenPaths(snapshot: SongsSnapshot): Set<string> {
  return new Set([...snapshot.paths, ...(snapshot.taken ?? [])]);
}

function songPathIn(snapshot: SongsSnapshot, slug: string): string {
  return joinSongsPath(songsSpacePathOf(snapshot.manifestPath), songRelPath(slug));
}

function readRequiredSong(
  snapshot: SongsSnapshot,
  slug: string
): Result<{ path: string; raw: string; parsed: SongFile }> {
  const path = songPathIn(snapshot, slug);
  if (!snapshot.paths.includes(path)) {
    return fail('SONGS_SONG_NOT_FOUND', `No song with slug "${slug}" exists`);
  }
  const raw = snapshotContent(snapshot, path);
  if (raw === null) {
    return fail('SONGS_CONTENT_UNAVAILABLE', `Content for "${path}" is unavailable`);
  }
  const parsed = parseSongFile(raw);
  if (!parsed.ok) {
    return fail('SONGS_SONG_INVALID', `Song "${slug}" is invalid: ${parsed.errors.join('; ')}`);
  }
  return ok({ path, raw, parsed: parsed.song });
}

// ---- Song Ops --------------------------------------------------------------

/** Create a new `songs/<slug>.yaml` file. */
export function createSong(
  snapshot: SongsSnapshot,
  input: CreateSongInput
): Result<{ changes: FileChange[]; slug: string; path: string }> {
  if (!snapshot.paths.includes(snapshot.manifestPath)) {
    return fail('SONGS_MANIFEST_NOT_FOUND', 'The songs manifest is missing');
  }
  const parsed = songFileSchema.safeParse(input.song);
  if (!parsed.success) {
    return fail(
      'SONGS_SONG_INVALID',
      parsed.error.issues.map((i) => `${i.path.map(String).join('.')}: ${i.message}`).join('; ')
    );
  }
  const slug = input.slug !== undefined ? input.slug.trim() : slugifySongsName(parsed.data.title);
  if (!isValidSongSlug(slug)) {
    return fail('SONGS_SONG_SLUG_INVALID', `Invalid song slug "${slug}"`);
  }
  const path = songPathIn(snapshot, slug);
  if (takenPaths(snapshot).has(path)) {
    return fail('SONGS_SONG_EXISTS', `A song already exists at "${path}"`);
  }
  const content = stringifyFreshYaml(parsed.data);
  return ok({
    changes: [{ kind: 'create', path, content }],
    slug,
    path,
  });
}

/** Patch top-level fields of an existing song file while preserving comments and EOLs. */
export function updateSong(
  snapshot: SongsSnapshot,
  input: UpdateSongInput
): Result<{ changes: FileChange[]; slug: string; path: string }> {
  const existing = readRequiredSong(snapshot, input.slug);
  if (!existing.ok) return existing;

  const entries = Object.entries(input.patch).filter(([, value]) => value !== undefined);
  if (entries.length === 0) {
    return ok({ changes: [], slug: input.slug, path: existing.path });
  }

  const rewritten = rewriteYamlDocument(existing.raw, (doc) => {
    for (const [key, value] of entries) {
      if (value === null) {
        doc.delete(key);
      } else {
        doc.set(key, doc.createNode(value));
      }
    }
  });
  if (!rewritten.ok) return rewritten;

  const recheck = parseSongFile(rewritten.content);
  if (!recheck.ok) {
    return fail(
      'SONGS_SONG_INVALID',
      `Updated song "${input.slug}" is invalid: ${recheck.errors.join('; ')}`
    );
  }

  return ok({
    changes: [{ kind: 'write', path: existing.path, content: rewritten.content }],
    slug: input.slug,
    path: existing.path,
  });
}

/** Delete an existing `songs/<slug>.yaml` file. */
export function deleteSong(
  snapshot: SongsSnapshot,
  input: DeleteSongInput
): Result<{ changes: FileChange[]; slug: string; path: string }> {
  const path = songPathIn(snapshot, input.slug);
  if (!snapshot.paths.includes(path)) {
    return fail('SONGS_SONG_NOT_FOUND', `No song with slug "${input.slug}" exists`);
  }
  return ok({
    changes: [{ kind: 'delete', path }],
    slug: input.slug,
    path,
  });
}

/** Update per-song capability counters and/or completed check items. */
export function updateSongCapabilities(
  snapshot: SongsSnapshot,
  input: UpdateSongCapabilitiesInput
): Result<{ changes: FileChange[]; slug: string; path: string }> {
  const existing = readRequiredSong(snapshot, input.slug);
  if (!existing.ok) return existing;

  const currentCounters: Record<string, number> = {
    ...(existing.parsed.capabilities?.counters ?? {}),
  };
  if (input.counters) {
    for (const [id, val] of Object.entries(input.counters)) {
      if (val === null) delete currentCounters[id];
      else currentCounters[id] = Math.max(0, Math.trunc(val));
    }
  }
  if (input.setCounter) {
    currentCounters[input.setCounter.id] = Math.max(0, Math.trunc(input.setCounter.value));
  }

  const completedSet = new Set<string>(
    input.completed !== undefined
      ? input.completed
      : (existing.parsed.capabilities?.completed ?? [])
  );
  if (input.toggle) {
    if (input.toggle.done) completedSet.add(input.toggle.id);
    else completedSet.delete(input.toggle.id);
  }
  const nextCompleted = [...completedSet];

  const rewritten = rewriteYamlDocument(existing.raw, (doc) => {
    if (!doc.has('capabilities')) {
      doc.set('capabilities', new YAMLMap());
    }
    if (Object.keys(currentCounters).length > 0) {
      doc.setIn(['capabilities', 'counters'], doc.createNode(currentCounters));
    } else if (doc.hasIn(['capabilities', 'counters'])) {
      doc.deleteIn(['capabilities', 'counters']);
    }
    doc.setIn(['capabilities', 'completed'], doc.createNode(nextCompleted));
  });
  if (!rewritten.ok) return rewritten;

  const recheck = parseSongFile(rewritten.content);
  if (!recheck.ok) {
    return fail(
      'SONGS_SONG_INVALID',
      `Updated song capabilities invalid: ${recheck.errors.join('; ')}`
    );
  }

  return ok({
    changes: [{ kind: 'write', path: existing.path, content: rewritten.content }],
    slug: input.slug,
    path: existing.path,
  });
}

/** Update or clear one slot override (`Sec:Bar.Slot`) inside a song arrangement. */
export function updateSongSlot(
  snapshot: SongsSnapshot,
  input: UpdateSongSlotInput
): Result<{ changes: FileChange[]; slug: string; path: string }> {
  const existing = readRequiredSong(snapshot, input.slug);
  if (!existing.ok) return existing;

  const arrangement = existing.parsed.arrangements?.[input.arrangementId];
  if (!arrangement) {
    return fail(
      'SONGS_ARRANGEMENT_NOT_FOUND',
      `Arrangement "${input.arrangementId}" does not exist on song "${input.slug}"`
    );
  }

  if (input.override !== null) {
    const checked = songSlotOverrideSchema.safeParse(input.override);
    if (!checked.success) {
      return fail(
        'SONGS_SLOT_INVALID',
        checked.error.issues.map((i) => `${i.path.map(String).join('.')}: ${i.message}`).join('; ')
      );
    }
  }

  const rewritten = rewriteYamlDocument(existing.raw, (doc) => {
    const slotPath = ['arrangements', input.arrangementId, 'slots', input.slotId];
    if (input.override === null) {
      doc.deleteIn(slotPath);
    } else {
      if (!doc.hasIn(['arrangements', input.arrangementId, 'slots'])) {
        doc.setIn(['arrangements', input.arrangementId, 'slots'], new YAMLMap());
      }
      doc.setIn(slotPath, doc.createNode(input.override));
    }
  });
  if (!rewritten.ok) return rewritten;

  const recheck = parseSongFile(rewritten.content);
  if (!recheck.ok) {
    return fail('SONGS_SONG_INVALID', `Updated song slot invalid: ${recheck.errors.join('; ')}`);
  }

  return ok({
    changes: [{ kind: 'write', path: existing.path, content: rewritten.content }],
    slug: input.slug,
    path: existing.path,
  });
}

// ---- Library Ops -----------------------------------------------------------

/** Add a chord voicing to `library/chords.yaml` (creating the file if absent). */
export function addVoicing(
  snapshot: SongsSnapshot,
  input: AddVoicingInput
): Result<{ changes: FileChange[]; id: string; path: string }> {
  if (!snapshot.paths.includes(snapshot.manifestPath)) {
    return fail('SONGS_MANIFEST_NOT_FOUND', 'The songs manifest is missing');
  }
  const parsedVoicing = libraryVoicingSchema.safeParse(input.voicing);
  if (!parsedVoicing.success) {
    return fail(
      'SONGS_VOICING_INVALID',
      parsedVoicing.error.issues
        .map((i) => `${i.path.map(String).join('.')}: ${i.message}`)
        .join('; ')
    );
  }
  const voicing = parsedVoicing.data;
  const path = joinSongsPath(songsSpacePathOf(snapshot.manifestPath), SONGS_CHORDS_RELPATH);

  if (!snapshot.paths.includes(path)) {
    const content = chordsSeedContent([voicing]);
    return ok({ changes: [{ kind: 'create', path, content }], id: voicing.id, path });
  }

  const raw = snapshotContent(snapshot, path);
  if (raw === null) {
    return fail('SONGS_CONTENT_UNAVAILABLE', `Content for "${path}" is unavailable`);
  }
  const current = parseChordsFile(raw);
  if (!current.ok) {
    return fail('SONGS_LIBRARY_INVALID', `Cannot update "${path}": ${current.errors.join('; ')}`);
  }
  if (current.data.voicings.some((v) => v.id === voicing.id)) {
    return fail('SONGS_VOICING_EXISTS', `A voicing with id "${voicing.id}" already exists`);
  }

  const rewritten = rewriteYamlDocument(raw, (doc) => {
    const seq = doc.get('voicings', true);
    if (isSeq(seq)) {
      seq.add(doc.createNode(voicing));
    } else {
      const next = new YAMLSeq();
      next.add(doc.createNode(voicing));
      doc.set('voicings', next);
    }
  });
  if (!rewritten.ok) return rewritten;

  const recheck = parseChordsFile(rewritten.content);
  if (!recheck.ok) {
    return fail(
      'SONGS_LIBRARY_INVALID',
      `Updated "${path}" is invalid: ${recheck.errors.join('; ')}`
    );
  }

  return ok({
    changes: [{ kind: 'write', path, content: rewritten.content }],
    id: voicing.id,
    path,
  });
}

/** Add a unified note-set (scale, arpeggio, or cell) to `library/note-sets.yaml`. */
export function addNoteSet(
  snapshot: SongsSnapshot,
  input: AddNoteSetInput
): Result<{ changes: FileChange[]; id: string; path: string }> {
  if (!snapshot.paths.includes(snapshot.manifestPath)) {
    return fail('SONGS_MANIFEST_NOT_FOUND', 'The songs manifest is missing');
  }
  const parsedNoteSet = libraryNoteSetSchema.safeParse(input.noteSet);
  if (!parsedNoteSet.success) {
    return fail(
      'SONGS_NOTE_SET_INVALID',
      parsedNoteSet.error.issues
        .map((i) => `${i.path.map(String).join('.')}: ${i.message}`)
        .join('; ')
    );
  }
  const noteSet: LibraryNoteSet = {
    ...parsedNoteSet.data,
    intervals: [...new Set(parsedNoteSet.data.intervals)].sort((a, b) => a - b),
  };
  const path = joinSongsPath(songsSpacePathOf(snapshot.manifestPath), SONGS_NOTE_SETS_RELPATH);

  if (!snapshot.paths.includes(path)) {
    const content = noteSetsSeedContent([noteSet]);
    return ok({ changes: [{ kind: 'create', path, content }], id: noteSet.id, path });
  }

  const raw = snapshotContent(snapshot, path);
  if (raw === null) {
    return fail('SONGS_CONTENT_UNAVAILABLE', `Content for "${path}" is unavailable`);
  }
  const current = parseNoteSetsFile(raw);
  if (!current.ok) {
    return fail('SONGS_LIBRARY_INVALID', `Cannot update "${path}": ${current.errors.join('; ')}`);
  }
  if (current.data.note_sets.some((ns) => ns.id === noteSet.id)) {
    return fail('SONGS_NOTE_SET_EXISTS', `A note-set with id "${noteSet.id}" already exists`);
  }

  const rewritten = rewriteYamlDocument(raw, (doc) => {
    const seq = doc.get('note_sets', true);
    if (isSeq(seq)) {
      seq.add(doc.createNode(noteSet));
    } else {
      const next = new YAMLSeq();
      next.add(doc.createNode(noteSet));
      doc.set('note_sets', next);
    }
  });
  if (!rewritten.ok) return rewritten;

  const recheck = parseNoteSetsFile(rewritten.content);
  if (!recheck.ok) {
    return fail(
      'SONGS_LIBRARY_INVALID',
      `Updated "${path}" is invalid: ${recheck.errors.join('; ')}`
    );
  }

  return ok({
    changes: [{ kind: 'write', path, content: rewritten.content }],
    id: noteSet.id,
    path,
  });
}

/** Add a turnaround/cadence lick to `library/licks.yaml`. */
export function addLick(
  snapshot: SongsSnapshot,
  input: AddLickInput
): Result<{ changes: FileChange[]; id: string; path: string }> {
  if (!snapshot.paths.includes(snapshot.manifestPath)) {
    return fail('SONGS_MANIFEST_NOT_FOUND', 'The songs manifest is missing');
  }
  const parsedLick = libraryLickSchema.safeParse(input.lick);
  if (!parsedLick.success) {
    return fail(
      'SONGS_LICK_INVALID',
      parsedLick.error.issues.map((i) => `${i.path.map(String).join('.')}: ${i.message}`).join('; ')
    );
  }
  const lick = parsedLick.data;
  const path = joinSongsPath(songsSpacePathOf(snapshot.manifestPath), SONGS_LICKS_RELPATH);

  if (!snapshot.paths.includes(path)) {
    const content = licksSeedContent([lick]);
    return ok({ changes: [{ kind: 'create', path, content }], id: lick.id, path });
  }

  const raw = snapshotContent(snapshot, path);
  if (raw === null) {
    return fail('SONGS_CONTENT_UNAVAILABLE', `Content for "${path}" is unavailable`);
  }
  const current = parseLicksFile(raw);
  if (!current.ok) {
    return fail('SONGS_LIBRARY_INVALID', `Cannot update "${path}": ${current.errors.join('; ')}`);
  }
  if (current.data.licks.some((l) => l.id === lick.id)) {
    return fail('SONGS_LICK_EXISTS', `A lick with id "${lick.id}" already exists`);
  }

  const rewritten = rewriteYamlDocument(raw, (doc) => {
    const seq = doc.get('licks', true);
    if (isSeq(seq)) {
      seq.add(doc.createNode(lick));
    } else {
      const next = new YAMLSeq();
      next.add(doc.createNode(lick));
      doc.set('licks', next);
    }
  });
  if (!rewritten.ok) return rewritten;

  const recheck = parseLicksFile(rewritten.content);
  if (!recheck.ok) {
    return fail(
      'SONGS_LIBRARY_INVALID',
      `Updated "${path}" is invalid: ${recheck.errors.join('; ')}`
    );
  }

  return ok({
    changes: [{ kind: 'write', path, content: rewritten.content }],
    id: lick.id,
    path,
  });
}

// ---- Practice Log Op -------------------------------------------------------

/** Strictly append one practice session record to `log/sessions.jsonl`. */
export function appendPracticeLog(
  snapshot: SongsSnapshot,
  input: AppendPracticeLogInput
): Result<{ changes: FileChange[]; path: string }> {
  if (!snapshot.paths.includes(snapshot.manifestPath)) {
    return fail('SONGS_MANIFEST_NOT_FOUND', 'The songs manifest is missing');
  }
  const parsed = practiceSessionEntrySchema.safeParse(input.entry);
  if (!parsed.success) {
    return fail(
      'SONGS_LOG_ENTRY_INVALID',
      parsed.error.issues.map((i) => `${i.path.map(String).join('.')}: ${i.message}`).join('; ')
    );
  }

  const path = joinSongsPath(songsSpacePathOf(snapshot.manifestPath), SONGS_LOG_RELPATH);
  if (!snapshot.paths.includes(path)) {
    const content = appendSessionLogLine(null, parsed.data);
    return ok({ changes: [{ kind: 'create', path, content }], path });
  }

  const existing = snapshotContent(snapshot, path);
  if (existing === null) {
    return fail('SONGS_CONTENT_UNAVAILABLE', `Content for "${path}" is unavailable`);
  }
  const content = appendSessionLogLine(existing, parsed.data);
  return ok({ changes: [{ kind: 'write', path, content }], path });
}

// ---- Manifest Op -----------------------------------------------------------

/** Patch `songs.yaml` manifest fields (`title`, `pdf_dir`, `capabilities`, `voicing_categories`). */
export function updateManifest(
  snapshot: SongsSnapshot,
  input: UpdateManifestInput
): Result<{ changes: FileChange[]; path: string }> {
  if (!snapshot.paths.includes(snapshot.manifestPath)) {
    return fail('SONGS_MANIFEST_NOT_FOUND', 'The songs manifest is missing');
  }
  const raw = snapshotContent(snapshot, snapshot.manifestPath);
  if (raw === null) {
    return fail(
      'SONGS_CONTENT_UNAVAILABLE',
      `Content for "${snapshot.manifestPath}" is unavailable`
    );
  }

  const ALLOWED_MANIFEST_KEYS = ['title', 'pdf_dir', 'capabilities', 'voicing_categories'] as const;
  const entries = ALLOWED_MANIFEST_KEYS.filter((key) => input[key] !== undefined).map(
    (key) => [key, input[key]] as const
  );
  if (entries.length === 0) {
    return ok({ changes: [], path: snapshot.manifestPath });
  }

  const rewritten = rewriteYamlDocument(raw, (doc) => {
    for (const [key, value] of entries) {
      if (value === null) {
        doc.delete(key);
      } else {
        doc.set(key, doc.createNode(value));
      }
    }
  });
  if (!rewritten.ok) return rewritten;

  const recheck = parseSongsManifest(rewritten.content);
  if (!recheck.ok) {
    return fail('SONGS_MANIFEST_INVALID', recheck.message, recheck.details);
  }

  return ok({
    changes: [{ kind: 'write', path: snapshot.manifestPath, content: rewritten.content }],
    path: snapshot.manifestPath,
  });
}
