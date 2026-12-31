/**
 * Zod schema and non-throwing parser for per-song YAML files (`songs/<slug>.yaml`).
 */
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

import { concreteVoicingNoteSchema, movableVoicingNoteSchema } from './library.js';
import { SONGS_TITLE_MAX_LENGTH, isSafeRelativePath } from './paths.js';

import type { SongFile } from './types.js';

export const songStageSchema = z.enum(['memorized', 'in_progress', 'picked']);
export const songTimeSignatureSchema = z.enum(['4/4', '3/4']);
export const fretZoneSchema = z.enum(['0-4', '4-7', '7-10', '9-12']);

export const songRepeatSchema = z
  .object({
    first_ending_bar: z.number().int().positive().max(256),
    second_ending: z.string().trim().min(1).max(300).optional(),
  })
  .strict();

export const songVariationSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    overrides: z.record(z.string().min(1).max(60), z.string().max(400)),
  })
  .strict();

export const songSlotOverrideSchema = z
  .object({
    voicing: z.string().trim().min(1).max(120).optional(),
    arpeggio: z.string().trim().min(1).max(120).optional(),
    scale: z.string().trim().min(1).max(120).optional(),
    inline_voicing: z
      .array(z.union([movableVoicingNoteSchema, concreteVoicingNoteSchema]))
      .max(12)
      .optional(),
  })
  .strict();

export const songArrangementSchema = z
  .object({
    name: z.string().trim().min(1).max(160),
    variation: z.string().trim().min(1).max(100).optional(),
    defaults: z
      .object({
        voicing_category: z.string().trim().min(1).max(80).optional(),
        voicing_id: z.string().trim().min(1).max(120).optional(),
        string_set: z.string().trim().min(1).max(20).optional(),
        fret_zone: fretZoneSchema.optional(),
      })
      .strict(),
    slots: z.record(z.string().min(1).max(60), songSlotOverrideSchema).optional(),
  })
  .strict();

export const songTabSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    name: z.string().trim().min(1).max(160),
    bars: z.string().trim().min(1).max(60).optional(),
    key: z.string().trim().min(1).max(16),
    arrangement: z.string().trim().min(1).max(100).optional(),
    tags: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
    ascii: z.string().min(1).max(16000),
  })
  .strict();

/** Stays open (`.loose()`) for future Context Manager library locators. */
export const songPdfSchema = z
  .object({
    file: z
      .string()
      .trim()
      .refine(isSafeRelativePath, 'pdf.file must be a relative path with no leading "/" or ".."'),
    page: z.number().int().positive().max(10000),
  })
  .loose();

export const songReferenceSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    platform: z.enum(['youtube', 'spotify']),
    kind: z.enum(['performance', 'tutorial']),
    label: z.string().trim().min(1).max(300),
    url: z.string().trim().min(1).max(2000),
  })
  .strict();

export const songCapabilitiesStateSchema = z
  .object({
    counters: z.record(z.string().min(1).max(100), z.number().int().min(0).max(100000)).optional(),
    completed: z.array(z.string().trim().min(1).max(100)).max(200).optional(),
  })
  .strict();

export const songFileSchema = z
  .object({
    title: z.string().trim().min(1).max(SONGS_TITLE_MAX_LENGTH),
    artist: z.string().trim().min(1).max(200),
    sheet_key: z.string().trim().min(1).max(16),
    my_key: z.string().trim().min(1).max(16),
    bpm: z.number().finite().positive().max(400),
    rhythm: z.string().trim().min(1).max(120),
    stage: songStageSchema,
    time_signature: songTimeSignatureSchema.optional(),
    form: z.array(z.string().trim().min(1).max(40)).max(64).optional(),
    repeats: z.record(z.string().min(1).max(40), songRepeatSchema).optional(),
    sections: z
      .record(z.string().min(1).max(40), z.string().max(16000))
      .refine(
        (record) => Object.keys(record).length > 0,
        'sections must declare at least one section'
      ),
    variations: z.record(z.string().min(1).max(100), songVariationSchema).optional(),
    arrangements: z.record(z.string().min(1).max(100), songArrangementSchema).optional(),
    lyrics: z.record(z.string().min(1).max(40), z.string().max(16000)).optional(),
    tabs: z.array(songTabSchema).max(100).optional(),
    pdf: songPdfSchema.optional(),
    references: z.array(songReferenceSchema).max(100).optional(),
    capabilities: songCapabilitiesStateSchema.optional(),
  })
  .strict();

export type SongFileParseResult =
  { ok: true; song: SongFile; warnings: string[] } | { ok: false; errors: string[] };

/** Parse and validate one `songs/<slug>.yaml` file. Never throws. */
export function parseSongFile(content: string): SongFileParseResult {
  let raw: unknown;
  try {
    raw = parseYaml(content);
  } catch (err) {
    return { ok: false, errors: [err instanceof Error ? err.message : 'YAML syntax error'] };
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['song file must be a YAML mapping'] };
  }
  const parsed = songFileSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map(
        (issue) =>
          `${issue.path.length > 0 ? `${issue.path.map(String).join('.')}: ` : ''}${issue.message}`
      ),
    };
  }

  const song = parsed.data;
  const warnings: string[] = [];
  if (song.form) {
    for (const sec of song.form) {
      if (!(sec in song.sections)) {
        warnings.push(`form references undeclared section "${sec}"`);
      }
    }
  }
  if (song.repeats) {
    for (const sec of Object.keys(song.repeats)) {
      if (!(sec in song.sections)) {
        warnings.push(`repeats references undeclared section "${sec}"`);
      }
    }
  }
  return { ok: true, song, warnings };
}
