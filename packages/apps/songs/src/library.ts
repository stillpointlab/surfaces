/**
 * Zod schemas and non-throwing parsers for the three library YAML files:
 * `library/chords.yaml`, `library/note-sets.yaml`, and `library/licks.yaml`.
 */
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

import { SONGS_ID_MAX_LENGTH, SONGS_ID_PATTERN } from './paths.js';

import type {
  LibraryChordsFile,
  LibraryLick,
  LibraryLicksFile,
  LibraryNoteSet,
  LibraryNoteSetsFile,
  LibraryVoicing,
} from './types.js';

const durableId = z
  .string()
  .min(1)
  .max(SONGS_ID_MAX_LENGTH)
  .regex(SONGS_ID_PATTERN, 'id must start with a lowercase letter or digit and use [a-z0-9_-]');

const guitarStringSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
]);

const noteRoleSchema = z.enum(['root', 'tone', 'optional']);

export const movableVoicingNoteSchema = z
  .object({
    string: guitarStringSchema,
    offset: z.number().int().min(0).max(24),
    role: noteRoleSchema,
    label: z.string().trim().min(1).max(20).optional(),
  })
  .strict();

export const concreteVoicingNoteSchema = z
  .object({
    string: guitarStringSchema,
    fret: z.number().int().min(0).max(24),
    role: noteRoleSchema,
    label: z.string().trim().min(1).max(20).optional(),
  })
  .strict();

const voicingCommon = {
  id: durableId,
  name: z.string().trim().min(1).max(160),
  quality: z.string().trim().min(1).max(40),
  qualities: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  categories: z.array(z.string().trim().min(1).max(60)).max(20),
  root_string: guitarStringSchema.optional(),
  string_set: z.string().trim().min(1).max(20).optional(),
};

export const movableVoicingSchema = z
  .object({
    ...voicingCommon,
    movable: z.literal(true),
    key_root: z.string().trim().min(1).max(8).optional(),
    notes: z.array(movableVoicingNoteSchema).min(1).max(12),
  })
  .strict();

export const concreteVoicingSchema = z
  .object({
    ...voicingCommon,
    movable: z.literal(false),
    key_root: z.string().trim().min(1).max(8),
    notes: z.array(concreteVoicingNoteSchema).min(1).max(12),
  })
  .strict();

export const libraryVoicingSchema = z.discriminatedUnion('movable', [
  movableVoicingSchema,
  concreteVoicingSchema,
]);

export const libraryChordsFileSchema = z
  .object({
    voicings: z.array(libraryVoicingSchema),
  })
  .strict();

export const libraryNoteSetSchema = z
  .object({
    id: durableId,
    name: z.string().trim().min(1).max(160),
    kind: z.enum(['scale', 'arpeggio', 'cell']),
    intervals: z.array(z.number().int().min(0).max(11)).min(1).max(12),
    root_offset: z.number().int().min(0).max(11).optional(),
    tags: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    notes: z.string().max(1000).optional(),
  })
  .strict();

export const libraryNoteSetsFileSchema = z
  .object({
    note_sets: z.array(libraryNoteSetSchema),
  })
  .strict();

export const libraryLickSchema = z
  .object({
    id: durableId,
    name: z.string().trim().min(1).max(160),
    progression: z.string().trim().min(1).max(300),
    key: z.string().trim().min(1).max(16),
    zone: z.string().trim().min(1).max(40).optional(),
    tags: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    match_qualities: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
    ascii: z.string().min(1).max(8000),
  })
  .strict();

export const libraryLicksFileSchema = z
  .object({
    licks: z.array(libraryLickSchema),
  })
  .strict();

export type LibraryParseResult<T> =
  { ok: true; data: T; warnings: string[] } | { ok: false; errors: string[] };

function formatIssues(
  issues: readonly { path: readonly PropertyKey[]; message: string }[]
): string[] {
  return issues.map(
    (issue) =>
      `${issue.path.length > 0 ? `${issue.path.map(String).join('.')}: ` : ''}${issue.message}`
  );
}

function parseYamlMapping(
  content: string
): { ok: true; value: unknown } | { ok: false; errors: string[] } {
  try {
    const value = parseYaml(content);
    if (value === null || value === undefined) return { ok: true, value: {} };
    if (typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, errors: ['file must be a YAML mapping'] };
    }
    return { ok: true, value };
  } catch (err) {
    return { ok: false, errors: [err instanceof Error ? err.message : 'YAML syntax error'] };
  }
}

/** Parse and validate `library/chords.yaml`. Never throws. */
export function parseChordsFile(content: string): LibraryParseResult<LibraryChordsFile> {
  const raw = parseYamlMapping(content);
  if (!raw.ok) return raw;
  const parsed = libraryChordsFileSchema.safeParse(raw.value);
  if (!parsed.success) return { ok: false, errors: formatIssues(parsed.error.issues) };

  const warnings: string[] = [];
  const seen = new Set<string>();
  const voicings: LibraryVoicing[] = [];
  for (const v of parsed.data.voicings) {
    if (seen.has(v.id)) {
      warnings.push(`duplicate voicing id "${v.id}"`);
    }
    seen.add(v.id);
    if (v.movable && Math.min(...v.notes.map((n) => n.offset)) > 0) {
      warnings.push(
        `movable voicing "${v.id}" does not anchor its lowest fretted note at offset 0`
      );
    }
    voicings.push(v);
  }
  return { ok: true, data: { voicings }, warnings };
}

/** Parse and validate `library/note-sets.yaml`. Never throws. */
export function parseNoteSetsFile(content: string): LibraryParseResult<LibraryNoteSetsFile> {
  const raw = parseYamlMapping(content);
  if (!raw.ok) return raw;
  const parsed = libraryNoteSetsFileSchema.safeParse(raw.value);
  if (!parsed.success) return { ok: false, errors: formatIssues(parsed.error.issues) };

  const warnings: string[] = [];
  const seen = new Set<string>();
  const noteSets: LibraryNoteSet[] = [];
  for (const ns of parsed.data.note_sets) {
    if (seen.has(ns.id)) warnings.push(`duplicate note-set id "${ns.id}"`);
    seen.add(ns.id);
    const deduped = [...new Set(ns.intervals)].sort((a, b) => a - b);
    noteSets.push({ ...ns, intervals: deduped });
  }
  return { ok: true, data: { note_sets: noteSets }, warnings };
}

/** Parse and validate `library/licks.yaml`. Never throws. */
export function parseLicksFile(content: string): LibraryParseResult<LibraryLicksFile> {
  const raw = parseYamlMapping(content);
  if (!raw.ok) return raw;
  const parsed = libraryLicksFileSchema.safeParse(raw.value);
  if (!parsed.success) return { ok: false, errors: formatIssues(parsed.error.issues) };

  const warnings: string[] = [];
  const seen = new Set<string>();
  const licks: LibraryLick[] = [];
  for (const lick of parsed.data.licks) {
    if (seen.has(lick.id)) warnings.push(`duplicate lick id "${lick.id}"`);
    seen.add(lick.id);
    licks.push(lick);
  }
  return { ok: true, data: { licks }, warnings };
}
